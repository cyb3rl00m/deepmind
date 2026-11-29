/** Command Centre: one button per command from the central registry. */
import { getCommands } from "../../github-mode/command-registry";
import type { CommandCategory, CommandDefinition } from "../../github-mode/commands/definitions";
import type { Settings } from "../../settings/settings";
import { call } from "../api";
import { githubStatusLabel, githubModeStatus, siteOrChat, type AppState } from "../state";
import { alertBox, errorBox, errorToast, toast } from "./feedback";
import { h, icon, replace, toggle } from "./dom";

export interface CommandsContext {
  getState(): AppState;
  updateSettings(mutator: (s: Settings) => void): Promise<void>;
}

const GROUPS: { id: CommandCategory; title: string }[] = [
  { id: "analyse", title: "Analyse" },
  { id: "change", title: "Change code" },
  { id: "output", title: "Repository output" },
];

export function createCommandsView(ctx: CommandsContext) {
  const contextInput = h("textarea", {
    class: "textarea",
    attrs: { placeholder: "Context for the command (required for /troubleshoot and /add-feature), e.g. \"Create a user authentication system\"", rows: 3, "aria-label": "Command context" },
  });
  const statusPill = h("span", { class: "pill" });
  const banner = h("div");
  const feedback = h("div");
  const autoSubmitSlot = h("span");
  const buttons = new Map<string, HTMLButtonElement>();
  const descs: HTMLElement[] = [];
  let busy = false;

  async function run(def: CommandDefinition) {
    const s = ctx.getState();
    if (busy) return;
    if (s.selectedTabId === null || s.connection !== "connected") {
      toast("No chat is connected. Select a DeepSeek or ChatGPT tab in the header.", "warn");
      return;
    }
    const context = contextInput.value;
    if (def.input === "required" && !context.trim()) {
      replace(feedback, alertBox("warn", `${def.command} needs context`, def.placeholder ?? "Describe what you need in the field above."));
      contextInput.focus();
      return;
    }
    busy = true;
    buttons.forEach((b) => (b.disabled = true));
    const submit = s.settings.githubMode.autoSubmitCommands;
    const r = await call("command/insert", { tabId: s.selectedTabId, commandId: def.id, context: def.input === "none" ? "" : context, submit });
    busy = false;
    buttons.forEach((b) => (b.disabled = false));
    if (r.ok) {
      const preview = r.data.text.length > 140 ? `${r.data.text.slice(0, 140)}…` : r.data.text;
      replace(
        feedback,
        alertBox(
          "ok",
          r.data.sent ? `${def.command} sent to ${siteOrChat(s)}` : `${def.command} inserted into the ${siteOrChat(s)} message box`,
          r.data.sent ? preview : `${preview}\nReview it in ${siteOrChat(s)} and press Enter to send.`,
        ),
      );
      if (def.input !== "none" && context.trim()) contextInput.value = "";
    } else {
      replace(feedback, errorBox(r.error, s.settings.diagnostics.showIntegrationErrors));
      if (!s.settings.diagnostics.showIntegrationErrors) errorToast(r.error);
    }
  }

  const groups = GROUPS.map((g) => {
    const defs = getCommands().filter((c) => c.category === g.id);
    return h(
      "div",
      {},
      h("div", { class: "command-group-title", text: g.title }),
      h(
        "div",
        { class: "command-grid" },
        defs.map((def) => {
          const desc = h("span", { class: "command-desc", text: def.description });
          descs.push(desc);
          const btn = h(
            "button",
            { class: "command", type: "button", title: `${def.command} — ${def.description}`, onClick: () => void run(def) },
            h(
              "span",
              { class: "command-name" },
              icon("terminal", 14),
              def.command,
              def.input === "required" ? h("span", { class: "req", text: "needs context" }) : def.input === "optional" ? h("span", { class: "req muted", text: "context optional" }) : null,
            ),
            desc,
          );
          buttons.set(def.id, btn);
          return btn;
        }),
      ),
    );
  });

  const root = h(
    "section",
    { class: "stack" },
    h("div", {}, h("h1", { class: "view-title" }, h("span", { class: "icon-badge purple" }, icon("terminal", 18)), "Command Centre"), h("p", { class: "view-subtitle", text: "Each button writes its command into the chat message box of the selected tab." })),
    banner,
    h(
      "div",
      { class: "panel stack" },
      h("div", { class: "panel-header" }, h("h2", { text: "Context" }), h("span", { class: "spacer" }), statusPill),
      contextInput,
      h("div", { class: "row small muted" }, autoSubmitSlot, h("span", { text: "Send immediately after inserting (otherwise you review and press Enter in the chat)" })),
    ),
    feedback,
    h("div", { class: "panel stack" }, groups),
  );

  function update(s: AppState) {
    const st = githubModeStatus(s);
    const meta = githubStatusLabel(st, s);
    statusPill.className = `pill ${meta.tone}`;
    statusPill.textContent = meta.label;
    replace(
      autoSubmitSlot,
      toggle(s.settings.githubMode.autoSubmitCommands, (v) => void ctx.updateSettings((x) => (x.githubMode.autoSubmitCommands = v)), "Automatic command submission"),
    );
    descs.forEach((d) => d.classList.toggle("hidden", !s.settings.githubMode.showCommandDescriptions));
    const nodes: Node[] = [];
    if (s.connection !== "connected") nodes.push(alertBox("warn", "No chat is connected", "Select a DeepSeek or ChatGPT tab in the header. Commands are written into that tab only."));
    else if (st === "inactive") nodes.push(alertBox("info", "GitHub Mode is not active in this conversation", `Commands still work, but ${siteOrChat(s)} only understands them after GitHub Mode is activated.`));
    replace(banner, nodes);
    buttons.forEach((b) => (b.disabled = busy || s.connection !== "connected"));
  }

  return { root, update };
}
