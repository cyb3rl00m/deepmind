/** Dashboard application state (single observable store). */
import type { ActivationRecord } from "../shared/messages";
import type { ActivationResult, ChatTabInfo, IntegrationErrorInfo, PageState } from "../shared/types";
import { DEFAULT_SETTINGS, type Settings } from "../settings/settings";
import { SITE_NAMES } from "../integrations/sites/registry";

export type ViewId = "home" | "github" | "commands" | "extraction" | "settings";

export type Connection = "checking" | "no-tab" | "no-permission" | "wrong-site" | "unreachable" | "loading" | "connected";

export type GitHubModeStatus = "inactive" | "activating" | "prepared" | "active" | "confirmed";

export interface AppState {
  view: ViewId;
  settings: Settings;
  tabs: ChatTabInfo[];
  selectedTabId: number | null;
  permission: boolean | null;
  connection: Connection;
  connectionError: IntegrationErrorInfo | null;
  page: PageState | null;
  activationRecord: ActivationRecord | null;
  activationRunning: boolean;
  activationResult: ActivationResult | null;
  extractionRunning: boolean;
}

type Listener = (state: AppState, prev: AppState) => void;

export function createStore(initial: AppState) {
  let state = initial;
  const listeners = new Set<Listener>();
  return {
    get: () => state,
    set(patch: Partial<AppState>) {
      const prev = state;
      state = { ...state, ...patch };
      for (const l of listeners) l(state, prev);
    },
    subscribe(l: Listener) {
      listeners.add(l);
      return () => listeners.delete(l);
    },
  };
}

export type Store = ReturnType<typeof createStore>;

export const initialState: AppState = {
  view: "home",
  settings: DEFAULT_SETTINGS,
  tabs: [],
  selectedTabId: null,
  permission: null,
  connection: "checking",
  connectionError: null,
  page: null,
  activationRecord: null,
  activationRunning: false,
  activationResult: null,
  extractionRunning: false,
};

export function githubModeStatus(s: AppState): GitHubModeStatus {
  if (s.activationRunning) return "activating";
  if (s.page?.githubMode.acknowledged) return "confirmed";
  if (s.page?.githubMode.activationSent) return "active";
  const r = s.activationRecord;
  if (r && s.page) {
    const sameConversation = r.conversationId === s.page.conversationId || (r.conversationId === null && Date.now() - r.at < 10 * 60_000);
    if (sameConversation) return r.sent ? "active" : "prepared";
  }
  return "inactive";
}

/** "DeepSeek or ChatGPT" when no specific chat site is selected. */
export const ANY_SITE = SITE_NAMES;

/** Name of the chat site the selected tab is on ("DeepSeek", "ChatGPT"), or "DeepSeek or ChatGPT". */
export function siteName(s: AppState): string {
  return s.page?.site.name ?? s.tabs.find((t) => t.id === s.selectedTabId)?.site.name ?? ANY_SITE;
}

/** Like siteName, but "the chat" when no site is selected (reads better inside sentences). */
export function siteOrChat(s: AppState): string {
  const n = siteName(s);
  return n === ANY_SITE ? "the chat" : n;
}

type Tone = "ok" | "warn" | "err" | "info" | "";

export function githubStatusLabel(st: GitHubModeStatus, s: AppState): { label: string; tone: Tone } {
  const site = siteOrChat(s);
  switch (st) {
    case "inactive":
      return { label: "GitHub Mode inactive", tone: "" };
    case "activating":
      return { label: "GitHub Mode activating", tone: "info" };
    case "prepared":
      return { label: `GitHub Mode prepared — send it in ${site}`, tone: "warn" };
    case "active":
      return { label: "GitHub Mode active", tone: "ok" };
    case "confirmed":
      return { label: `GitHub Mode active (confirmed by ${site})`, tone: "ok" };
  }
}

export function connectionLabel(s: AppState): { label: string; tone: Tone } {
  const site = siteName(s);
  switch (s.connection) {
    case "checking":
      return { label: "Checking connection…", tone: "info" };
    case "no-tab":
      return { label: `${ANY_SITE} not detected`, tone: "err" };
    case "no-permission":
      return { label: "No access to the chat sites", tone: "err" };
    case "wrong-site":
      return { label: `Tab is not on ${ANY_SITE}`, tone: "err" };
    case "unreachable":
      return { label: `${site} page not reachable`, tone: "warn" };
    case "loading":
      return { label: `${site} loading`, tone: "warn" };
    case "connected":
      return { label: `${site} connected`, tone: "ok" };
  }
}
