/**
 * Message composer: locate, write, send.
 *
 * Textareas (DeepSeek) are written with document.execCommand("insertText")
 * first because it produces the same input events as typing (so
 * React-controlled inputs update their state), then with the native value
 * setter plus an `input` event.
 *
 * Contenteditable editors (ChatGPT's ProseMirror) are written with a paste
 * event carrying the text first: editors turn pasted lines into paragraphs
 * and keep line breaks, which insertText does not reliably do. execCommand
 * and a direct DOM write are the fallbacks.
 *
 * Every write is verified by reading the composer back. Rich editors render
 * lines as paragraphs, so contenteditable text is compared line by line.
 *
 * Sending first tries an Enter key press on the composer (both sites send on
 * Enter), then the send button. "Stop generating" and voice buttons are never
 * clicked. Success is only reported once the site has cleared the composer.
 */
import { DeepMindError } from "../../shared/errors";
import { sleep } from "../../shared/utilities";
import { startsWithKnownCommand } from "../../github-mode/command-registry";
import { siteForDocument } from "../sites/registry";
import { closestAny, isVisible, matchesAny, queryFirst } from "./dom-utils";

export type ComposerElement = HTMLTextAreaElement | HTMLElement;

export function findComposer(doc: Document): ComposerElement | null {
  return queryFirst(doc, siteForDocument(doc).selectors.composer, (el) => {
    if (el instanceof HTMLTextAreaElement && (el.disabled || el.readOnly)) return false;
    return isVisible(el);
  }) as ComposerElement | null;
}

function isTextArea(el: ComposerElement): el is HTMLTextAreaElement {
  return el.tagName === "TEXTAREA";
}

export function getComposerValue(el: ComposerElement): string {
  if (isTextArea(el)) return el.value;
  // Paragraph-based editors: one line per block element.
  const blocks = el.querySelectorAll(":scope > p, :scope > div, :scope > pre, :scope > li, :scope > ul > li, :scope > ol > li");
  if (blocks.length) return [...blocks].map((b) => b.textContent ?? "").join("\n");
  return el.innerText ?? el.textContent ?? "";
}

const normalize = (s: string) => s.replace(/\r\n?/g, "\n").replace(/ /g, " ").trim();

/** Non-empty trimmed lines: rich editors may add or drop blank lines between paragraphs. */
const lineSignature = (s: string) =>
  normalize(s)
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean)
    .join("\n");

function composerMatches(el: ComposerElement, expected: string): boolean {
  return isTextArea(el) ? normalize(el.value) === normalize(expected) : lineSignature(getComposerValue(el)) === lineSignature(expected);
}

/**
 * Smallest ancestor that contains the composer and the upload input — the
 * "input box" area where attachment chips and the send button live.
 */
export function findComposerRoot(doc: Document, composer: Element | null = findComposer(doc)): Element | null {
  if (!composer) return null;
  const site = siteForDocument(doc);
  const declared = closestAny(composer, site.selectors.composerRoot);
  if (declared && !containsConversation(doc, declared)) return declared;
  let node: Element | null = composer.parentElement;
  for (let depth = 0; node && depth < 8 && !containsConversation(doc, node); depth++, node = node.parentElement) {
    if (node.querySelector(site.selectors.fileInput.join(","))) return node;
  }
  // No upload input near the composer: use a small ancestor that does not reach into the conversation.
  let fallback: Element = composer.parentElement ?? composer;
  for (let i = 0; i < 2 && fallback.parentElement && !containsConversation(doc, fallback.parentElement); i++) fallback = fallback.parentElement;
  return fallback;
}

/** True if the element contains conversation messages (so it is larger than the input area). */
function containsConversation(doc: Document, el: Element): boolean {
  const site = siteForDocument(doc);
  try {
    if (el.querySelector(site.selectors.assistantMessage.slice(0, 2).join(","))) return true;
  } catch {
    /* ignore */
  }
  return site.messageKeyAttributes.some((a) => el.querySelector(`[${a}]`) !== null);
}

function setNativeValue(el: HTMLTextAreaElement, value: string): void {
  const proto = Object.getPrototypeOf(el) as object;
  const desc =
    Object.getOwnPropertyDescriptor(proto, "value") ??
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value");
  if (desc?.set) desc.set.call(el, value);
  else el.value = value;
  el.dispatchEvent(new Event("input", { bubbles: true }));
  el.dispatchEvent(new Event("change", { bubbles: true }));
}

function selectAll(doc: Document, el: ComposerElement): void {
  el.focus();
  if (isTextArea(el)) {
    el.select();
    return;
  }
  const range = doc.createRange();
  range.selectNodeContents(el);
  const sel = doc.getSelection();
  sel?.removeAllRanges();
  sel?.addRange(range);
}

function tryExecInsert(doc: Document, el: ComposerElement, value: string): boolean {
  try {
    selectAll(doc, el);
    if (typeof doc.execCommand !== "function") return false;
    return doc.execCommand("insertText", false, value);
  } catch {
    return false;
  }
}

/** Pastes text into a contenteditable editor, replacing its content. Returns false if the editor ignored the paste. */
async function tryPasteInsert(doc: Document, el: HTMLElement, value: string): Promise<boolean> {
  try {
    if (typeof DataTransfer === "undefined" || typeof ClipboardEvent === "undefined") return false;
    selectAll(doc, el);
    if (normalize(getComposerValue(el)) && typeof doc.execCommand === "function") {
      doc.execCommand("delete", false);
      await sleep(20);
      selectAll(doc, el);
    }
    const dt = new DataTransfer();
    dt.setData("text/plain", value);
    const ev = new ClipboardEvent("paste", { bubbles: true, cancelable: true, clipboardData: dt });
    el.dispatchEvent(ev);
    // An editor that handles the paste cancels the default action.
    return ev.defaultPrevented;
  } catch {
    return false;
  }
}

export interface InsertResult {
  method: string;
  length: number;
}

/** Computes the composer text for a command: replaces an earlier command, keeps a user draft below it. */
export function composeCommandValue(existing: string, command: string): string {
  const draft = existing.trim();
  if (!draft || startsWithKnownCommand(draft)) return command;
  return `${command}\n\n${draft}`;
}

export async function insertIntoComposer(doc: Document, text: string, mode: "replace" | "command"): Promise<InsertResult> {
  const el = findComposer(doc);
  if (!el) throw new DeepMindError("COMPOSER_NOT_FOUND");
  const value = mode === "command" ? composeCommandValue(getComposerValue(el), text) : text;

  if (isTextArea(el)) {
    if (tryExecInsert(doc, el, value)) {
      await sleep(30);
      if (composerMatches(el, value)) return { method: "execCommand", length: value.length };
    }
    setNativeValue(el, value);
    await sleep(30);
    if (composerMatches(el, value)) return { method: "value-setter", length: value.length };
    throw new DeepMindError("INSERT_FAILED", "the message box did not keep the inserted text");
  }

  if (await tryPasteInsert(doc, el, value)) {
    await sleep(80);
    if (composerMatches(el, value)) return { method: "paste", length: value.length };
  }
  if (tryExecInsert(doc, el, value)) {
    await sleep(50);
    if (composerMatches(el, value)) return { method: "execCommand", length: value.length };
  }
  // Last resort: one paragraph per line, then an input event so the editor syncs its state.
  el.replaceChildren(
    ...value.split("\n").map((line) => {
      const p = doc.createElement("p");
      if (line) p.textContent = line;
      else p.appendChild(doc.createElement("br"));
      return p;
    }),
  );
  el.dispatchEvent(new InputEvent("input", { bubbles: true, inputType: "insertText", data: value }));
  await sleep(50);
  if (composerMatches(el, value)) return { method: "contenteditable", length: value.length };
  throw new DeepMindError("INSERT_FAILED", "the message box did not keep the inserted text");
}

/** Heuristic send-button lookup inside the composer area. */
export function findSendButton(doc: Document): HTMLElement | null {
  const root = findComposerRoot(doc);
  if (!root) return null;
  const { sendButton, notSendButton } = siteForDocument(doc).selectors;
  const allowed = (el: Element) => isVisible(el) && !matchesAny(el, notSendButton);
  const labelled = queryFirst(root, sendButton, allowed);
  if (labelled) return labelled as HTMLElement;
  const candidates = [...root.querySelectorAll<HTMLElement>('button, [role="button"]')].filter((b) => {
    if (!allowed(b)) return false;
    if ((b.textContent ?? "").trim().length > 0) return false; // toggles like "DeepThink" / "Search" have labels
    if (b.querySelector('input[type="file"]')) return false; // upload button
    return !!b.querySelector("svg");
  });
  // The send button is the last icon-only button in the input area.
  return candidates.at(-1) ?? null;
}

/** True while the site shows a "stop generating" control, i.e. an answer is still being written. */
export function isGenerating(doc: Document): boolean {
  const root = findComposerRoot(doc);
  if (!root) return false;
  const stop = siteForDocument(doc).selectors.notSendButton.filter((s) => /stop/i.test(s));
  return !!queryFirst(root, stop, (el) => isVisible(el));
}

function isDisabled(el: HTMLElement): boolean {
  return (el as HTMLButtonElement).disabled === true || el.getAttribute("aria-disabled") === "true";
}

function pressEnter(el: HTMLElement): void {
  const init: KeyboardEventInit & { keyCode: number; which: number } = {
    key: "Enter",
    code: "Enter",
    keyCode: 13,
    which: 13,
    bubbles: true,
    cancelable: true,
  };
  el.dispatchEvent(new KeyboardEvent("keydown", init));
  el.dispatchEvent(new KeyboardEvent("keypress", init));
  el.dispatchEvent(new KeyboardEvent("keyup", init));
}

async function waitCleared(doc: Document, before: string, timeoutMs: number): Promise<boolean> {
  const started = Date.now();
  while (Date.now() - started < timeoutMs) {
    const el = findComposer(doc);
    const now = el ? normalize(getComposerValue(el)) : "";
    if (!now || (now !== before && now.length < before.length / 2)) return true;
    await sleep(120);
  }
  return false;
}

/**
 * Submits the composer. Retries until `readyTimeoutMs` because sites keep
 * sending disabled while an attachment is still being processed or an answer
 * is still being generated.
 */
export async function sendComposer(doc: Document, readyTimeoutMs: number): Promise<{ method: string }> {
  const el = findComposer(doc);
  if (!el) throw new DeepMindError("COMPOSER_NOT_FOUND");
  const before = normalize(getComposerValue(el));
  if (!before) throw new DeepMindError("SEND_NOT_CONFIRMED", "the message box is empty");
  const deadline = Date.now() + Math.max(2000, readyTimeoutMs);
  while (Date.now() < deadline) {
    const composer = findComposer(doc);
    if (!composer) throw new DeepMindError("COMPOSER_NOT_FOUND");
    const button = findSendButton(doc);
    if (!isGenerating(doc) && (!button || !isDisabled(button))) {
      composer.focus();
      pressEnter(composer);
      if (await waitCleared(doc, before, 1500)) return { method: "enter-key" };
      const btn = findSendButton(doc);
      if (btn && !isDisabled(btn) && !isGenerating(doc)) {
        btn.click();
        if (await waitCleared(doc, before, 2000)) return { method: "send-button" };
      }
    }
    await sleep(1200);
  }
  throw new DeepMindError("SEND_NOT_CONFIRMED");
}
