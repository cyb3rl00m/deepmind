/**
 * GitHub Mode activation flow (runs after the user clicks "Activate").
 *
 *  1. verify the tab is a chat site         5. try to attach GitHub Mode.md (verified)
 *  2. connect to the content script         6. insert the activation message
 *     (inject it if needed)                    (or the inline fallback)
 *  3. check the message box exists          7. send it (if enabled) and confirm
 *  4. load the bundled GitHub Mode.md       8. record the activation
 *
 * Each step is reported back to the dashboard. Nothing is reported as
 * successful unless the page confirmed it.
 */
import { GITHUB_MODE_FILE_NAME, STORAGE_KEYS } from "../shared/constants";
import { DeepMindError, toErrorInfo } from "../shared/errors";
import type { ActivationRecord, AttachDispatchResult, AttachStrategy } from "../shared/messages";
import type { ActivationResult, StepResult } from "../shared/types";
import { buildAttachmentActivationMessage, buildInlineActivationMessage, loadGitHubModePrompt } from "../github-mode/github-mode";
import { attachArgs, deepmindAttachInPage } from "../integrations/chat/attachment";
import type { SiteProfile } from "../integrations/sites/site-profile";
import { loadSettings } from "../settings/settings";
import { createLogger } from "../shared/logger";
import { ensureContentScript, sendToContent, verifyChatTab } from "./tab-registry";

const log = createLogger("background/activation");
const inProgress = new Set<number>();
const STRATEGIES: AttachStrategy[] = ["file-input", "paste", "drop"];

async function dispatchAttachment(tabId: number, site: SiteProfile, prompt: string, strategy: AttachStrategy): Promise<AttachDispatchResult> {
  try {
    const injection = {
      target: { tabId },
      world: "MAIN",
      func: deepmindAttachInPage,
      args: attachArgs(site, prompt, GITHUB_MODE_FILE_NAME, strategy),
    } as unknown as browser.scripting.ScriptInjection;
    const results = await browser.scripting.executeScript(injection);
    const r = results[0]?.result as AttachDispatchResult | undefined;
    if (r) return r;
    throw new Error("no result from the page world");
  } catch (err) {
    log.warn(`MAIN-world attach (${strategy}) unavailable, using isolated world`, err);
    return sendToContent(tabId, {
      target: "content",
      type: "cs/attachment-isolated",
      fileName: GITHUB_MODE_FILE_NAME,
      content: prompt,
      strategy,
    });
  }
}

export async function getActivationRecord(tabId: number): Promise<ActivationRecord | null> {
  const all = ((await browser.storage.session.get(STORAGE_KEYS.activation))[STORAGE_KEYS.activation] ?? {}) as Record<string, ActivationRecord>;
  return all[String(tabId)] ?? null;
}

async function saveActivationRecord(record: ActivationRecord): Promise<void> {
  const all = ((await browser.storage.session.get(STORAGE_KEYS.activation))[STORAGE_KEYS.activation] ?? {}) as Record<string, ActivationRecord>;
  all[String(record.tabId)] = record;
  await browser.storage.session.set({ [STORAGE_KEYS.activation]: all });
}

export async function activateGitHubMode(tabId: number): Promise<ActivationResult> {
  const steps: StepResult[] = [];
  const step = (s: string, ok: boolean, detail: string) => steps.push({ step: s, ok, detail });
  let method: ActivationResult["method"] = "none";

  if (inProgress.has(tabId)) {
    return { ok: false, method, sent: false, steps, error: new DeepMindError("ACTIVATION_IN_PROGRESS").toInfo() };
  }
  inProgress.add(tabId);
  try {
    const tab = await verifyChatTab(tabId);
    const siteName = tab.site.name;
    step(`Check ${siteName} tab`, true, tab.title ?? siteName);

    await ensureContentScript(tabId);
    step("Connect to the page", true, "content script ready");

    const page = await sendToContent(tabId, { target: "content", type: "cs/ping" });
    if (!page.composerFound) throw new DeepMindError(page.loading ? "PAGE_LOADING" : "COMPOSER_NOT_FOUND");
    step("Locate the message box", true, "found");

    const prompt = await loadGitHubModePrompt();
    step(`Load ${GITHUB_MODE_FILE_NAME}`, true, `${prompt.length.toLocaleString()} characters`);

    const settings = await loadSettings();
    let attached = false;
    if (settings.githubMode.preferAttachment) {
      const existing = await sendToContent(tabId, { target: "content", type: "cs/attachment-check", fileName: GITHUB_MODE_FILE_NAME });
      if (existing.present) {
        attached = true;
        step("Attach file", true, `${GITHUB_MODE_FILE_NAME} is already attached in the message box`);
      } else {
        for (const strategy of STRATEGIES) {
          const dispatch = await dispatchAttachment(tabId, tab.site, prompt, strategy);
          if (!dispatch.dispatched) {
            step(`Attach file (${strategy})`, false, dispatch.detail);
            continue;
          }
          const verify = await sendToContent(tabId, {
            target: "content",
            type: "cs/attachment-verify",
            fileName: GITHUB_MODE_FILE_NAME,
            timeoutMs: strategy === "file-input" ? 8000 : 5000,
          });
          if (verify.state === "attached") {
            attached = true;
            step(`Attach file (${strategy})`, true, verify.detail);
            break;
          }
          step(`Attach file (${strategy})`, false, `${dispatch.detail}; ${verify.detail}`);
          if (verify.state === "failed") break; // The site actively rejected the file; other methods would be rejected too.
        }
      }
    } else {
      step("Attach file", false, "skipped: attachment disabled in Settings");
    }

    if (attached) {
      await sendToContent(tabId, { target: "content", type: "cs/insert", text: buildAttachmentActivationMessage(), mode: "replace" });
      method = "attachment";
      step("Write activation message", true, "short activation instruction inserted next to the attachment");
    } else if (settings.githubMode.inlineFallback) {
      await sendToContent(tabId, { target: "content", type: "cs/insert", text: buildInlineActivationMessage(prompt), mode: "replace" });
      method = "inline";
      step("Inline fallback", true, `${GITHUB_MODE_FILE_NAME} could not be attached, so its full text was inserted into the message instead`);
    } else {
      throw new DeepMindError("ATTACHMENT_UNAVAILABLE");
    }

    let sent = false;
    if (settings.githubMode.autoSendActivation) {
      const r = await sendToContent(tabId, { target: "content", type: "cs/send", readyTimeoutMs: attached ? 45_000 : 10_000 });
      sent = true;
      step("Send activation message", true, `${siteName} accepted the message (${r.method})`);
    } else {
      step("Send activation message", true, `not sent automatically — review it and press Enter in ${siteName}`);
    }

    await saveActivationRecord({ tabId, conversationId: page.conversationId, method, sent, at: Date.now() });
    return { ok: true, method, sent, steps };
  } catch (err) {
    const info = toErrorInfo(err, "INTEGRATION_ERROR");
    step("Stopped", false, info.message);
    log.error("activation failed", info.code, info.message);
    return { ok: false, method, sent: false, steps, error: info };
  } finally {
    inProgress.delete(tabId);
  }
}
