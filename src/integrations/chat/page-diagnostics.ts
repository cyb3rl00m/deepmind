/**
 * Page structure report for fixing selectors when a site changes its layout.
 *
 * Contains only structure: selector match counts, element counts, tag names,
 * data-attribute names (values only for a few role-like attributes) and
 * readable class names along the path to the first protocol block. It never
 * contains conversation text, URLs with ids, or attribute values that could
 * identify a conversation.
 */
import type { PageDiagnostics } from "../../shared/types";
import { siteForDocument } from "../sites/registry";
import { findComposer } from "./composer";
import { findProtocolBlocks, lookupAnswers } from "./message-reader";

/** Attributes whose values describe structure (roles), not content. */
const VALUE_ATTRIBUTES = new Set(["data-turn", "data-message-author-role", "data-conversation-role", "data-role", "role", "data-type"]);

/** Tag/class outline of an element (no text), depth-limited. */
function outline(el: Element, depth: number, max = 40, out: string[] = [], indent = ""): string[] {
  if (out.length >= max) return out;
  const own = [...el.childNodes].filter((n) => n.nodeType === Node.TEXT_NODE && (n.nodeValue ?? "").trim()).length;
  out.push(`${indent}${describe(el)}${el.children.length ? ` (${el.children.length} children)` : ""}${own ? ` [${own} text nodes]` : ""}`);
  if (depth > 0) for (const c of [...el.children].slice(0, 6)) outline(c, depth - 1, max, out, indent + "  ");
  return out;
}

/** Structure of one code block: attributes (value lengths only), outline, line statistics. */
function codeBlockProbe(el: Element | null) {
  if (!el) return null;
  const text = el.textContent ?? "";
  const inner = (el as HTMLElement).innerText ?? "";
  return {
    attributes: el.getAttributeNames().map((n) => {
      const v = el.getAttribute(n) ?? "";
      return VALUE_ATTRIBUTES.has(n) ? `${n}=${v}` : `${n} (value: ${v.length} chars, ${v.split("\n").length} lines)`;
    }),
    textLength: text.length,
    textNewlines: (text.match(/\n/g) ?? []).length,
    innerTextNewlines: (inner.match(/\n/g) ?? []).length,
    containsProtocolMarker: text.includes("<<DEEPMIND:"),
    outline: outline(el, 7),
  };
}

function count(doc: Document, selector: string): number {
  try {
    return doc.querySelectorAll(selector).length;
  } catch {
    return -1; // selector not supported by this engine
  }
}

function describe(el: Element): string {
  let s = el.tagName.toLowerCase();
  if (el.id && /^[a-z][\w-]{0,40}$/i.test(el.id)) s += `#${el.id}`;
  const classes = [...el.classList].filter((c) => /^[a-z][a-z-]{2,30}$/.test(c)).slice(0, 3);
  if (classes.length) s += `.${classes.join(".")}`;
  for (const a of el.getAttributeNames()) {
    if (!a.startsWith("data-") && a !== "role") continue;
    if (VALUE_ATTRIBUTES.has(a)) s += `[${a}=${el.getAttribute(a)}]`;
    else if (a === "data-testid") s += `[data-testid=${(el.getAttribute(a) ?? "").replace(/\d+/g, "N")}]`;
    else s += `[${a}]`;
  }
  return s;
}

/** Route shape only: every segment that is not a known route word becomes <id>. */
const ROUTE_WORDS = new Set(["", "a", "chat", "s", "c", "g", "share", "project", "projects", "gpts"]);
function pathPattern(pathname: string): string {
  return pathname
    .split("/")
    .map((seg) => (ROUTE_WORDS.has(seg) ? seg : "<id>"))
    .join("/");
}

function countMarkerTextNodes(doc: Document): number {
  let n = 0;
  const walker = doc.createTreeWalker(doc.body, NodeFilter.SHOW_TEXT);
  for (let t = walker.nextNode(); t; t = walker.nextNode()) if ((t.nodeValue ?? "").includes("DEEPMIND:")) n++;
  return n;
}

export function collectPageDiagnostics(doc: Document): PageDiagnostics {
  const site = siteForDocument(doc);
  const groups: Record<string, readonly string[]> = {
    composer: site.selectors.composer,
    composerRoot: site.selectors.composerRoot,
    assistantMessage: site.selectors.assistantMessage,
    userMessage: site.selectors.userMessage,
    codeBlockElement: site.selectors.codeBlockElement,
    thinking: site.selectors.thinking,
    sendButton: site.selectors.sendButton,
    notSendButton: site.selectors.notSendButton,
    fileInput: site.selectors.fileInput,
  };
  const selectorCounts: Record<string, Record<string, number>> = {};
  for (const [group, selectors] of Object.entries(groups)) {
    selectorCounts[group] = Object.fromEntries(selectors.map((s) => [s, count(doc, s)]));
  }

  const lookup = lookupAnswers(doc);
  const protocolBlocks = findProtocolBlocks(doc);
  const pres = [...doc.querySelectorAll("pre")];
  const first = protocolBlocks.find((b) => b.tagName !== "P") ?? pres.find((p) => (p.textContent ?? "").includes("<<DEEPMIND:")) ?? pres[0] ?? null;
  const ancestry: string[] = [];
  for (let el: Element | null = first; el && el !== doc.body && ancestry.length < 26; el = el.parentElement) ancestry.push(describe(el));

  const codeBlocks = [...doc.querySelectorAll("[data-code-block]")];
  const markerBlock = codeBlocks.find((b) => (b.textContent ?? "").includes("<<DEEPMIND:"));
  const withoutPre = codeBlocks.find((b) => !b.querySelector("pre"));

  const dataAttributes = new Map<string, number>();
  for (const el of doc.querySelectorAll("main *, [role='main'] *")) {
    for (const a of el.getAttributeNames()) if (a.startsWith("data-")) dataAttributes.set(a, (dataAttributes.get(a) ?? 0) + 1);
  }

  return {
    site: site.id,
    path: pathPattern(doc.location?.pathname ?? ""),
    readyState: doc.readyState,
    composerFound: !!findComposer(doc),
    answerLookup: lookup.method,
    answersFound: lookup.elements.length,
    preElements: pres.length,
    codeElements: doc.querySelectorAll("code").length,
    protocolCodeBlocks: pres.filter((p) => (p.textContent ?? "").includes("<<DEEPMIND:")).length,
    selectorCounts,
    firstCodeBlockAncestry: ancestry,
    markerTextNodes: countMarkerTextNodes(doc),
    codeBlockWithMarker: codeBlockProbe(markerBlock ?? null),
    codeBlockWithoutPre: codeBlockProbe(withoutPre ?? null),
    dataAttributes: [...dataAttributes.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 25)
      .map(([name, n]) => `${name} ×${n}`),
  };
}
