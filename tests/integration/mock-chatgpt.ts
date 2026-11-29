/**
 * Installs the ChatGPT DOM fixture into the jsdom document and simulates the
 * site's behaviour:
 *  - a ProseMirror-like editor that handles paste by turning lines into
 *    paragraphs (and ignores direct DOM writes it did not make itself only
 *    when `handlePaste` is off — then the direct write path is exercised);
 *  - sending on Enter or with [data-testid="send-button"];
 *  - while generating, the send button is replaced by
 *    [data-testid="stop-button"] and Enter does nothing;
 *  - uploads show a chip with a progress spinner, then the file type label.
 */
import { readFileSync } from "node:fs";
import path from "node:path";

export interface ChatGptMockOptions {
  acceptEnter?: boolean;
  handlePaste?: boolean;
  generating?: boolean;
  uploadResult?: "ok" | "failed";
  uploadDelayMs?: number;
}

export const CHATGPT_FIXTURE = readFileSync(path.join(__dirname, "../fixtures/chatgpt-page.html"), "utf8");

export function installMockChatGpt(opts: ChatGptMockOptions = {}) {
  const o = { acceptEnter: true, handlePaste: true, generating: false, uploadResult: "ok", uploadDelayMs: 300, ...opts };
  document.body.innerHTML = CHATGPT_FIXTURE;
  const editor = document.querySelector<HTMLElement>("#prompt-textarea")!;
  const slot = document.querySelector<HTMLElement>(".send-slot")!;
  const turns = document.querySelector<HTMLElement>(".turns")!;
  const attachments = document.querySelector<HTMLElement>(".attachments")!;
  const input = document.querySelector<HTMLInputElement>('input[type="file"]')!;
  const state = { generating: o.generating, stopped: false };
  const sent: string[] = [];

  const text = () => [...editor.querySelectorAll(":scope > p")].map((p) => p.textContent ?? "").join("\n");
  const setParagraphs = (value: string) => {
    editor.replaceChildren(
      ...value.split("\n").map((line) => {
        const p = document.createElement("p");
        if (line) p.textContent = line;
        else p.appendChild(document.createElement("br"));
        return p;
      }),
    );
  };
  const clear = () => {
    editor.innerHTML = '<p data-placeholder="Ask anything" class="placeholder"><br></p>';
  };

  const renderButton = () => {
    slot.replaceChildren();
    const b = document.createElement("button");
    b.type = "button";
    b.appendChild(document.createElementNS("http://www.w3.org/2000/svg", "svg"));
    if (state.generating) {
      b.setAttribute("data-testid", "stop-button");
      b.setAttribute("aria-label", "Stop streaming");
      b.addEventListener("click", () => {
        state.stopped = true;
      });
    } else {
      b.id = "composer-submit-button";
      b.setAttribute("data-testid", "send-button");
      b.setAttribute("aria-label", "Send prompt");
      if (!text().trim()) b.disabled = true;
      b.addEventListener("click", () => doSend());
    }
    slot.appendChild(b);
  };

  const doSend = () => {
    if (state.generating) return;
    const v = text();
    if (!v.trim()) return;
    sent.push(v);
    const article = document.createElement("article");
    article.setAttribute("data-testid", `conversation-turn-${turns.children.length + 1}`);
    const msg = document.createElement("div");
    msg.setAttribute("data-message-author-role", "user");
    msg.setAttribute("data-message-id", `u-${sent.length + 10}`);
    msg.textContent = v;
    article.appendChild(msg);
    turns.appendChild(article);
    clear();
    renderButton();
  };

  editor.addEventListener("paste", (e) => {
    if (!o.handlePaste) return;
    const data = (e as unknown as { clipboardData: DataTransfer | null }).clipboardData;
    if (!data) return;
    e.preventDefault();
    const files = Array.from((data.files ?? []) as ArrayLike<File>);
    if (files.length) {
      addChips(files);
      return;
    }
    setParagraphs(data.getData("text/plain"));
    renderButton();
  });
  editor.addEventListener("input", () => renderButton());
  editor.addEventListener("keydown", (e) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      if (o.acceptEnter) doSend();
    }
  });

  const addChips = (files: File[]) => {
    for (const f of files) {
      const chip = document.createElement("div");
      chip.className = "group relative inline-block text-sm";
      const name = document.createElement("div");
      name.className = "truncate font-semibold";
      name.textContent = f.name;
      const label = document.createElement("div");
      label.className = "truncate";
      const spinner = document.createElement("div");
      spinner.setAttribute("role", "progressbar");
      spinner.className = "animate-spin";
      chip.append(spinner, name, label);
      attachments.appendChild(chip);
      setTimeout(() => {
        spinner.remove();
        label.textContent = o.uploadResult === "ok" ? "File" : "Upload failed";
      }, o.uploadDelayMs);
    }
  };

  Object.defineProperty(input, "files", {
    configurable: true,
    get() {
      return (this as { _files?: unknown })._files ?? [];
    },
    set(v) {
      (this as { _files?: unknown })._files = v;
    },
  });
  input.addEventListener("change", () => addChips(Array.from(input.files as unknown as File[])));

  renderButton();
  return {
    editor,
    input,
    attachments,
    sent,
    text,
    state,
    setGenerating(v: boolean) {
      state.generating = v;
      renderButton();
    },
  };
}
