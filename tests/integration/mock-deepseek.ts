/**
 * Installs the DeepSeek DOM fixture into the jsdom document and simulates the
 * site's behaviour (sending on Enter / send button, attachment chips).
 */
import { readFileSync } from "node:fs";
import path from "node:path";

export interface MockOptions {
  acceptEnter?: boolean;
  acceptButton?: boolean;
  /** Text shown in the chip after "upload": a size label (accepted) or an error. */
  uploadResult?: "ok" | "unsupported";
  uploadDelayMs?: number;
  withFileInput?: boolean;
}

export const FIXTURE = readFileSync(path.join(__dirname, "../fixtures/deepseek-page.html"), "utf8");

export function installMockDeepSeek(opts: MockOptions = {}) {
  const o = { acceptEnter: true, acceptButton: true, uploadResult: "ok", uploadDelayMs: 300, withFileInput: true, ...opts };
  document.body.innerHTML = FIXTURE;
  const textarea = document.querySelector<HTMLTextAreaElement>("#chat-input")!;
  const send = document.querySelector<HTMLElement>(".send")!;
  const list = document.querySelector<HTMLElement>(".msg-list")!;
  const chips = document.querySelector<HTMLElement>(".chips")!;
  const input = document.querySelector<HTMLInputElement>('input[type="file"]')!;
  const sent: string[] = [];

  if (!o.withFileInput) input.remove();

  const doSend = () => {
    const v = textarea.value.trim();
    if (!v) return;
    sent.push(textarea.value);
    const row = document.createElement("div");
    row.className = "user-row";
    row.setAttribute("data-virtual-list-item-key", `u${sent.length + 10}`);
    row.textContent = textarea.value;
    list.appendChild(row);
    textarea.value = "";
    send.setAttribute("aria-disabled", "true");
  };
  textarea.addEventListener("input", () => send.setAttribute("aria-disabled", textarea.value.trim() ? "false" : "true"));
  textarea.addEventListener("keydown", (e) => {
    if (e.key === "Enter" && !e.shiftKey && o.acceptEnter) {
      e.preventDefault();
      doSend();
    }
  });
  send.addEventListener("click", () => {
    if (o.acceptButton && send.getAttribute("aria-disabled") !== "true") doSend();
  });

  // Browsers accept a FileList built by DataTransfer; jsdom only accepts its own FileList type.
  Object.defineProperty(input, "files", {
    configurable: true,
    get() {
      return (this as { _files?: unknown })._files ?? [];
    },
    set(v) {
      (this as { _files?: unknown })._files = v;
    },
  });
  input.addEventListener("change", () => {
    const files = input.files as unknown as File[];
    for (const f of Array.from(files)) {
      const chip = document.createElement("div");
      chip.className = "chip";
      const name = document.createElement("span");
      name.textContent = f.name;
      const state = document.createElement("span");
      state.textContent = "Uploading 35%";
      chip.append(name, state);
      chips.appendChild(chip);
      setTimeout(() => {
        state.textContent = o.uploadResult === "ok" ? `MD ${(f.size / 1024).toFixed(1)}KB` : "Unsupported file type";
      }, o.uploadDelayMs);
    }
  });

  return { textarea, send, list, chips, input, sent };
}

/** Minimal DataTransfer polyfill (jsdom has none). */
export function installDataTransferPolyfill() {
  class DT {
    private arr: File[] = [];
    private data = new Map<string, string>();
    items = { add: (f: File) => this.arr.push(f) };
    get files() {
      return Object.assign(this.arr.slice(), { item: (n: number) => this.arr[n] ?? null });
    }
    get types() {
      return [...this.data.keys(), ...(this.arr.length ? ["Files"] : [])];
    }
    setData(type: string, value: string) {
      this.data.set(type, value);
    }
    getData(type: string) {
      return this.data.get(type) ?? "";
    }
  }
  (globalThis as unknown as { DataTransfer: unknown }).DataTransfer = DT;
}

/** Minimal ClipboardEvent polyfill (jsdom has none). */
export function installClipboardEventPolyfill() {
  class CE extends Event {
    readonly clipboardData: unknown;
    constructor(type: string, init: EventInit & { clipboardData?: unknown } = {}) {
      super(type, init);
      this.clipboardData = init.clipboardData ?? null;
    }
  }
  (globalThis as unknown as { ClipboardEvent: unknown }).ClipboardEvent = CE;
}
