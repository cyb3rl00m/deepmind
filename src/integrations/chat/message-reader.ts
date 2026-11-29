/**
 * Reads rendered chat messages (DeepSeek, ChatGPT) from the DOM.
 *
 * Code blocks (<pre>) are captured verbatim — they hold the exact source
 * text of protocol blocks — while the remaining prose is captured as rendered
 * text. Reasoning ("thinking") output is excluded.
 *
 * Answers are located with the site profile's selectors. If none match (the
 * site changed its layout), a selector-free fallback reads every code block
 * that contains a DeepMind protocol marker and is not part of a user message
 * or the composer — protocol blocks are self-contained, so extraction keeps
 * working even when the message containers cannot be identified.
 */
import type { Segment, VisibleMessage } from "../../shared/types";
import { siteForDocument } from "../sites/registry";
import { ACK_TOKEN } from "../../shared/constants";
import { closestAny, isBlock, matchesAny, queryAllFirstMatching, renderedText, shouldSkip } from "./dom-utils";

function ownerDoc(node: Document | Element): Document {
  return node.nodeType === Node.DOCUMENT_NODE ? (node as Document) : (node as Element).ownerDocument;
}

const selectorsFor = (node: Document | Element) => siteForDocument(ownerDoc(node)).selectors;

const PROTOCOL_MARK = "<<DEEPMIND:";
const EXAMPLE_FENCE = /^\s*`{3,}\s*deepmind\s*$/im;

/** Composer, navigation and dialogs never contain conversation answers. */
const NOT_CONVERSATION = "form, textarea, [contenteditable='true'], nav, aside, [role='dialog']";

export interface AnswerLookup {
  elements: HTMLElement[];
  /**
   * "selectors": the site profile matched; "message-ids": fallback 1 (containers with a
   * *message-id attribute around protocol text); "protocol-blocks": fallback 2 (code blocks
   * with protocol markers); "none": nothing found.
   */
  method: "selectors" | "message-ids" | "protocol-blocks" | "none";
}

export function findAssistantMessageElements(doc: Document | Element): HTMLElement[] {
  return lookupAnswers(doc).elements;
}

export function lookupAnswers(doc: Document | Element): AnswerLookup {
  const bySelectors = findBySelectors(doc);
  if (bySelectors.length) return { elements: bySelectors, method: "selectors" };
  const byIds = findMessagesByIdAttributes(doc);
  if (byIds.length) return { elements: byIds, method: "message-ids" };
  const blocks = findProtocolBlocks(doc);
  return { elements: blocks, method: blocks.length ? "protocol-blocks" : "none" };
}

/** True if an ancestor declares itself a user turn (any role/turn/author attribute with the value "user"). */
function isUserTurn(el: Element): boolean {
  for (let node: Element | null = el, depth = 0; node && depth < 30; node = node.parentElement, depth++) {
    for (const name of node.getAttributeNames()) {
      if (/role|turn|author/i.test(name) && node.getAttribute(name)?.toLowerCase() === "user") return true;
    }
  }
  return false;
}

/** Nearest ancestor carrying a message identifier attribute (data-message-id, data-dil-message-id, …). */
function messageContainer(el: Element): Element | null {
  for (let node: Element | null = el; node && node !== el.ownerDocument.body; node = node.parentElement) {
    if (node.getAttributeNames().some((n) => /message-?id$/i.test(n) && !/source/i.test(n))) return node;
  }
  return null;
}

/**
 * Selector-free fallback 1: every element with a message-id attribute that
 * contains protocol text and is not a user turn. Works across renderer
 * changes as long as messages carry some *message-id attribute.
 */
export function findMessagesByIdAttributes(doc: Document | Element): HTMLElement[] {
  const SELECTORS = selectorsFor(doc);
  const d = ownerDoc(doc);
  const root = doc.nodeType === Node.DOCUMENT_NODE ? (doc as Document).body : (doc as Element);
  if (!root) return [];
  const found = new Set<Element>();
  const walker = d.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    const text = n.nodeValue ?? "";
    if (!text.includes("DEEPMIND:")) continue;
    const el = n.parentElement;
    if (!el || el.closest(NOT_CONVERSATION) || closestAny(el, SELECTORS.userMessage) || closestAny(el, SELECTORS.thinking) || isUserTurn(el)) continue;
    const container = messageContainer(el);
    if (container) found.add(container);
  }
  // Outermost containers only, in document order.
  return [...found].filter((c) => ![...found].some((o) => o !== c && o.contains(c))) as HTMLElement[];
}

/**
 * Selector-free fallback 2: code blocks containing a protocol marker, plus
 * inline code holding the GitHub Mode acknowledgement, in document order.
 */
export function findProtocolBlocks(doc: Document | Element): HTMLElement[] {
  const SELECTORS = selectorsFor(doc);
  const excluded = (el: Element) =>
    !!el.closest(NOT_CONVERSATION) || !!closestAny(el, SELECTORS.userMessage) || !!closestAny(el, SELECTORS.thinking);
  const blocks: HTMLElement[] = [];
  let candidates: Element[];
  try {
    candidates = [...doc.querySelectorAll(SELECTORS.codeBlockElement.join(","))];
  } catch {
    candidates = [...doc.querySelectorAll("pre")];
  }
  for (const el of candidates) {
    const text = el.textContent ?? "";
    if (!text.includes(PROTOCOL_MARK) || excluded(el)) continue;
    // A literal ```` deepmind fence line means this is an example shown inside another fence
    // (e.g. GitHub Mode.md pasted into a user message), not a rendered protocol block.
    if (EXAMPLE_FENCE.test(text)) continue;
    // Nested code-block elements (e.g. .cm-editor inside <pre>) count once.
    if (blocks.some((b) => b.contains(el))) continue;
    blocks.push(el as HTMLElement);
  }
  for (const code of doc.querySelectorAll("code")) {
    if (code.closest(SELECTORS.codeBlockElement.join(",")) || !(code.textContent ?? "").includes(ACK_TOKEN) || excluded(code)) continue;
    // The acknowledgement is the marker on its own line; mentions inside sentences or tables are not.
    const parent = code.parentElement;
    if (!parent || (parent.textContent ?? "").trim() !== (code.textContent ?? "").trim()) continue;
    blocks.push(parent as HTMLElement);
  }
  const root = doc.nodeType === Node.DOCUMENT_NODE ? (doc as Document).documentElement : (doc as Element);
  return blocks.sort((a, b) => (a === b ? 0 : a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1)).filter((el) => root.contains(el));
}

function findBySelectors(doc: Document | Element): HTMLElement[] {
  const SELECTORS = selectorsFor(doc);
  const all = queryAllFirstMatching(doc, SELECTORS.assistantMessage, (el) => {
    if (closestAny(el, SELECTORS.thinking) && !matchesAny(el, SELECTORS.thinking)) {
      // Inside a reasoning block: not part of the answer.
      return false;
    }
    if (el.closest("textarea, [contenteditable='true']")) return false;
    return true;
  });
  // Keep only outermost matches (nested markdown containers would duplicate content).
  const set = new Set(all);
  return all.filter((el) => {
    let p = el.parentElement;
    while (p) {
      if (set.has(p)) return false;
      p = p.parentElement;
    }
    return true;
  }) as HTMLElement[];
}

export function messageDomKey(el: Element): string | undefined {
  const attributes = siteForDocument(el.ownerDocument).messageKeyAttributes;
  let node: Element | null = el;
  for (let depth = 0; node && depth < 8; depth++, node = node.parentElement) {
    for (const attr of attributes) {
      const v = node.getAttribute(attr);
      if (v) return `${attr}=${v}`;
    }
  }
  return undefined;
}

function codeLanguage(pre: Element): string | undefined {
  const SELECTORS = selectorsFor(pre);
  const codeEl = pre.querySelector("code");
  const cls = `${codeEl?.className ?? ""} ${pre.className}`;
  const m = /(?:language|lang)-([\w+#.-]+)/i.exec(cls);
  if (m && m[1]) return m[1].toLowerCase();
  const container = closestAny(pre, SELECTORS.codeBlock);
  if (container) {
    const banner = container.querySelector(SELECTORS.codeBlockBanner.join(","));
    if (banner) {
      // The language label is the first non-empty text node of the banner (buttons follow it).
      const walker = pre.ownerDocument.createTreeWalker(banner, NodeFilter.SHOW_TEXT);
      for (let n = walker.nextNode(); n; n = walker.nextNode()) {
        const label = (n as Text).data.trim();
        if (!label) continue;
        if (/^[\w+#.-]{1,24}$/.test(label) && !/^(copy|download|run|复制|下载|运行)$/i.test(label)) return label.toLowerCase();
        break;
      }
    }
  }
  return undefined;
}

/**
 * Exact text of a code block, without headers, buttons and line-number gutters.
 *
 * ChatGPT puts the header bar (language + "Copy code") inside the <pre>, so
 * when the <pre> holds exactly one <code> element only that element is read.
 * CodeMirror-style viewers render one element per line; those lines are
 * joined with newlines because their textContent has none.
 */
export function codeText(block: Element): string {
  const SELECTORS = selectorsFor(block);
  // Some renderers keep the raw source in an attribute: exact text, use it.
  for (const holder of [block, block.querySelector("[data-code-block-source]")]) {
    const raw = holder?.getAttribute("data-code-block-source");
    if (raw && raw.includes("\n")) return raw;
  }
  // Wrapper elements (e.g. ChatGPT's div[data-code-block]): read the source area / <pre> inside.
  let pre: Element = block;
  if (block.tagName !== "PRE") {
    const area = block.querySelector("[data-code-block-source]") ?? block;
    pre = area.tagName === "PRE" ? area : (area.querySelector("pre") ?? area);
  }
  const codes = pre.querySelectorAll("code");
  const source: Element = codes.length === 1 ? codes[0]! : pre;
  const lines = source.querySelectorAll(".cm-line");
  if (lines.length) return [...lines].map((l) => l.textContent ?? "").join("\n");
  const strip = [...SELECTORS.lineNumbers, ...(source === pre || source === block ? SELECTORS.codeBlockBanner : []), "button"];
  let needsClone = false;
  for (const sel of strip) {
    try {
      if (source.querySelector(sel)) needsClone = true;
    } catch {
      /* unsupported selector */
    }
  }
  let cleaned: Element = source;
  if (needsClone) {
    cleaned = source.cloneNode(true) as Element;
    for (const sel of strip) {
      try {
        cleaned.querySelectorAll(sel).forEach((g) => g.remove());
      } catch {
        /* unsupported selector */
      }
    }
  }
  const text = cleaned.textContent ?? "";
  // Viewers that draw one element per line (no newline characters inside the lines): rebuild the lines.
  const lineEls = [...cleaned.querySelectorAll("div, p, li")].filter((el) => !el.querySelector("div, p, li"));
  if (lineEls.length > 1 && lineEls.every((l) => !(l.textContent ?? "").includes("\n"))) {
    return lineEls.map((l) => l.textContent ?? "").join("\n");
  }
  if (text.includes("\n")) return text;
  // In the browser, innerText follows the layout and has the line breaks.
  const rendered = (source as HTMLElement).innerText;
  if (!needsClone && typeof rendered === "string" && rendered.includes("\n")) return rendered;
  return text;
}

function isCodeBlockElement(el: Element, selectors: readonly string[]): boolean {
  return el.tagName === "PRE" || matchesAny(el, selectors);
}

/**
 * Last non-empty text of each code block. Renderers that mount code-block
 * content only near the viewport leave earlier blocks empty while the
 * conversation is scrolled; the cached text keeps them complete.
 */
const codeCache = new WeakMap<Element, string>();

function codeSegment(el: Element): Segment {
  let raw = codeText(el);
  if (raw.trim()) codeCache.set(el, raw);
  else raw = codeCache.get(el) ?? raw;
  let text = raw.replace(/\r\n?/g, "\n");
  if (text.endsWith("\n")) text = text.slice(0, -1);
  return { kind: "code", text, lang: codeLanguage(el) };
}

export function extractSegments(root: Element): Segment[] {
  const SELECTORS = selectorsFor(root);
  if (isCodeBlockElement(root, SELECTORS.codeBlockElement)) return [codeSegment(root)];
  const codeSelector = ["pre", ...SELECTORS.codeBlockElement].join(",");
  const segments: Segment[] = [];
  let buffer: string[] = [];
  const flush = () => {
    const t = buffer.join("").replace(/[ \t ]+\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim();
    if (t) segments.push({ kind: "text", text: t });
    buffer = [];
  };
  const walk = (node: Node) => {
    if (node.nodeType === Node.TEXT_NODE) {
      buffer.push((node as Text).data);
      return;
    }
    if (node.nodeType !== Node.ELEMENT_NODE) return;
    const el = node as Element;
    if (shouldSkip(el) || matchesAny(el, SELECTORS.codeBlockBanner)) return;
    if (isCodeBlockElement(el, SELECTORS.codeBlockElement)) {
      flush();
      segments.push(codeSegment(el));
      return;
    }
    if (el.tagName === "BR") {
      buffer.push("\n");
      return;
    }
    if (!el.querySelector(codeSelector)) {
      // No code inside: render the whole subtree as text.
      const block = isBlock(el);
      if (block) buffer.push("\n");
      buffer.push(renderedText(el));
      if (block) buffer.push("\n");
      return;
    }
    const block = isBlock(el);
    if (block) buffer.push("\n");
    for (const child of el.childNodes) walk(child);
    if (block) buffer.push("\n");
  };
  for (const child of root.childNodes) walk(child);
  flush();
  return segments;
}

export function readMessage(el: Element): VisibleMessage {
  return { domKey: messageDomKey(el), role: "assistant", segments: extractSegments(el) };
}

export function readVisibleMessages(doc: Document | Element): VisibleMessage[] {
  const messages = findAssistantMessageElements(doc).map(readMessage);
  // Fallback blocks of one message share its DOM key: make the keys unique (stable: DOM order).
  const seen = new Map<string, number>();
  const counts = new Map<string, number>();
  for (const m of messages) if (m.domKey) counts.set(m.domKey, (counts.get(m.domKey) ?? 0) + 1);
  for (const m of messages) {
    if (!m.domKey || (counts.get(m.domKey) ?? 0) < 2) continue;
    const n = seen.get(m.domKey) ?? 0;
    seen.set(m.domKey, n + 1);
    m.domKey = `${m.domKey}#${n}`;
  }
  return messages;
}
