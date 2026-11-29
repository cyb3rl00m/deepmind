/**
 * Attaching "GitHub Mode.md" to the chat composer (DeepSeek or ChatGPT).
 *
 * Websites only accept files through their own upload handlers, so DeepMind
 * hands the file to the page the same way a user would:
 *   1. "file-input": assign the file to the page's <input type="file"> and
 *      fire input/change events (what selecting a file in the picker does);
 *   2. "paste": dispatch a paste event carrying the file on the composer;
 *   3. "drop": dispatch dragenter/dragover/drop carrying the file.
 *
 * The dispatch runs in the page's own JavaScript world (scripting MAIN world)
 * so the page receives genuine page-world File/DataTransfer objects. A
 * content-script (isolated world) variant is the fallback.
 *
 * Dispatching proves nothing: success is only reported after
 * `verifyAttachment` sees an attachment chip carrying the file name in the
 * composer area and the chip has finished processing.
 */
import type { AttachDispatchResult, AttachStrategy, AttachVerifyResult } from "../../shared/messages";
import { sleep } from "../../shared/utilities";
import type { SiteProfile } from "../sites/site-profile";
import { siteForDocument } from "../sites/registry";
import { findComposerRoot } from "./composer";
import { queryFirst } from "./dom-utils";

/**
 * Self-contained function injected with scripting.executeScript({ world: "MAIN" }).
 * It must not reference anything outside its own body (it is serialised).
 */
export function deepmindAttachInPage(
  content: string,
  fileName: string,
  strategy: string,
  fileInputSelectors: string[],
  composerSelectors: string[],
): { dispatched: boolean; detail: string } {
  try {
    const file = new File([content], fileName, { type: "text/markdown", lastModified: Date.now() });
    const dt = new DataTransfer();
    dt.items.add(file);
    if (strategy === "file-input") {
      const inputs: HTMLInputElement[] = [];
      for (const sel of fileInputSelectors) {
        document.querySelectorAll(sel).forEach((n) => {
          if (n instanceof HTMLInputElement && !inputs.includes(n)) inputs.push(n);
        });
      }
      if (inputs.length === 0) return { dispatched: false, detail: "no file input element on the page" };
      const score = (i: HTMLInputElement) => {
        const a = (i.accept || "").toLowerCase();
        if (!a) return 2;
        if (/\.md|markdown|text\/|\.txt|\*/.test(a)) return 3;
        return 0;
      };
      inputs.sort((a, b) => score(b) - score(a));
      const input = inputs[0]!;
      input.files = dt.files;
      input.dispatchEvent(new Event("input", { bubbles: true }));
      input.dispatchEvent(new Event("change", { bubbles: true }));
      const acceptNote = score(input) === 0 ? ` (its accept list "${input.accept}" does not mention Markdown)` : "";
      return { dispatched: true, detail: `file handed to the page's upload input${acceptNote}` };
    }
    let target: Element | null = null;
    for (const sel of composerSelectors) {
      target = document.querySelector(sel);
      if (target) break;
    }
    if (!target) return { dispatched: false, detail: "message box not found" };
    if (strategy === "paste") {
      const ev = new ClipboardEvent("paste", { bubbles: true, cancelable: true, clipboardData: dt });
      target.dispatchEvent(ev);
      return { dispatched: true, detail: "paste event with the file dispatched on the message box" };
    }
    if (strategy === "drop") {
      for (const type of ["dragenter", "dragover", "drop"]) {
        target.dispatchEvent(new DragEvent(type, { bubbles: true, cancelable: true, dataTransfer: dt }));
      }
      return { dispatched: true, detail: "drag-and-drop events with the file dispatched on the message box" };
    }
    return { dispatched: false, detail: `unknown strategy ${strategy}` };
  } catch (err) {
    return { dispatched: false, detail: `the page rejected the operation: ${err instanceof Error ? err.message : String(err)}` };
  }
}

/** Arguments for deepmindAttachInPage, shared by the MAIN-world and isolated-world paths. */
export function attachArgs(site: SiteProfile, content: string, fileName: string, strategy: AttachStrategy): [string, string, string, string[], string[]] {
  return [content, fileName, strategy, [...site.selectors.fileInput], [...site.selectors.composer]];
}

/** Content-script (isolated world) fallback. */
export function attachInIsolatedWorld(doc: Document, content: string, fileName: string, strategy: AttachStrategy): AttachDispatchResult {
  const r = deepmindAttachInPage(...attachArgs(siteForDocument(doc), content, fileName, strategy));
  return { dispatched: r.dispatched, detail: `${r.detail} [isolated world]` };
}

function fileNameVariants(fileName: string): string[] {
  const base = fileName.replace(/\.md$/i, "");
  return [fileName, fileName.replace(/ /g, "_"), fileName.replace(/ /g, "%20"), base].map((v) => v.toLowerCase());
}

export interface AttachmentIndicator {
  found: boolean;
  state: "uploading" | "ready" | "error" | "none";
  text: string;
}

/** Looks for an attachment chip carrying the file name inside the composer area. */
export function findAttachmentIndicator(doc: Document, fileName: string): AttachmentIndicator {
  const root = findComposerRoot(doc);
  if (!root) return { found: false, state: "none", text: "" };
  const variants = fileNameVariants(fileName);
  const walker = doc.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    const data = (n as Text).data.toLowerCase();
    if (!variants.some((v) => data.includes(v))) continue;
    const parent = (n as Text).parentElement;
    if (!parent || parent.closest("textarea, [contenteditable='true']")) continue;
    // The chip is a small ancestor around the name.
    let chip: Element = parent;
    for (let i = 0; i < 4 && chip.parentElement && chip.parentElement !== root; i++) {
      if ((chip.parentElement.textContent ?? "").length > 300) break;
      chip = chip.parentElement;
    }
    const text = (chip.textContent ?? "").replace(/\s+/g, " ").trim();
    const withoutName = variants.reduce((t, v) => t.split(v).join(" "), text.toLowerCase());
    const site = siteForDocument(doc);
    const spinner = !!queryFirst(chip, site.selectors.uploadingIndicator);
    const state = site.uploadFailedPattern.test(withoutName)
      ? "error"
      : spinner || site.uploadingPattern.test(withoutName)
        ? "uploading"
        : "ready";
    return { found: true, state, text: text.slice(0, 160) };
  }
  return { found: false, state: "none", text: "" };
}

/**
 * Waits until the attachment chip appears and finishes processing.
 * `timeoutMs` covers the appearance; processing may take up to 60 s more.
 */
export async function verifyAttachment(doc: Document, fileName: string, timeoutMs: number): Promise<AttachVerifyResult> {
  const siteName = siteForDocument(doc).name;
  const appearDeadline = Date.now() + timeoutMs;
  let indicator = findAttachmentIndicator(doc, fileName);
  while (!indicator.found && Date.now() < appearDeadline) {
    await sleep(250);
    indicator = findAttachmentIndicator(doc, fileName);
  }
  if (!indicator.found) {
    return { state: "timeout", detail: `no attachment named "${fileName}" appeared in the ${siteName} input area` };
  }
  const processDeadline = Date.now() + 60_000;
  let readySince = 0;
  while (Date.now() < processDeadline) {
    indicator = findAttachmentIndicator(doc, fileName);
    if (!indicator.found) return { state: "failed", detail: `the attachment disappeared from the input area (${siteName} rejected it)` };
    if (indicator.state === "error") return { state: "failed", detail: `${siteName} reported a problem: "${indicator.text}"` };
    if (indicator.state === "ready") {
      if (!readySince) readySince = Date.now();
      if (Date.now() - readySince >= 900) return { state: "attached", detail: `attachment shown: "${indicator.text}"` };
    } else readySince = 0;
    await sleep(250);
  }
  return { state: "timeout", detail: `the attachment is still processing after 60 s ("${indicator.text}")` };
}
