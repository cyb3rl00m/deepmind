/** GitHub Mode page: activation, step log, prompt preview and download. */
import { GITHUB_MODE_FILE_NAME } from "../../shared/constants";
import { formatBytes, utf8Length } from "../../shared/utilities";
import { call } from "../api";
import { saveBlob } from "../download";
import { githubStatusLabel, githubModeStatus, siteOrChat, type AppState } from "../state";
import { alertBox, errorBox, errorToast, toast } from "./feedback";
import { button, h, icon, replace } from "./dom";

export interface GitHubViewContext {
  activate(): void;
  getState(): AppState;
}

export function createGitHubView(ctx: GitHubViewContext) {
  const statusPill = h("span", { class: "pill" });
  const activateBtn = button("Activate GitHub Mode", () => ctx.activate(), { variant: "primary", iconName: "play", large: true });
  const result = h("div", { class: "stack" });
  const promptInfo = h("div", { class: "small muted", text: "Not loaded yet." });
  const preview = h("pre", { class: "prompt-preview hidden" });
  let promptText: string | null = null;

  async function loadPrompt(): Promise<string | null> {
    if (promptText !== null) return promptText;
    const r = await call("prompt/get");
    if (!r.ok) {
      errorToast(r.error);
      return null;
    }
    promptText = r.data.text;
    promptInfo.textContent = `${GITHUB_MODE_FILE_NAME} · ${formatBytes(utf8Length(promptText))} · ${promptText.split("\n").length} lines · protocol DEEPMIND-PROTOCOL/1`;
    return promptText;
  }

  const previewBtn = button("Preview", async () => {
    const text = await loadPrompt();
    if (text === null) return;
    preview.textContent = text;
    preview.classList.toggle("hidden");
    previewBtn.lastChild!.textContent = preview.classList.contains("hidden") ? "Preview" : "Hide preview";
  }, { iconName: "eye" });

  const downloadBtn = button(`Download ${GITHUB_MODE_FILE_NAME}`, async () => {
    const text = await loadPrompt();
    if (text === null) return;
    try {
      const outcome = await saveBlob(new Blob([text], { type: "text/markdown" }), GITHUB_MODE_FILE_NAME);
      if (outcome.state === "complete") toast(`Saved ${outcome.filename}`, "ok");
      else toast("Download cancelled.", "info");
    } catch (err) {
      errorToast({ code: "DOWNLOAD_BLOCKED", message: err instanceof Error ? err.message : String(err) });
    }
  }, { iconName: "download", title: "Save the prompt file to attach it to the chat manually" });

  const root = h(
    "section",
    { class: "stack" },
    h("div", {}, h("h1", { class: "view-title" }, h("span", { class: "icon-badge" }, icon("branch", 18)), "GitHub Mode"), h("p", { class: "view-subtitle", text: "Attach the GitHub Mode instructions to the selected DeepSeek or ChatGPT conversation." })),
    h(
      "div",
      { class: "panel" },
      h("div", { class: "panel-header" }, h("h2", { text: "Activation" }), h("span", { class: "spacer" }), statusPill),
      h(
        "p",
        { class: "muted small" },
        `DeepMind tries to attach ${GITHUB_MODE_FILE_NAME} as a real file (upload input, then paste, then drag-and-drop) and checks that the chat shows it. If the chat does not accept the file, the full instructions are written into the message instead (inline fallback) and you are told so.`,
      ),
      h("div", { class: "row" }, activateBtn),
    ),
    result,
    h(
      "div",
      { class: "panel" },
      h("div", { class: "panel-header" }, h("h2", { text: `${GITHUB_MODE_FILE_NAME}` }), h("span", { class: "spacer" }), previewBtn, downloadBtn),
      promptInfo,
      preview,
    ),
  );

  let promptRequested = false;

  function update(s: AppState) {
    if (s.view === "github" && !promptRequested) {
      promptRequested = true;
      void loadPrompt();
    }
    const st = githubModeStatus(s);
    const meta = githubStatusLabel(st, s);
    const site = siteOrChat(s);
    statusPill.className = `pill ${meta.tone}${st === "activating" ? " busy" : ""}`;
    statusPill.textContent = meta.label;
    activateBtn.disabled = s.activationRunning || s.connection !== "connected";
    replace(activateBtn, s.activationRunning ? icon("loader", 16, "spin") : icon("play"), s.activationRunning ? "Activating…" : "Activate GitHub Mode");

    const r = s.activationResult;
    const nodes: Node[] = [];
    if (s.connection !== "connected" && !s.activationRunning) {
      nodes.push(alertBox("warn", `${site === "the chat" ? "The chat" : site} is not ready`, s.connectionError?.recovery ?? "Open https://chat.deepseek.com/ or https://chatgpt.com/, sign in, and select its tab in the header."));
    }
    if (r) {
      if (r.ok) {
        const title =
          r.method === "attachment"
            ? r.sent
              ? `${GITHUB_MODE_FILE_NAME} attached and activation message sent`
              : `${GITHUB_MODE_FILE_NAME} attached — activation message ready to send`
            : r.sent
              ? "Inline fallback used: instructions sent as message text"
              : "Inline fallback used: instructions written into the message box";
        const body =
          r.method === "inline"
            ? `${site === "the chat" ? "The chat" : site} did not accept ${GITHUB_MODE_FILE_NAME} as an attachment, so its complete content was inserted into the message instead.`
            : r.sent
              ? `Wait for ${site}'s acknowledgement; the status changes to "confirmed" when it replies.`
              : `Review the message in ${site} and press Enter to send it.`;
        nodes.push(alertBox(r.method === "inline" ? "warn" : "ok", title, body));
      } else if (r.error) {
        nodes.push(errorBox(r.error, s.settings.diagnostics.showIntegrationErrors));
      }
      if (r.steps.length) {
        nodes.push(
          h(
            "div",
            { class: "panel" },
            h("h3", { text: "Activation steps" }),
            h(
              "ol",
              { class: "steps" },
              r.steps.map((step) =>
                h(
                  "li",
                  {},
                  h("span", { class: step.ok ? "ok" : "fail" }, icon(step.ok ? "check" : "x")),
                  h("div", {}, h("div", { text: step.step }), h("div", { class: "step-detail", text: step.detail })),
                ),
              ),
            ),
          ),
        );
      }
    }
    replace(result, nodes);
  }

  return { root, update, loadPrompt };
}
