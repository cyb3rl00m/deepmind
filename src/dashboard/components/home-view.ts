/** Main dashboard: GitHub Mode hero card and feature cards. */
import { getCommands } from "../../github-mode/command-registry";
import { githubStatusLabel, githubModeStatus, type AppState, type ViewId } from "../state";
import { button, h, icon, replace, type IconName } from "./dom";

export interface HomeContext {
  navigate(view: ViewId): void;
  activate(): void;
}

function featureCard(title: string, text: string, iconName: IconName, tone: string, onClick: () => void): HTMLButtonElement {
  return h(
    "button",
    { class: "card", type: "button", onClick, title: `Open ${title}` },
    h("div", { class: "card-title" }, h("span", { class: `icon-badge ${tone}` }, icon(iconName)), title),
    h("div", { class: "card-text", text }),
  );
}

export function createHomeView(ctx: HomeContext) {
  const statusPill = h("span", { class: "pill" });
  const activateBtn = button("Activate GitHub Mode", () => ctx.activate(), { variant: "primary", iconName: "play", large: true });
  const hint = h("div", { class: "small muted" });

  const root = h(
    "section",
    { class: "stack" },
    h(
      "div",
      { class: "hero" },
      h(
        "div",
        {},
        h("h2", {}, h("span", { class: "icon-badge" }, icon("branch", 18)), "GitHub Mode"),
        h("p", {
          text: "Turns the open DeepSeek or ChatGPT conversation into a structured repository development assistant: complete files, a repository tree and a machine-readable file protocol that DeepMind can extract into a ZIP.",
        }),
        h("div", { class: "row" }, statusPill, hint),
      ),
      h("div", { class: "row" }, activateBtn, button("Open", () => ctx.navigate("github"), { variant: "ghost", iconName: "chevronRight" })),
    ),
    h(
      "div",
      { class: "grid grid-3" },
      featureCard(
        "Repository Extraction",
        "Scroll through the conversation, collect every generated file, validate the result and download the repository as a ZIP.",
        "download",
        "green",
        () => ctx.navigate("extraction"),
      ),
      featureCard(
        "Command Centre",
        `${getCommands().length} commands (/debug, /audit, /continue, /export-ready…) written straight into the chat message box.`,
        "terminal",
        "purple",
        () => ctx.navigate("commands"),
      ),
      featureCard("Settings", "Activation, command submission, scrolling speed, conflict handling and diagnostics.", "sliders", "muted", () =>
        ctx.navigate("settings"),
      ),
    ),
  );

  function update(s: AppState) {
    const st = githubModeStatus(s);
    const meta = githubStatusLabel(st, s);
    statusPill.className = `pill ${meta.tone}${st === "activating" ? " busy" : ""}`;
    statusPill.textContent = meta.label;
    activateBtn.disabled = s.activationRunning || s.connection !== "connected";
    replace(
      hint,
      s.connection !== "connected"
        ? "Open chat.deepseek.com or chatgpt.com and select its tab in the header to activate."
        : st === "active" || st === "confirmed"
          ? "Use the Command Centre or start building. Activating again re-sends the instructions."
          : "",
    );
  }

  return { root, update };
}
