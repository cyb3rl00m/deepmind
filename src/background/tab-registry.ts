/**
 * Finding and talking to chat tabs (DeepSeek, ChatGPT).
 *
 * The dashboard is a separate window, so "the active tab" is ambiguous. The
 * background remembers the chat tab the user activated most recently and
 * offers it as the default target; the dashboard can pick any other supported
 * tab. Every operation re-verifies that the target tab is still on a
 * supported chat site.
 */
import { CONTENT_SCRIPT_PATH, STORAGE_KEYS } from "../shared/constants";
import { DeepMindError, toErrorInfo } from "../shared/errors";
import type { ContentRequest, ContentResponseMap, Result } from "../shared/messages";
import type { ChatTabInfo } from "../shared/types";
import { sleep } from "../shared/utilities";
import { isSupportedUrl, siteForUrl, URL_PATTERNS } from "../integrations/sites/registry";
import type { SiteProfile } from "../integrations/sites/site-profile";
import { createLogger } from "../shared/logger";

const log = createLogger("background/tabs");

interface LastTab {
  tabId: number;
  at: number;
}

export async function rememberIfChatTab(tabId: number): Promise<void> {
  try {
    const tab = await browser.tabs.get(tabId);
    if (isSupportedUrl(tab.url)) {
      const value: LastTab = { tabId, at: Date.now() };
      await browser.storage.session.set({ [STORAGE_KEYS.lastChatTab]: value });
    }
  } catch {
    /* tab vanished */
  }
}

export function startTabTracking(): void {
  browser.tabs.onActivated.addListener(({ tabId }) => void rememberIfChatTab(tabId));
  browser.windows.onFocusChanged.addListener(async (windowId) => {
    if (windowId === browser.windows.WINDOW_ID_NONE) return;
    try {
      const [tab] = await browser.tabs.query({ active: true, windowId });
      if (tab?.id !== undefined) await rememberIfChatTab(tab.id);
    } catch {
      /* ignore */
    }
  });
  browser.tabs.onUpdated.addListener((tabId, info, tab) => {
    if (info.url && tab.active) void rememberIfChatTab(tabId);
  });
}

export async function hasHostPermission(): Promise<boolean> {
  return browser.permissions.contains({ origins: URL_PATTERNS });
}

export async function listChatTabs(): Promise<ChatTabInfo[]> {
  const tabs = await browser.tabs.query({ url: URL_PATTERNS });
  const stored = (await browser.storage.session.get(STORAGE_KEYS.lastChatTab))[STORAGE_KEYS.lastChatTab] as LastTab | undefined;
  const valid = tabs.filter((t) => t.id !== undefined && isSupportedUrl(t.url));
  let preferredId = stored && valid.some((t) => t.id === stored.tabId) ? stored.tabId : undefined;
  if (preferredId === undefined) {
    const lastFocused = await browser.windows.getLastFocused({ windowTypes: ["normal"] }).catch(() => undefined);
    preferredId = valid.find((t) => t.active && t.windowId === lastFocused?.id)?.id ?? valid.find((t) => t.active)?.id ?? valid[0]?.id;
  }
  return valid.map((t) => {
    const site = siteForUrl(t.url)!;
    return {
      id: t.id!,
      site: { id: site.id, name: site.name },
      windowId: t.windowId ?? -1,
      title: t.title || site.name,
    url: t.url ?? "",
      active: !!t.active,
      preferred: t.id === preferredId,
    };
  });
}

/** Throws unless the tab exists and is on a supported chat site. Returns the tab and its site. */
export async function verifyChatTab(tabId: number): Promise<browser.tabs.Tab & { site: SiteProfile }> {
  let tab: browser.tabs.Tab;
  try {
    tab = await browser.tabs.get(tabId);
  } catch {
    throw new DeepMindError("TAB_CLOSED");
  }
  if (!tab.url) {
    // Without host permission Firefox hides the URL of the tab.
    if (!(await hasHostPermission())) throw new DeepMindError("NO_HOST_PERMISSION");
    throw new DeepMindError("WRONG_SITE");
  }
  const site = siteForUrl(tab.url);
  if (!site) throw new DeepMindError("WRONG_SITE", tab.url);
  return Object.assign(tab, { site });
}

export async function sendToContent<T extends ContentRequest["type"]>(
  tabId: number,
  request: Extract<ContentRequest, { type: T }>,
): Promise<ContentResponseMap[T]> {
  let res: Result<ContentResponseMap[T]> | undefined;
  try {
    res = (await browser.tabs.sendMessage(tabId, request)) as Result<ContentResponseMap[T]> | undefined;
  } catch (err) {
    const info = toErrorInfo(err, "CONTENT_SCRIPT_UNAVAILABLE");
    throw Object.assign(new Error(info.message), info);
  }
  if (!res) throw new DeepMindError("CONTENT_SCRIPT_UNAVAILABLE", "no response from the page");
  if (!res.ok) throw Object.assign(new Error(res.error.message), res.error);
  return res.data;
}

/** Makes sure the content script is running in the tab (injects it into tabs opened before installation). */
export async function ensureContentScript(tabId: number): Promise<void> {
  try {
    await sendToContent(tabId, { target: "content", type: "cs/ping" });
    return;
  } catch {
    /* not loaded yet */
  }
  try {
    await browser.scripting.executeScript({ target: { tabId }, files: [CONTENT_SCRIPT_PATH] });
  } catch (err) {
    log.warn("content script injection failed", err);
    if (!(await hasHostPermission())) throw new DeepMindError("NO_HOST_PERMISSION");
    throw new DeepMindError("CONTENT_SCRIPT_UNAVAILABLE", err instanceof Error ? err.message : String(err));
  }
  for (let i = 0; i < 10; i++) {
    try {
      await sendToContent(tabId, { target: "content", type: "cs/ping" });
      return;
    } catch {
      await sleep(200);
    }
  }
  throw new DeepMindError("CONTENT_SCRIPT_UNAVAILABLE");
}
