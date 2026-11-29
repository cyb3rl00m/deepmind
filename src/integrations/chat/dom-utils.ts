/** Generic DOM helpers used by the chat-site integration. */

/** True when the document has a layout engine (false in test DOMs such as jsdom). */
export function hasLayout(doc: Document = document): boolean {
  const el = doc.documentElement;
  return !!el && (el.getBoundingClientRect().width > 0 || el.clientWidth > 0);
}

export function isVisible(el: Element): boolean {
  const doc = el.ownerDocument;
  if (!hasLayout(doc)) return el.isConnected; // no layout information available (tests)
  const view = doc.defaultView;
  if (view) {
    const style = view.getComputedStyle(el);
    if (style.display === "none" || style.visibility === "hidden") return false;
  }
  return el.getClientRects().length > 0;
}

/** First element matching any selector (in priority order) that passes the filter. */
export function queryFirst(root: ParentNode, selectors: readonly string[], filter: (el: Element) => boolean = () => true): Element | null {
  for (const sel of selectors) {
    let list: NodeListOf<Element>;
    try {
      list = root.querySelectorAll(sel);
    } catch {
      continue; // selector not supported by this engine
    }
    for (const el of list) if (filter(el)) return el;
  }
  return null;
}

/** All elements for the first selector that yields at least one (filtered) match. */
export function queryAllFirstMatching(root: ParentNode, selectors: readonly string[], filter: (el: Element) => boolean = () => true): Element[] {
  for (const sel of selectors) {
    let list: Element[];
    try {
      list = [...root.querySelectorAll(sel)].filter(filter);
    } catch {
      continue;
    }
    if (list.length) return list;
  }
  return [];
}

export function matchesAny(el: Element, selectors: readonly string[]): boolean {
  return selectors.some((s) => {
    try {
      return el.matches(s);
    } catch {
      return false;
    }
  });
}

export function closestAny(el: Element, selectors: readonly string[]): Element | null {
  for (const s of selectors) {
    try {
      const c = el.closest(s);
      if (c) return c;
    } catch {
      /* unsupported selector */
    }
  }
  return null;
}

const BLOCK_TAGS = new Set([
  "P", "DIV", "LI", "UL", "OL", "H1", "H2", "H3", "H4", "H5", "H6", "TABLE", "THEAD", "TBODY", "TR", "BLOCKQUOTE",
  "SECTION", "ARTICLE", "HEADER", "FOOTER", "HR", "DL", "DT", "DD", "FIGURE", "FIGCAPTION", "DETAILS", "SUMMARY",
]);
const SKIP_TAGS = new Set(["SCRIPT", "STYLE", "NOSCRIPT", "TEMPLATE", "BUTTON", "SVG", "svg", "TEXTAREA", "INPUT", "SELECT"]);

export function isBlock(el: Element): boolean {
  return BLOCK_TAGS.has(el.tagName);
}

export function shouldSkip(el: Element): boolean {
  return SKIP_TAGS.has(el.tagName);
}

/** innerText-like rendering that works with and without a layout engine. */
export function renderedText(el: Element): string {
  const parts: string[] = [];
  const walk = (node: Node) => {
    if (node.nodeType === Node.TEXT_NODE) {
      parts.push((node as Text).data);
      return;
    }
    if (node.nodeType !== Node.ELEMENT_NODE) return;
    const e = node as Element;
    if (shouldSkip(e)) return;
    if (e.tagName === "BR") {
      parts.push("\n");
      return;
    }
    const block = isBlock(e);
    if (block) parts.push("\n");
    for (const child of e.childNodes) walk(child);
    if (block) parts.push("\n");
    if (e.tagName === "TD" || e.tagName === "TH") parts.push("\t");
  };
  walk(el);
  return parts
    .join("")
    .replace(/[ \t ]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

export function waitFor<T>(probe: () => T | null | undefined | false, timeoutMs: number, intervalMs = 150): Promise<T | null> {
  return new Promise((resolve) => {
    const started = Date.now();
    const tick = () => {
      let value: T | null | undefined | false;
      try {
        value = probe();
      } catch {
        value = null;
      }
      if (value) return resolve(value);
      if (Date.now() - started >= timeoutMs) return resolve(null);
      setTimeout(tick, intervalMs);
    };
    tick();
  });
}
