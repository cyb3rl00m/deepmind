/**
 * DeepMind dashboard window: header (connection + target tab), navigation and
 * the five views. All website interaction goes through the background script.
 */
import { APP_NAME, APP_VERSION, STORAGE_KEYS } from "../shared/constants";
import { createLogger, setLoggingEnabled } from "../shared/logger";
import { isExtractionEvent } from "../shared/messages";
import { loadSettings, onSettingsChanged, saveSettings, type Settings } from "../settings/settings";
import { call } from "./api";
import { createCommandsView } from "./components/commands-view";
import { button, h, icon, replace, type IconName } from "./components/dom";
import { createExtractionView } from "./components/extraction-view";
import { errorToast, toast } from "./components/feedback";
import { createGitHubView } from "./components/github-view";
import { createHomeView } from "./components/home-view";
import { createSettingsView } from "./components/settings-view";
import { connectionLabel, createStore, siteOrChat, ANY_SITE, initialState, type AppState, type Connection, type ViewId } from "./state";

const log = createLogger("dashboard");
const store = createStore(initialState);
const POLL_MS = 3000;

// ------------------------------------------------------------------ settings

async function updateSettings(mutator: (s: Settings) => void): Promise<void> {
  const next = structuredClone(store.get().settings);
  mutator(next);
  const saved = await saveSettings(next);
  store.set({ settings: saved });
}

async function replaceSettings(s: Settings): Promise<void> {
  const saved = await saveSettings(s);
  store.set({ settings: saved });
}

function applyTheme(settings: Settings) {
  const pref = settings.general.appearance;
  const dark = pref === "dark" || (pref === "system" && window.matchMedia("(prefers-color-scheme: dark)").matches);
  document.documentElement.dataset.theme = dark ? "dark" : "light";
}

// ------------------------------------------------------------------ connection

let statusInFlight = false;

async function refreshPermission() {
  const r = await call("permissions/check");
  store.set({ permission: r.ok ? r.data.granted : null });
}

async function refreshTabs() {
  const r = await call("tabs/list");
  if (!r.ok) {
    store.set({ connection: "unreachable", connectionError: r.error });
    return;
  }
  const tabs = r.data.tabs;
  const current = store.get().selectedTabId;
  const selected = tabs.some((t) => t.id === current) ? current : (tabs.find((t) => t.preferred)?.id ?? null);
  store.set({ tabs, selectedTabId: selected });
  if (tabs.length === 0) {
    await refreshPermission();
    const noPerm = store.get().permission === false;
    store.set({
      connection: noPerm ? "no-permission" : "no-tab",
      page: null,
      connectionError: noPerm
        ? { code: "NO_HOST_PERMISSION", message: "DeepMind does not have access to chat.deepseek.com or chatgpt.com.", recovery: "Grant access in Settings → Diagnostics." }
        : {
            code: "NO_CHAT_TAB",
            message: `No ${ANY_SITE} tab is open.`,
            recovery: "Open https://chat.deepseek.com/ or https://chatgpt.com/ in a Firefox tab and sign in.",
          },
    });
  }
}

const CODE_TO_CONNECTION: Record<string, Connection> = {
  NO_HOST_PERMISSION: "no-permission",
  WRONG_SITE: "wrong-site",
  TAB_CLOSED: "no-tab",
  CONTENT_SCRIPT_UNAVAILABLE: "unreachable",
};

async function refreshStatus() {
  if (statusInFlight) return;
  statusInFlight = true;
  try {
    const tabId = store.get().selectedTabId;
    if (tabId === null) {
      await refreshTabs();
      if (store.get().selectedTabId === null) return;
    }
    const id = store.get().selectedTabId!;
    const r = await call("page/status", { tabId: id });
    if (r.ok) {
      const conn: Connection = r.data.state.composerFound ? "connected" : "loading";
      store.set({
        connection: conn,
        page: r.data.state,
        activationRecord: r.data.activation,
        connectionError:
          conn === "loading"
            ? { code: "PAGE_LOADING", message: `${r.data.state.site.name} is loading or no chat is open.`, recovery: "Wait for the page to load, sign in, and open a chat." }
            : null,
      });
    } else {
      const conn = CODE_TO_CONNECTION[r.error.code] ?? "unreachable";
      store.set({ connection: conn, connectionError: r.error, page: null });
      if (r.error.code === "TAB_CLOSED") {
        store.set({ selectedTabId: null });
        await refreshTabs();
      }
      if (r.error.code === "NO_HOST_PERMISSION") store.set({ permission: false });
    }
  } finally {
    statusInFlight = false;
  }
}

async function refreshAll() {
  await refreshTabs();
  await refreshStatus();
}

// ------------------------------------------------------------------ GitHub Mode activation

async function activate() {
  const s = store.get();
  if (s.selectedTabId === null || s.activationRunning) return;
  store.set({ activationRunning: true, activationResult: null });
  const r = await call("github/activate", { tabId: s.selectedTabId });
  if (r.ok) {
    store.set({ activationRunning: false, activationResult: r.data });
    if (r.data.ok) {
      toast(
        r.data.method === "attachment"
          ? r.data.sent
            ? "GitHub Mode.md attached and activation sent."
            : `GitHub Mode.md attached. Review and send the message in ${siteOrChat(store.get())}.`
          : r.data.sent
            ? "Attachment unavailable — inline prompt fallback sent instead."
            : "Attachment unavailable — inline prompt written into the message box.",
        r.data.method === "attachment" ? "ok" : "warn",
        7000,
      );
    } else if (r.data.error) errorToast(r.data.error);
  } else {
    store.set({ activationRunning: false, activationResult: { ok: false, method: "none", sent: false, steps: [], error: r.error } });
    errorToast(r.error);
  }
  void refreshStatus();
}

// ------------------------------------------------------------------ layout

const NAV: { id: ViewId; label: string; icon: IconName }[] = [
  { id: "home", label: "Dashboard", icon: "grid" },
  { id: "github", label: "GitHub Mode", icon: "branch" },
  { id: "commands", label: "Command Centre", icon: "terminal" },
  { id: "extraction", label: "Repository Extraction", icon: "download" },
  { id: "settings", label: "Settings", icon: "sliders" },
];

function navigate(view: ViewId) {
  store.set({ view });
  window.scrollTo({ top: 0 });
}

function init() {
  const app = document.getElementById("app")!;
  const home = createHomeView({ navigate, activate: () => void activate() });
  const github = createGitHubView({ activate: () => void activate(), getState: store.get });
  const commands = createCommandsView({ getState: store.get, updateSettings });
  const extraction = createExtractionView(store);
  const settings = createSettingsView({ updateSettings, replaceSettings, refreshPermission, getState: store.get });
  const views: Record<ViewId, { root: HTMLElement; update(s: AppState): void }> = { home, github, commands, extraction, settings };

  const connPill = h("span", { class: "pill" });
  const tabSelect = h("select", { class: "select tab-select", attrs: { "aria-label": "Chat tab", title: "DeepSeek or ChatGPT tab that DeepMind controls" } });
  tabSelect.addEventListener("change", () => {
    const id = Number(tabSelect.value);
    store.set({ selectedTabId: Number.isFinite(id) ? id : null, page: null, connection: "checking", activationResult: null });
    void refreshStatus();
  });
  const refreshBtn = button("", () => void refreshAll().then(() => toast("Connection refreshed.", "info", 2000)), { variant: "ghost", iconName: "refresh", title: "Refresh connection" });
  refreshBtn.classList.add("btn-icon");
  const settingsBtn = button("", () => navigate("settings"), { variant: "ghost", iconName: "sliders", title: "Settings" });
  settingsBtn.classList.add("btn-icon");

  const header = h(
    "header",
    { class: "header" },
    h("div", { class: "brand" }, h("img", { attrs: { src: "../icons/icon-48.png", alt: "" } }), h("span", { class: "brand-name", text: APP_NAME }), h("span", { class: "brand-version", text: `v${APP_VERSION}` })),
    h("div", { class: "header-controls" }, connPill, tabSelect, refreshBtn, settingsBtn),
  );
  const navButtons = NAV.map((n) => h("button", { type: "button", onClick: () => navigate(n.id), dataset: { view: n.id } }, icon(n.icon), n.label));
  const nav = h("nav", { class: "nav", attrs: { "aria-label": "Sections" } }, navButtons);
  const main = h("main", { class: "main" });
  replace(app, header, nav, main);

  let mountedView: ViewId | null = null;

  store.subscribe((s, prev) => {
    if (s.settings !== prev.settings) {
      applyTheme(s.settings);
      setLoggingEnabled(s.settings.diagnostics.logging);
    }
    // header
    const c = connectionLabel(s);
    connPill.className = `pill ${c.tone}${s.connection === "checking" ? " busy" : ""}`;
    connPill.textContent = c.label;
    connPill.title = s.connectionError ? `${s.connectionError.message} ${s.connectionError.recovery ?? ""}` : c.label;
    if (s.tabs !== prev.tabs || s.selectedTabId !== prev.selectedTabId) {
      replace(
        tabSelect,
        s.tabs.length
          ? s.tabs.map((t) => h("option", { value: String(t.id), text: `${t.site.name} · ${t.title.slice(0, 44)}${t.active ? "" : " (background tab)"}` }))
          : h("option", { value: "", text: `No ${ANY_SITE} tab open` }),
      );
      tabSelect.value = s.selectedTabId !== null ? String(s.selectedTabId) : "";
      tabSelect.disabled = s.tabs.length === 0 || s.extractionRunning;
    }
    tabSelect.disabled = s.tabs.length === 0 || s.extractionRunning || s.activationRunning;
    // nav
    for (const b of navButtons) {
      if (b.dataset.view === s.view) b.setAttribute("aria-current", "page");
      else b.removeAttribute("aria-current");
    }
    if (mountedView !== s.view) {
      replace(main, views[s.view].root);
      mountedView = s.view;
    }
    for (const v of Object.values(views)) v.update(s);
  });

  // events from the content script (extraction progress)
  browser.runtime.onMessage.addListener((msg: unknown) => {
    if (isExtractionEvent(msg)) extraction.handleEvent(msg);
    return undefined;
  });

  // tab lifecycle
  browser.tabs.onRemoved.addListener((tabId) => {
    extraction.tabGone(tabId);
    if (tabId === store.get().selectedTabId) {
      store.set({ selectedTabId: null, page: null, connection: "checking" });
      void refreshAll();
    }
  });
  browser.tabs.onUpdated.addListener((tabId, info) => {
    if (info.url !== undefined || info.status === "complete") {
      if (tabId === store.get().selectedTabId || info.url !== undefined) void refreshAll();
    }
  });

  // remember window size / position
  let saveTimer: ReturnType<typeof setTimeout> | null = null;
  const saveWindowState = () => {
    if (!store.get().settings.general.rememberWindowState) return;
    if (saveTimer) clearTimeout(saveTimer);
    saveTimer = setTimeout(() => {
      void browser.storage.local.set({
        [STORAGE_KEYS.windowState]: { width: window.outerWidth, height: window.outerHeight, left: window.screenX, top: window.screenY },
      });
    }, 400);
  };
  window.addEventListener("resize", saveWindowState);
  window.addEventListener("beforeunload", saveWindowState);

  window.matchMedia("(prefers-color-scheme: dark)").addEventListener("change", () => applyTheme(store.get().settings));
  onSettingsChanged((s) => {
    if (JSON.stringify(s) !== JSON.stringify(store.get().settings)) store.set({ settings: s });
  });

  // polling
  setInterval(() => {
    const s = store.get();
    if (!s.settings.general.autoDetectConnection || s.activationRunning) return;
    void (s.tabs.length === 0 || s.connection !== "connected" ? refreshAll() : refreshStatus());
  }, POLL_MS);
}

async function boot() {
  const settings = await loadSettings();
  store.set({ settings });
  applyTheme(settings);
  setLoggingEnabled(settings.diagnostics.logging);
  init();
  store.set({}); // initial render
  await refreshPermission();
  await refreshAll();
  log.info("dashboard ready");
}

boot().catch((err) => {
  log.error("dashboard failed to start", err);
  const app = document.getElementById("app");
  if (app) replace(app, h("div", { class: "main" }, h("div", { class: "alert err" }, `DeepMind could not start: ${err instanceof Error ? err.message : String(err)}. Reload the extension in about:debugging.`)));
});
