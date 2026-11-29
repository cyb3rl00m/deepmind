/**
 * Locates the element that actually scrolls the conversation and exposes it
 * to the extraction engine as a ConversationPort.
 *
 * The window is not assumed to be the scroller: DeepSeek and ChatGPT (like most chat
 * apps) scrolls a nested container. Starting from the rendered messages, the
 * nearest ancestor with a scrollable overflow and scrollable content is used;
 * the document scroller is the last resort.
 */
import type { ConversationPort, ScrollMetrics } from "../../extraction/extraction-engine";
import type { VisibleMessage } from "../../shared/types";
import { conversationIdFromUrl } from "../sites/registry";
import { findComposer } from "./composer";
import { findAssistantMessageElements, readVisibleMessages } from "./message-reader";

function isScrollable(el: Element): boolean {
  const view = el.ownerDocument.defaultView;
  if (!view) return false;
  const style = view.getComputedStyle(el);
  const overflowY = style.overflowY;
  return (overflowY === "auto" || overflowY === "scroll" || overflowY === "overlay") && el.scrollHeight > el.clientHeight + 4;
}

export function findConversationScroller(doc: Document): HTMLElement | null {
  const messages = findAssistantMessageElements(doc);
  const start = messages.at(-1) ?? findComposer(doc);
  const candidates: HTMLElement[] = [];
  for (let el = start?.parentElement ?? null; el && el !== doc.body; el = el.parentElement) {
    if (isScrollable(el)) candidates.push(el);
  }
  if (candidates.length) {
    // Prefer the scroller containing the most messages; among equals, the innermost.
    let best = candidates[0]!;
    let bestCount = -1;
    for (const c of candidates) {
      const count = messages.filter((m) => c.contains(m)).length;
      if (count > bestCount) {
        best = c;
        bestCount = count;
      }
    }
    return best;
  }
  const docScroller = doc.scrollingElement as HTMLElement | null;
  if (docScroller && docScroller.scrollHeight > docScroller.clientHeight + 4) return docScroller;
  if (!messages.length) {
    // No messages rendered yet: pick the largest scrollable element on the page.
    let best: HTMLElement | null = null;
    let area = 0;
    for (const el of doc.querySelectorAll<HTMLElement>("div, main, section")) {
      if (!isScrollable(el)) continue;
      const a = el.clientWidth * el.clientHeight;
      if (a > area) {
        best = el;
        area = a;
      }
    }
    return best;
  }
  return null;
}

/** ConversationPort backed by the live chat page DOM. */
export class DomConversationPort implements ConversationPort {
  private scroller: HTMLElement | null;
  private readonly conversationId: string | null;

  constructor(private readonly doc: Document) {
    this.scroller = findConversationScroller(doc);
    this.conversationId = conversationIdFromUrl(doc.location?.href ?? "");
  }

  get hasScroller(): boolean {
    return !!this.scroller;
  }

  private el(): HTMLElement | null {
    if (this.scroller && !this.scroller.isConnected) this.scroller = findConversationScroller(this.doc);
    return this.scroller;
  }

  metrics(): ScrollMetrics {
    const s = this.el();
    if (!s) return { scrollTop: 0, scrollHeight: 0, clientHeight: 0 };
    return { scrollTop: s.scrollTop, scrollHeight: s.scrollHeight, clientHeight: s.clientHeight };
  }

  scrollTo(top: number): void {
    const s = this.el();
    if (!s) return;
    if (typeof s.scrollTo === "function") s.scrollTo({ top, behavior: "instant" as ScrollBehavior });
    else s.scrollTop = top;
  }

  snapshot(): VisibleMessage[] {
    return readVisibleMessages(this.doc);
  }

  isHidden(): boolean {
    return this.doc.hidden === true;
  }

  conversationChanged(): boolean {
    return conversationIdFromUrl(this.doc.location?.href ?? "") !== this.conversationId;
  }

  observe(onChange: () => void): () => void {
    const target = this.el() ?? this.doc.body;
    if (!target || typeof MutationObserver === "undefined") return () => {};
    let timer: ReturnType<typeof setTimeout> | null = null;
    const observer = new MutationObserver(() => {
      if (timer) return;
      timer = setTimeout(() => {
        timer = null;
        onChange();
      }, 150);
    });
    observer.observe(target, { childList: true, subtree: true, characterData: true });
    return () => {
      observer.disconnect();
      if (timer) clearTimeout(timer);
    };
  }
}
