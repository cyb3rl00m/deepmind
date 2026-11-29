/** Settings page, including diagnostics. Every change is saved immediately. */
import { DEFAULT_SETTINGS, type Settings } from "../../settings/settings";
import { URL_PATTERNS } from "../../integrations/sites/registry";
import { getLogEntries } from "../../shared/logger";
import { APP_VERSION } from "../../shared/constants";
import { call } from "../api";
import type { AppState } from "../state";
import { confirmDialog, errorToast, toast } from "./feedback";
import { button, h, icon, replace, toggle, type Child } from "./dom";

export interface SettingsContext {
  updateSettings(mutator: (s: Settings) => void): Promise<void>;
  replaceSettings(s: Settings): Promise<void>;
  refreshPermission(): Promise<void>;
  getState(): AppState;
}

type Path<G extends keyof Settings> = { group: G; key: keyof Settings[G] };

function field(label: string, help: string, control: Child): HTMLDivElement {
  return h("div", { class: "field" }, h("div", { class: "field-label", text: label }), h("div", { class: "field-help", text: help }), h("div", { class: "field-control" }, control));
}

export function createSettingsView(ctx: SettingsContext) {
  const body = h("div", { class: "stack" });
  const logView = h("pre", { class: "log-view hidden" });
  const pageReportView = h("pre", { class: "log-view hidden" });
  let current: AppState | null = null;

  function set<G extends keyof Settings>(p: Path<G>, value: unknown) {
    void ctx.updateSettings((s) => {
      (s[p.group] as Record<string, unknown>)[p.key as string] = value;
    });
  }

  function boolField<G extends keyof Settings>(s: Settings, group: G, key: keyof Settings[G], label: string, help: string) {
    return field(label, help, toggle(Boolean(s[group][key]), (v) => set({ group, key }, v), label));
  }

  function selectField<G extends keyof Settings>(s: Settings, group: G, key: keyof Settings[G], label: string, help: string, options: [string, string][]) {
    const sel = h("select", { class: "select", attrs: { "aria-label": label } }, options.map(([v, t]) => h("option", { value: v, text: t })));
    sel.value = String(s[group][key]);
    sel.addEventListener("change", () => set({ group, key }, sel.value));
    return field(label, help, sel);
  }

  function numberField<G extends keyof Settings>(s: Settings, group: G, key: keyof Settings[G], label: string, help: string, min: number, max: number, step: number) {
    const input = h("input", { class: "input", type: "number", value: String(s[group][key]), attrs: { min, max, step, "aria-label": label, style: "width: 120px" } });
    input.addEventListener("change", () => {
      const n = Number(input.value);
      if (Number.isFinite(n)) set({ group, key }, n);
    });
    return field(label, help, input);
  }

  async function showLogs() {
    const r = await call("diagnostics/logs");
    const entries = [...(r.ok ? r.data.entries.map((e) => ({ ...e, context: `bg:${e.context}` })) : []), ...getLogEntries()].sort((a, b) => a.time.localeCompare(b.time));
    logView.textContent = entries.length ? entries.map((e) => `${e.time} ${e.level.toUpperCase().padEnd(5)} [${e.context}] ${e.message}`).join("\n") : "No log entries. Enable diagnostic logging to record more detail.";
    logView.classList.remove("hidden");
  }

  async function pageReport() {
    const tabId = ctx.getState().selectedTabId;
    if (tabId === null) {
      toast("Select a DeepSeek or ChatGPT tab in the header first.", "warn");
      return;
    }
    const r = await call("diagnostics/page", { tabId });
    if (!r.ok) {
      errorToast(r.error);
      return;
    }
    const text = JSON.stringify({ deepmind: APP_VERSION, ...r.data }, null, 2);
    pageReportView.textContent = text;
    pageReportView.classList.remove("hidden");
    try {
      await navigator.clipboard.writeText(text);
      toast("Page structure report copied to the clipboard.", "ok");
    } catch {
      toast("Report shown below — select it and copy it manually.", "info");
    }
  }

  async function clearData() {
    const okay = await confirmDialog(
      "Clear stored extension data?",
      "This resets all DeepMind settings, the remembered window size and activation records. Conversations in DeepSeek and ChatGPT are not affected.",
      "Clear data",
    );
    if (!okay) return;
    const r = await call("diagnostics/clear");
    if (r.ok) {
      await ctx.replaceSettings(structuredClone(DEFAULT_SETTINGS));
      toast("Stored extension data cleared. Settings were reset to defaults.", "ok");
    } else errorToast(r.error);
  }

  async function requestPermission() {
    try {
      const granted = await browser.permissions.request({ origins: URL_PATTERNS });
      toast(granted ? "Access to chat.deepseek.com and chatgpt.com granted." : "Permission was not granted.", granted ? "ok" : "warn");
    } catch (err) {
      toast(`Permission request failed: ${err instanceof Error ? err.message : String(err)}`, "err");
    }
    await ctx.refreshPermission();
  }

  function render(state: AppState) {
    const s = state.settings;
    replace(
      body,
      h(
        "div",
        { class: "panel" },
        h("h2", { text: "General" }),
        selectField(s, "general", "appearance", "Appearance", "Colour theme of the DeepMind window.", [["dark", "Dark"], ["light", "Light"], ["system", "Follow system"]]),
        boolField(s, "general", "autoDetectConnection", "Automatic connection detection", "Check the chat tab every few seconds. When off, use the refresh button in the header."),
        boolField(s, "general", "rememberWindowState", "Remember window size and position", "Reopen the DeepMind window where you left it (where Firefox allows it)."),
        boolField(s, "general", "autoOpenResultsAfterExtraction", "Show results after extraction", "Scroll to the summary and file preview when an extraction finishes."),
        boolField(s, "general", "restoreScrollPosition", "Restore conversation position", "After extraction, scroll the conversation back to where it was."),
      ),
      h(
        "div",
        { class: "panel" },
        h("h2", { text: "GitHub Mode" }),
        boolField(s, "githubMode", "preferAttachment", "Attach GitHub Mode.md as a file", "Try to upload the prompt as a real attachment first."),
        boolField(s, "githubMode", "autoSendActivation", "Automatically send the activation message", "Send the activation message after the attachment (or inline text) is in place."),
        boolField(s, "githubMode", "inlineFallback", "Use inline prompt fallback", "If attaching fails, insert the complete prompt text into the message instead. You are always told when this happens."),
        boolField(s, "githubMode", "showCommandDescriptions", "Display command descriptions", "Show a short explanation under each command button."),
        boolField(s, "githubMode", "autoSubmitCommands", "Automatic command submission", "Send commands immediately. When off, commands are only written into the message box for you to review."),
      ),
      h(
        "div",
        { class: "panel" },
        h("h2", { text: "Extraction" }),
        selectField(s, "extraction", "scrollSpeed", "Automatic scrolling speed", "How far each scroll step moves (slow = smallest steps, safest for very long answers).", [["slow", "Slow"], ["normal", "Normal"], ["fast", "Fast"]]),
        numberField(s, "extraction", "scrollDelayMs", "Delay between scroll operations (ms)", "Time the chat page gets to render after each step. Increase it if messages are missed.", 100, 5000, 50),
        numberField(s, "extraction", "timeoutSeconds", "Extraction timeout (seconds)", "Stop after this long. Collected content is kept.", 30, 3600, 30),
        selectField(s, "extraction", "duplicateStrategy", "Duplicate-file resolution", "What to do when a file was output in different versions.", [["latest", "Use the latest complete version"], ["earliest", "Use the earliest complete version"], ["keep-all", "Keep all (others as .conflict-N)"]]),
        boolField(s, "extraction", "includeIncomplete", "Include incomplete files in the ZIP", "Off by default: incomplete files are only listed in the report."),
        boolField(s, "extraction", "includeUnsupported", "Include unsupported files in the ZIP", "Binary files without base64 encoding are added as text. Unsafe paths are never included."),
        boolField(
          s,
          "extraction",
          "requireGitHubBaseline",
          "Require a complete GitHub repository",
          "A repository without README, LICENSE and .gitignore is reported with warnings instead of as complete.",
        ),
        boolField(s, "extraction", "legacyParsing", "Detect files without the DeepMind protocol", "Also extract \"filename + code block\" pairs from answers written before GitHub Mode was active."),
      ),
      h(
        "div",
        { class: "panel" },
        h("h2", { text: "Diagnostics" }),
        boolField(s, "diagnostics", "logging", "Enable diagnostic logging", "Record detailed events in memory. Logs never contain conversation content, cookies or credentials."),
        boolField(s, "diagnostics", "showIntegrationErrors", "Show integration errors", "Show detailed error boxes with error codes instead of short notifications."),
        field(
          "Access to chat.deepseek.com and chatgpt.com",
          state.permission === false ? "Not granted — DeepMind cannot connect to the chat sites." : "Required to read and write the DeepSeek and ChatGPT pages.",
          state.permission === false
            ? button("Grant site access", () => void requestPermission(), { variant: "primary", iconName: "shield" })
            : h("span", { class: `pill ${state.permission ? "ok" : ""}`, text: state.permission ? "Granted" : "Checking…" }),
        ),
        field("Diagnostic log", "Recent warnings and errors from the background script and this window.", button("View log", () => void showLogs(), { iconName: "eye" })),
        logView,
        field(
          "Page structure report",
          "If DeepMind cannot find the messages or the message box, create this report on the affected chat tab and send it to the developer. It lists which selectors match and how the page is structured — no conversation text.",
          button("Create and copy report", () => void pageReport(), { iconName: "report" }),
        ),
        pageReportView,
        field("Clear stored extension data", "Reset settings and remove remembered state. Asks for confirmation.", button("Clear data", () => void clearData(), { variant: "danger", iconName: "trash" })),
      ),
    );
  }

  const root = h(
    "section",
    { class: "stack" },
    h("div", {}, h("h1", { class: "view-title" }, h("span", { class: "icon-badge muted" }, icon("sliders", 18)), "Settings"), h("p", { class: "view-subtitle", text: "Changes are saved automatically." })),
    body,
  );

  function update(state: AppState) {
    // Re-render only when settings or permission changed (keeps focus while typing).
    if (current && current.settings === state.settings && current.permission === state.permission) return;
    current = state;
    render(state);
  }

  return { root, update };
}
