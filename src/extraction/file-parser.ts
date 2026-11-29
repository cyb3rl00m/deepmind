/**
 * Parser for DEEPMIND-PROTOCOL/1 output.
 *
 * Input: assistant messages captured from the conversation, each an ordered
 * list of segments (`code` = verbatim <pre> text, `text` = rendered prose).
 * Output: file blocks, repository trees, status reports and parse issues.
 *
 * Each message is parsed independently with a line-based state machine.
 * A protocol block never spans messages: deliberately split files use
 * `CHUNK: n/total` headers (joined later by the repository builder), and a
 * block that is cut off at the end of a message is reported as incomplete.
 *
 * Content rules (see docs/PROTOCOL.md):
 *  - Content = the lines strictly between CONTENT:START and CONTENT:END,
 *    joined with "\n", plus a final "\n" when there is at least one line.
 *    An empty region yields an empty file.
 *  - If CONTENT:START was inside a code block, the content must stay inside
 *    that same code block. If the code block ends first, the file is
 *    incomplete (the output was cut off or the Markdown fence broke).
 *  - If the markers are in prose and the content is a single code block
 *    between them, the code block text is used verbatim.
 *  - Content read from rendered prose is accepted but flagged, because the
 *    website's Markdown rendering may have altered it.
 */
import { ACTIVATION_SIGNATURE, MARKERS } from "../shared/constants";
import type {
  CollectedMessage,
  ParseIssue,
  ParseResult,
  ParsedFileBlock,
  ParsedStatus,
  ParsedTree,
} from "../shared/types";
import { guessTypeFromPath } from "../shared/utilities";
import { parseLegacyFiles } from "./legacy-parser";

interface Line {
  text: string;
  kind: "text" | "code";
  seg: number;
}

type MarkerName =
  | "TREE:START" | "TREE:END" | "FILE:START" | "FILE:END" | "CONTENT:START" | "CONTENT:END"
  | "STATUS:START" | "STATUS:END" | "MODE:ACTIVE";

// Two or three brackets: when a marker ends up in rendered Markdown prose, "<DEEPMIND:X:Y>" is an
// autolink, so the page shows "<<DEEPMIND:X:Y>>" — still unambiguous.
const MARKER_RE = /^<{2,3}DEEPMIND:([A-Z]+(?::[A-Z]+)?)>{2,3}$/;
const MARKER_PREFIX_RE = /^<{2,3}DEEPMIND:/;
/** True if the text contains a protocol marker (including the autolink-mangled form). */
export const hasProtocolMarker = (text: string) => text.includes("<<DEEPMIND:");
const KNOWN_MARKERS = new Set<string>(Object.values(MARKERS).map((m) => m.slice(12, -3)));
const HEADER_RE = /^([A-Z_]+)\s*:\s*(.*)$/i;

export function detectMarker(line: string): MarkerName | "UNKNOWN" | null {
  const t = line.trim();
  if (!MARKER_PREFIX_RE.test(t)) return null;
  const m = MARKER_RE.exec(t);
  if (!m || !m[1]) return "UNKNOWN";
  return KNOWN_MARKERS.has(m[1]) ? (m[1] as MarkerName) : "UNKNOWN";
}

export function messageToLines(message: CollectedMessage): Line[] {
  const lines: Line[] = [];
  message.segments.forEach((seg, segIndex) => {
    let text = seg.text.replace(/\r\n?/g, "\n");
    if (seg.kind === "code" && text.endsWith("\n")) text = text.slice(0, -1);
    for (const l of text.split("\n")) lines.push({ text: l, kind: seg.kind, seg: segIndex });
  });
  return lines;
}

function stripWrapping(value: string): string {
  return value.trim().replace(/^[`"'*]+|[`"'*]+$/g, "").trim();
}

interface FileState {
  headers: Record<string, string>;
  headerProblems: string[];
  startKind: "text" | "code" | null;
  startSeg: number;
  lines: Line[];
}

export interface ParseOptions {
  legacy: boolean;
}

export function parseConversation(messages: CollectedMessage[], options: ParseOptions = { legacy: true }): ParseResult {
  const files: ParsedFileBlock[] = [];
  const trees: ParsedTree[] = [];
  const statuses: ParsedStatus[] = [];
  const issues: ParseIssue[] = [];
  let order = 0;
  let parsedCount = 0;

  messages.forEach((message, messageIndex) => {
    if (message.role !== "assistant") return;
    const fullText = message.segments.map((s) => s.text).join("\n");
    // Never parse DeepMind's own activation message (it contains protocol examples).
    if (fullText.includes(ACTIVATION_SIGNATURE)) return;
    parsedCount++;
    if (!hasProtocolMarker(fullText)) return;

    type State =
      | { mode: "idle" }
      | { mode: "tree"; lines: string[] }
      | { mode: "status"; lines: string[] }
      | { mode: "header"; file: FileState }
      | { mode: "content"; file: FileState }
      | { mode: "tail"; block: ParsedFileBlock };

    let state: State = { mode: "idle" };
    const issue = (severity: ParseIssue["severity"], msg: string) =>
      issues.push({ messageIndex, severity, message: msg });

    const finishFile = (file: FileState, complete: boolean, problem?: string): ParsedFileBlock => {
      const problems = [...file.headerProblems];
      const notes: string[] = [];
      if (problem) problems.push(problem);
      const rawPath = stripWrapping(file.headers.PATH ?? "");
      if (!rawPath) problems.push("The file block has no PATH header.");
      let type = (file.headers.TYPE ?? "").trim();
      if (!type) {
        type = guessTypeFromPath(rawPath);
        notes.push(`TYPE header missing; guessed "${type}" from the file extension.`);
      }
      const encRaw = (file.headers.ENCODING ?? "").trim().toLowerCase();
      const encoding: "utf-8" | "base64" = encRaw === "base64" ? "base64" : "utf-8";
      if (encRaw && encRaw !== "base64" && encRaw !== "utf-8" && encRaw !== "utf8") {
        notes.push(`Unknown ENCODING "${encRaw}" treated as UTF-8 text.`);
      }
      let chunk: ParsedFileBlock["chunk"];
      if (file.headers.CHUNK) {
        const m = /^(\d+)\s*\/\s*(\d+)$/.exec(file.headers.CHUNK.trim());
        if (m && Number(m[1]) >= 1 && Number(m[1]) <= Number(m[2])) chunk = { index: Number(m[1]), total: Number(m[2]) };
        else problems.push(`Invalid CHUNK header "${file.headers.CHUNK}".`);
      }

      // Decide which lines form the content.
      let contentLines = file.lines;
      let fromRenderedText = false;
      if (file.startKind === "text") {
        const nonBlankText = file.lines.filter((l) => l.kind === "text" && l.text.trim() !== "");
        const codeSegs = new Set(file.lines.filter((l) => l.kind === "code").map((l) => l.seg));
        if (nonBlankText.length === 0 && codeSegs.size === 1) {
          contentLines = file.lines.filter((l) => l.kind === "code");
        } else if (file.lines.length > 0) {
          fromRenderedText = true;
          // Trim blank prose lines at the edges introduced by rendering.
          let a = 0;
          let b = file.lines.length;
          while (a < b && file.lines[a]!.kind === "text" && !file.lines[a]!.text.trim()) a++;
          while (b > a && file.lines[b - 1]!.kind === "text" && !file.lines[b - 1]!.text.trim()) b--;
          contentLines = file.lines.slice(a, b);
          notes.push("Content was read from rendered text instead of a code block; Markdown formatting may have changed it.");
        }
      }
      const content = contentLines.length ? `${contentLines.map((l) => l.text).join("\n")}\n` : "";
      const block: ParsedFileBlock = {
        rawPath,
        type,
        encoding,
        content,
        complete: complete && !!rawPath && !(file.headers.CHUNK && !chunk),
        problems,
        notes,
        messageIndex,
        order: order++,
        chunk,
        source: "protocol",
        fromRenderedText,
      };
      files.push(block);
      return block;
    };

    const closeOpen = (reason: string) => {
      switch (state.mode) {
        case "tree":
          trees.push({ messageIndex, order: order++, text: state.lines.join("\n"), complete: false });
          issue("warning", `Repository tree is missing ${MARKERS.TREE_END} (${reason}).`);
          break;
        case "status":
          statuses.push({ messageIndex, order: order++, fields: parseFields(state.lines), complete: false });
          issue("warning", `Status block is missing ${MARKERS.STATUS_END} (${reason}).`);
          break;
        case "header":
        case "content": {
          const b = finishFile(state.file, false, `${MARKERS.CONTENT_END} not found: ${reason}.`);
          issue("error", `Incomplete file "${b.rawPath || "(no path)"}": ${reason}.`);
          break;
        }
        case "tail":
          state.block.notes.push(`${MARKERS.FILE_END} marker missing.`);
          break;
        default:
          break;
      }
      state = { mode: "idle" };
    };

    const lines = messageToLines(message);
    for (const line of lines) {
      // A file whose content started inside a code block must end inside that code block.
      if (state.mode === "content" && state.file.startKind === "code" && line.seg !== state.file.startSeg) {
        closeOpen("the code block ended before the content end marker (output cut off or broken code fence)");
      }

      const marker = detectMarker(line.text);
      if (marker === "UNKNOWN") {
        issue("warning", `Unknown protocol marker ignored: ${line.text.trim().slice(0, 80)}`);
        continue;
      }
      if (marker) {
        switch (marker) {
          case "FILE:START":
            if (state.mode !== "idle") closeOpen("a new file started");
            state = { mode: "header", file: { headers: {}, headerProblems: [], startKind: null, startSeg: line.seg, lines: [] } };
            break;
          case "CONTENT:START":
            if (state.mode === "header") {
              state.file.startKind = line.kind;
              state.file.startSeg = line.seg;
              state = { mode: "content", file: state.file };
            } else {
              issue("error", `${MARKERS.CONTENT_START} without a preceding ${MARKERS.FILE_START}.`);
            }
            break;
          case "CONTENT:END":
            if (state.mode === "content") {
              const block = finishFile(state.file, true);
              state = { mode: "tail", block };
            } else {
              issue("error", `${MARKERS.CONTENT_END} without a matching ${MARKERS.CONTENT_START}.`);
            }
            break;
          case "FILE:END":
            if (state.mode === "tail") state = { mode: "idle" };
            else if (state.mode === "header" || state.mode === "content") closeOpen(`${MARKERS.FILE_END} came before the content end marker`);
            else issue("warning", `${MARKERS.FILE_END} without a matching ${MARKERS.FILE_START}.`);
            break;
          case "TREE:START":
            if (state.mode !== "idle") closeOpen("a repository tree started");
            state = { mode: "tree", lines: [] };
            break;
          case "TREE:END":
            if (state.mode === "tree") {
              trees.push({ messageIndex, order: order++, text: state.lines.join("\n"), complete: true });
              state = { mode: "idle" };
            } else issue("warning", `${MARKERS.TREE_END} without ${MARKERS.TREE_START}.`);
            break;
          case "STATUS:START":
            if (state.mode !== "idle") closeOpen("a status block started");
            state = { mode: "status", lines: [] };
            break;
          case "STATUS:END":
            if (state.mode === "status") {
              statuses.push({ messageIndex, order: order++, fields: parseFields(state.lines), complete: true });
              state = { mode: "idle" };
            } else issue("warning", `${MARKERS.STATUS_END} without ${MARKERS.STATUS_START}.`);
            break;
          case "MODE:ACTIVE":
            break;
        }
        continue;
      }

      switch (state.mode) {
        case "tree":
        case "status":
          state.lines.push(line.text);
          break;
        case "header": {
          const t = line.text.trim();
          if (!t) break;
          const m = HEADER_RE.exec(t);
          if (m && m[1]) state.file.headers[m[1].toUpperCase()] = (m[2] ?? "").trim();
          else state.file.headerProblems.push(`Unexpected line in file header: "${t.slice(0, 60)}".`);
          break;
        }
        case "content":
          state.file.lines.push(line);
          break;
        default:
          break;
      }
    }
    if (state.mode !== "idle") {
      closeOpen("the message ended (the response was probably cut off — send /continue)");
    }
  });

  const result: ParseResult = { files, trees, statuses, issues, messagesParsed: parsedCount };
  if (options.legacy) {
    for (const legacy of parseLegacyFiles(messages)) {
      result.files.push({ ...legacy, order: order++ });
    }
  }
  return result;
}

export function parseFields(lines: string[]): Record<string, string> {
  const fields: Record<string, string> = {};
  for (const l of lines) {
    const m = HEADER_RE.exec(l.trim());
    if (m && m[1]) fields[m[1].toUpperCase()] = (m[2] ?? "").trim();
  }
  return fields;
}

/** Cheap live counters used while an extraction is running. */
export function summarizeParse(result: ParseResult): {
  discovered: number;
  parsed: number;
  duplicates: number;
  incompleteOrInvalid: number;
} {
  const byPath = new Map<string, { complete: number; incomplete: number }>();
  let invalid = 0;
  for (const f of result.files) {
    if (!f.rawPath) {
      invalid++;
      continue;
    }
    const e = byPath.get(f.rawPath) ?? { complete: 0, incomplete: 0 };
    // Only the final chunk of a chunked file counts as one complete version.
    if (f.complete && f.chunk && f.chunk.index !== f.chunk.total) {
      byPath.set(f.rawPath, e);
      continue;
    }
    if (f.complete) e.complete++;
    else e.incomplete++;
    byPath.set(f.rawPath, e);
  }
  let parsed = 0;
  let duplicates = 0;
  let incomplete = invalid;
  for (const e of byPath.values()) {
    if (e.complete > 0) parsed++;
    else incomplete++;
    if (e.complete > 1) duplicates += e.complete - 1;
  }
  return { discovered: byPath.size, parsed, duplicates, incompleteOrInvalid: incomplete };
}
