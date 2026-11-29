/**
 * DeepMind background script (Firefox MV3 event page).
 *
 * Responsibilities: open/focus the dashboard window, track chat tabs (DeepSeek, ChatGPT),
 * route dashboard requests to the content script after verifying the target
 * tab, orchestrate GitHub Mode activation, and serve diagnostics.
 */
import { DASHBOARD_PATH, STORAGE_KEYS } from "../shared/constants";
import { toErrorInfo } from "../shared/errors";
import { clearLogEntries, createLogger, getLogEntries, setLoggingEnabled } from "../shared/logger";
import { fail, isBackgroundRequest, ok, type BackgroundRequest, type BackgroundResponseMap, type Result } from "../shared/messages";
import { loadSettings, onSettingsChanged } from "../settings/settings";
import { buildCommandText } from "../github-mode/command-registry";
import { loadGitHubModePrompt } from "../github-mode/github-mode";
import { activateGitHubMode, getActivationRecord } from "./activation";
import { ensureContentScript, hasHostPermission, listChatTabs, sendToContent, startTabTracking, verifyChatTab } from "./tab-registry";
import { DeepMindError } from "../shared/errors";

const log = createLogger("background");

interface WindowState {
  width: number;
  height: number;
  left?: number;
  top?: number;
}

async function openDashboard(): Promise<void> {
  const stored = (await browser.storage.session.get(STORAGE_KEYS.dashboardWindowId))[STORAGE_KEYS.dashboardWindowId] as number | undefined;
  if (typeof stored === "number") {
    try {
      await browser.windows.get(stored);
      await browser.windows.update(stored, { focused: true });
      return;
    } catch {
      /* window was closed */
    }
  }
  const settings = await loadSettings();
  let state: WindowState | undefined;
  if (settings.general.rememberWindowState) {
    state = (await browser.storage.local.get(STORAGE_KEYS.windowState))[STORAGE_KEYS.windowState] as WindowState | undefined;
  }
  const createData: browser.windows._CreateCreateData = {
    url: browser.runtime.getURL(DASHBOARD_PATH),
    type: "popup",
    width: Math.max(640, state?.width ?? 1100),
    height: Math.max(520, state?.height ?? 800),
  };
  if (state && typeof state.left === "number" && typeof state.top === "number") {
    createData.left = state.left;
    createData.top = state.top;
  }
  const win = await browser.windows.create(createData);
  if (win.id !== undefined) await browser.storage.session.set({ [STORAGE_KEYS.dashboardWindowId]: win.id });
}

async function handle(req: BackgroundRequest): Promise<Result<BackgroundResponseMap[BackgroundRequest["type"]]>> {
  try {
    switch (req.type) {
      case "tabs/list":
        return ok({ tabs: await listChatTabs() });

      case "page/status": {
        await verifyChatTab(req.tabId);
        await ensureContentScript(req.tabId);
        const state = await sendToContent(req.tabId, { target: "content", type: "cs/ping" });
        return ok({ state, activation: await getActivationRecord(req.tabId) });
      }

      case "github/activate":
        return ok(await activateGitHubMode(req.tabId));

      case "command/insert": {
        const text = buildCommandText(req.commandId, req.context);
        await verifyChatTab(req.tabId);
        await ensureContentScript(req.tabId);
        const page = await sendToContent(req.tabId, { target: "content", type: "cs/ping" });
        if (!page.composerFound) throw new DeepMindError(page.loading ? "PAGE_LOADING" : "COMPOSER_NOT_FOUND");
        await sendToContent(req.tabId, { target: "content", type: "cs/insert", text, mode: "command" });
        let sent = false;
        if (req.submit) {
          await sendToContent(req.tabId, { target: "content", type: "cs/send", readyTimeoutMs: 6000 });
          sent = true;
        }
        return ok({ text, sent });
      }

      case "extraction/start":
        await verifyChatTab(req.tabId);
        await ensureContentScript(req.tabId);
        await sendToContent(req.tabId, { target: "content", type: "cs/extraction-start", runId: req.runId, options: req.options });
        return ok({ runId: req.runId });

      case "extraction/cancel": {
        const r = await sendToContent(req.tabId, { target: "content", type: "cs/extraction-cancel", runId: req.runId });
        return ok(r);
      }

      case "permissions/check":
        return ok({ granted: await hasHostPermission() });

      case "diagnostics/logs":
        return ok({ entries: getLogEntries() });

      case "diagnostics/clear":
        await browser.storage.local.clear();
        await browser.storage.session.clear();
        clearLogEntries();
        return ok({ cleared: true });

      case "diagnostics/page":
        await verifyChatTab(req.tabId);
        await ensureContentScript(req.tabId);
        return ok(await sendToContent(req.tabId, { target: "content", type: "cs/diagnose" }));

      case "prompt/get":
        return ok({ text: await loadGitHubModePrompt() });

      default:
        return fail(new DeepMindError("UNKNOWN_REQUEST").toInfo());
    }
  } catch (err) {
    const info = toErrorInfo(err, "INTEGRATION_ERROR");
    log.warn(`request ${req.type} failed: ${info.code}`);
    return fail(info);
  }
}

browser.action.onClicked.addListener(() => {
  openDashboard().catch((err) => log.error("could not open dashboard", err));
});

browser.windows.onRemoved.addListener(async (windowId) => {
  const stored = (await browser.storage.session.get(STORAGE_KEYS.dashboardWindowId))[STORAGE_KEYS.dashboardWindowId];
  if (stored === windowId) await browser.storage.session.remove(STORAGE_KEYS.dashboardWindowId);
});

browser.runtime.onMessage.addListener((message: unknown) => {
  if (!isBackgroundRequest(message)) return undefined;
  return handle(message);
});

startTabTracking();
loadSettings()
  .then((s) => setLoggingEnabled(s.diagnostics.logging))
  .catch(() => {});
onSettingsChanged((s) => setLoggingEnabled(s.diagnostics.logging));
