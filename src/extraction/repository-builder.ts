/**
 * Reconstructs a repository from parsed file blocks and validates it.
 *
 * Conflict-resolution strategy (documented in docs/ARCHITECTURE.md):
 *  - Versions of a path are ordered by their position in the conversation.
 *  - Identical complete versions are duplicates (counted, not conflicts).
 *  - Different complete versions: with the default "latest" strategy the
 *    later one is an update (status "extracted", noted). With "earliest" or
 *    "keep-all" they are a conflict. By default the LATEST
 *    complete version wins ("latest"); "earliest" keeps the first one;
 *    "keep-all" keeps the latest under the real path and writes the others
 *    next to it as <name>.conflict-N.<ext>. Every conflict is reported.
 *  - Incomplete versions never replace a complete version. A path with only
 *    incomplete versions is reported as incomplete and excluded from the ZIP
 *    unless "include incomplete files" is enabled.
 *  - Protocol blocks always take precedence over legacy (heading + code block)
 *    detections for the same path.
 * Nothing is dropped silently: every discovered path appears in the result
 * with a status and notes.
 */
import { checkGitHubBaseline, missingRequired } from "./github-baseline";
import { DEFAULT_PROJECT_NAME } from "../shared/constants";
import type {
  BuildOptions,
  FileVersionInfo,
  ParseResult,
  ParsedFileBlock,
  RepositoryFile,
  RepositoryResult,
  RepositoryStats,
  TreeEntry,
} from "../shared/types";
import { decodeBase64, isBinaryType, sanitizeProjectName, utf8Length } from "../shared/utilities";
import { suffixPath, validatePath } from "./file-validator";
import { parseTree } from "./tree-parser";

interface Version {
  content: string;
  complete: boolean;
  encoding: "utf-8" | "base64";
  type: string;
  messageIndex: number;
  problems: string[];
  notes: string[];
  fromRenderedText: boolean;
}

export const DEFAULT_BUILD_OPTIONS: BuildOptions = {
  duplicateStrategy: "latest",
  includeIncomplete: false,
  includeUnsupported: false,
  legacyParsing: true,
  requireGitHubBaseline: true,
};

function msgLabel(i: number): string {
  return `message #${i + 1}`;
}

/** Turns chunked and plain blocks of a single path into versions. */
function assembleVersions(blocks: ParsedFileBlock[]): Version[] {
  const versions: Version[] = [];
  let pending: { total: number; next: number; parts: ParsedFileBlock[] } | null = null;

  const toVersion = (parts: ParsedFileBlock[], complete: boolean, extraProblem?: string): Version => {
    const last = parts[parts.length - 1]!;
    const first = parts[0]!;
    return {
      content: parts.map((p) => p.content).join(""),
      complete,
      encoding: first.encoding,
      type: first.type,
      messageIndex: last.messageIndex,
      problems: [...parts.flatMap((p) => p.problems), ...(extraProblem ? [extraProblem] : [])],
      notes: [...new Set(parts.flatMap((p) => p.notes))],
      fromRenderedText: parts.some((p) => p.fromRenderedText),
    };
  };
  const flushPending = (reason: string) => {
    if (pending) {
      versions.push(toVersion(pending.parts, false, reason));
      pending = null;
    }
  };

  for (const b of blocks) {
    if (!b.chunk) {
      flushPending(`Chunked output stopped after chunk ${pending ? pending.next - 1 : 0}.`);
      versions.push(toVersion([b], b.complete));
      continue;
    }
    const { index, total } = b.chunk;
    if (index === 1) {
      flushPending("A new chunk 1 started before the previous chunks were complete.");
      pending = { total, next: 1, parts: [] };
    }
    if (!pending || pending.total !== total || pending.next !== index) {
      flushPending(`Chunk ${index}/${total} did not follow the expected chunk.`);
      versions.push(toVersion([b], false, `Chunk ${index}/${total} has no preceding chunks.`));
      continue;
    }
    pending.parts.push(b);
    pending.next++;
    if (!b.complete) {
      flushPending(`Chunk ${index}/${total} is incomplete.`);
      continue;
    }
    if (index === total) {
      versions.push(toVersion(pending.parts, true));
      pending = null;
    }
  }
  if (pending) {
    const p: { total: number; next: number } = pending;
    flushPending(`Only ${p.next - 1} of ${p.total} chunks were found.`);
  }
  return versions;
}

function contentSize(v: { content: string; encoding: string }): number {
  if (v.encoding === "base64") {
    try {
      return decodeBase64(v.content).length;
    } catch {
      return 0;
    }
  }
  return utf8Length(v.content);
}

export function buildRepository(parse: ParseResult, opts: Partial<BuildOptions> = {}): RepositoryResult {
  const options: BuildOptions = { ...DEFAULT_BUILD_OPTIONS, ...opts };
  const issues: string[] = [];
  const files: RepositoryFile[] = [];

  // ---- Tree and status ---------------------------------------------------
  const completeTrees = parse.trees.filter((t) => t.complete).sort((a, b) => a.order - b.order);
  const latestTreeText = completeTrees.at(-1)?.text ?? parse.trees.at(-1)?.text;
  const tree = latestTreeText !== undefined ? parseTree(latestTreeText) : null;
  const statuses = parse.statuses.slice().sort((a, b) => a.order - b.order);
  const latestStatus = statuses.filter((s) => s.complete).at(-1) ?? statuses.at(-1);
  const projectName = sanitizeProjectName(latestStatus?.fields.PROJECT || tree?.projectName, DEFAULT_PROJECT_NAME);

  // ---- Path validation -------------------------------------------------------
  const blocks = parse.files.slice().sort((a, b) => a.order - b.order);
  const valid: { block: ParsedFileBlock; path: string }[] = [];
  const rejected = new Map<string, { reason: string; block: ParsedFileBlock }>();
  for (const block of blocks) {
    if (block.source === "legacy" && !options.legacyParsing) continue;
    const check = validatePath(block.rawPath);
    if (check.ok) valid.push({ block, path: check.path });
    else if (!rejected.has(block.rawPath)) rejected.set(block.rawPath, { reason: check.reason, block });
  }

  // Strip an accidental project-folder prefix ("MyProject/src/a.ts") when every protocol path has it.
  const protocolValid = valid.filter((v) => v.block.source === "protocol");
  if (
    protocolValid.length > 0 &&
    protocolValid.every((v) => v.path.startsWith(`${projectName}/`) && v.path.length > projectName.length + 1)
  ) {
    for (const v of valid) if (v.path.startsWith(`${projectName}/`)) v.path = v.path.slice(projectName.length + 1);
    issues.push(`All file paths started with the project folder "${projectName}/"; it was removed so files sit at the repository root.`);
  }

  // ---- Group by path ---------------------------------------------------------
  const protocolPaths = new Map<string, ParsedFileBlock[]>();
  const legacyPaths = new Map<string, ParsedFileBlock[]>();
  for (const v of valid) {
    const map = v.block.source === "protocol" ? protocolPaths : legacyPaths;
    const list = map.get(v.path) ?? [];
    list.push(v.block);
    map.set(v.path, list);
  }
  for (const p of protocolPaths.keys()) legacyPaths.delete(p);

  let duplicates = 0;

  const resolvePath = (path: string, pathBlocks: ParsedFileBlock[], source: "protocol" | "legacy") => {
    const versions = assembleVersions(pathBlocks);
    const complete = versions.filter((v) => v.complete);
    const notes: string[] = [];
    let status: RepositoryFile["status"];
    let selected: Version;
    const extra: RepositoryFile[] = [];

    if (complete.length === 0) {
      status = "incomplete";
      selected = versions[versions.length - 1]!;
      const reasons = [...new Set(versions.flatMap((v) => v.problems))];
      notes.push(`No complete version found (${versions.length} incomplete ${versions.length === 1 ? "version" : "versions"}).`, ...reasons);
    } else {
      const distinct: Version[] = [];
      for (const v of complete) {
        if (!distinct.some((d) => d.content === v.content && d.encoding === v.encoding)) distinct.push(v);
      }
      duplicates += complete.length - distinct.length;
      if (complete.length > distinct.length) {
        notes.push(`${complete.length - distinct.length} identical duplicate ${complete.length - distinct.length === 1 ? "copy" : "copies"} ignored.`);
      }
      if (distinct.length > 1) {
        // Re-sending a complete file is the protocol's update mechanism (section 5): with the
        // default "latest" strategy that is an update, not a conflict.
        status = options.duplicateStrategy === "latest" ? "extracted" : "conflicting";
        const where = distinct.map((d) => msgLabel(d.messageIndex)).join(", ");
        if (options.duplicateStrategy === "latest") {
          selected = complete[complete.length - 1]!;
          notes.push(`Updated: ${distinct.length} different complete versions (${where}); the latest version is used.`);
        } else if (options.duplicateStrategy === "earliest") {
          selected = complete[0]!;
          notes.push(`${distinct.length} different complete versions (${where}); the earliest version was used.`);
        } else {
          selected = complete[complete.length - 1]!;
          notes.push(`${distinct.length} different complete versions (${where}); the latest version was used.`);
        }
        if (options.duplicateStrategy === "keep-all") {
          let n = 1;
          for (const d of distinct) {
            if (d.content === selected.content) continue;
            n++;
            const altPath = suffixPath(path, `conflict-${n}`);
            extra.push({
              path: altPath,
              status: "conflicting",
              type: d.type,
              encoding: d.encoding,
              content: d.content,
              size: contentSize(d),
              includedInZip: true,
              source,
              notes: [`Alternative version of ${path} from ${msgLabel(d.messageIndex)} (kept because duplicate strategy is "keep all").`],
              versions: [{ messageIndex: d.messageIndex, complete: true, size: contentSize(d), selected: true }],
            });
          }
          notes.push(`Other versions were saved as ${path.replace(/^.*\//, "")} alternatives with a ".conflict-N" suffix.`);
        }
      } else {
        status = "extracted";
        selected = complete[complete.length - 1]!;
      }
      const lastComplete = complete[complete.length - 1]!;
      const laterIncomplete = versions.slice(versions.indexOf(lastComplete) + 1).filter((v) => !v.complete);
      if (laterIncomplete.length) {
        notes.push(`A later incomplete version (${laterIncomplete.map((v) => msgLabel(v.messageIndex)).join(", ")}) was ignored; the last complete version was kept.`);
      }
      const earlierIncomplete = versions.slice(0, versions.indexOf(lastComplete)).filter((v) => !v.complete);
      if (earlierIncomplete.length) notes.push("An earlier incomplete version was superseded by a complete one.");
      notes.push(...selected.notes);
    }

    let included = status === "extracted" || status === "conflicting" || (status === "incomplete" && options.includeIncomplete);
    if (status === "incomplete" && options.includeIncomplete) notes.push("Included in the ZIP although incomplete (setting enabled).");

    // Binary content must be base64-encoded and decodable.
    if (selected.encoding === "base64") {
      try {
        decodeBase64(selected.content);
      } catch {
        status = "unsupported";
        notes.push("ENCODING: base64 was declared but the content is not valid base64.");
        included = false;
      }
    } else if (isBinaryType(selected.type)) {
      status = "unsupported";
      notes.push(`TYPE "${selected.type}" is binary but the content is not base64-encoded; it cannot be reconstructed reliably.`);
      included = options.includeUnsupported;
      if (included) notes.push("Included as text because \"include unsupported files\" is enabled.");
    }

    if (selected.fromRenderedText && status === "extracted") {
      issues.push(
        `${path}: content came from formatted text, not a code block (the AI did not close its code blocks correctly), so Markdown formatting may be lost. For exact content, copy the answer with the chat's Copy button and use "Import a copied answer".`,
      );
    }

    const versionInfo: FileVersionInfo[] = versions.map((v) => ({
      messageIndex: v.messageIndex,
      complete: v.complete,
      size: contentSize(v),
      selected: v === selected,
    }));
    if (source === "legacy") notes.unshift("Detected from a filename label followed by a code block (legacy format).");

    files.push({
      path,
      status,
      type: selected.type,
      encoding: selected.encoding,
      content: selected.content,
      size: contentSize(selected),
      includedInZip: included,
      source,
      notes: [...new Set(notes)],
      versions: versionInfo,
    });
    files.push(...extra);
  };

  for (const [path, list] of protocolPaths) resolvePath(path, list, "protocol");
  for (const [path, list] of legacyPaths) resolvePath(path, list, "legacy");

  // ---- Rejected (unsafe) paths ---------------------------------------------
  for (const [raw, { reason, block }] of rejected) {
    files.push({
      path: raw || "(missing path)",
      status: "unsupported",
      type: block.type,
      encoding: block.encoding,
      content: block.content,
      size: contentSize(block),
      includedInZip: false,
      source: block.source,
      notes: [`Rejected: ${reason}`, "Unsafe or invalid paths are never written to the ZIP."],
      versions: [{ messageIndex: block.messageIndex, complete: block.complete, size: contentSize(block), selected: true }],
    });
  }

  // ---- Structural collisions ------------------------------------------------
  const included = files.filter((f) => f.includedInZip);
  const includedPaths = new Set(included.map((f) => f.path));
  for (const f of included) {
    const parts = f.path.split("/");
    for (let i = 1; i < parts.length; i++) {
      const dir = parts.slice(0, i).join("/");
      if (includedPaths.has(dir)) {
        const fileEntry = files.find((x) => x.path === dir && x.includedInZip);
        if (fileEntry) {
          fileEntry.status = "unsupported";
          fileEntry.includedInZip = false;
          fileEntry.notes.push(`"${dir}" is used both as a file and as a directory (by ${f.path}); the file was excluded.`);
          includedPaths.delete(dir);
        }
      }
    }
  }
  const lowerSeen = new Map<string, string>();
  for (const f of files.filter((x) => x.includedInZip)) {
    const lower = f.path.toLowerCase();
    const other = lowerSeen.get(lower);
    if (other && other !== f.path) {
      issues.push(`"${f.path}" and "${other}" differ only in letter case and will collide on Windows and macOS.`);
      f.notes.push(`Differs only in case from "${other}".`);
    } else lowerSeen.set(lower, f.path);
  }

  // ---- Tree consistency --------------------------------------------------------
  let treeEntries: TreeEntry[] | null = null;
  if (tree) {
    const known = new Set(files.map((f) => f.path));
    const withoutRoot = tree.entries;
    // If the detected root is really a top-level directory of the repository, keep it in the paths.
    const withRoot = tree.projectName
      ? tree.entries.map((e) => ({ ...e, path: `${tree.projectName}/${e.path}` }))
      : tree.entries;
    const score = (entries: TreeEntry[]) => entries.filter((e) => !e.isDir && known.has(e.path)).length;
    treeEntries = tree.projectName && score(withRoot) > score(withoutRoot) ? withRoot : withoutRoot;
    const treeFiles = treeEntries.filter((e) => !e.isDir).map((e) => e.path);
    const treeSet = new Set(treeFiles);
    for (const p of treeFiles) {
      if (!known.has(p)) {
        const check = validatePath(p);
        files.push({
          path: check.ok ? check.path : p,
          status: "not-found",
          type: "",
          encoding: "utf-8",
          content: "",
          size: 0,
          includedInZip: false,
          source: "protocol",
          notes: ["Listed in the repository tree, but no file block for it was found in the conversation."],
          versions: [],
        });
      }
    }
    const notInTree = files.filter((f) => f.includedInZip && !treeSet.has(f.path) && !/\.conflict-\d+(\.|$)/.test(f.path));
    for (const f of notInTree) f.notes.push("Not listed in the latest repository tree.");
    if (notInTree.length) {
      issues.push(`${notInTree.length} extracted ${notInTree.length === 1 ? "file is" : "files are"} not listed in the latest repository tree.`);
    }
  } else if (files.length > 0) {
    issues.push("No repository tree was found, so completeness could not be checked against a file list.");
  }

  // ---- Parse issues and generator state ----------------------------------------
  const errorIssues = parse.issues.filter((i) => i.severity === "error");
  for (const i of parse.issues) issues.push(`${msgLabel(i.messageIndex)}: ${i.message}`);
  const generatorState = latestStatus?.fields.STATE?.toUpperCase();
  if (generatorState === "CONTINUE") {
    const remaining = latestStatus?.fields.FILES_REMAINING;
    issues.push(
      `The AI's last status report says STATE: CONTINUE${remaining && remaining.toLowerCase() !== "none" ? ` (remaining: ${remaining})` : ""}. Send /continue in the chat, then extract again.`,
    );
  }

  files.sort((a, b) => a.path.localeCompare(b.path, undefined, { sensitivity: "base" }));

  const count = (s: RepositoryFile["status"]) => files.filter((f) => f.status === s).length;
  const stats: RepositoryStats = {
    messagesExamined: parse.messagesParsed,
    filesDiscovered: files.filter((f) => f.status !== "not-found").length,
    filesExtracted: files.filter((f) => (f.status === "extracted" || f.status === "conflicting") && f.includedInZip).length,
    duplicates,
    incomplete: count("incomplete"),
    conflicting: count("conflicting"),
    unsupported: count("unsupported"),
    notFound: count("not-found"),
    rejectedPaths: rejected.size,
    includedInZip: files.filter((f) => f.includedInZip).length,
  };

  // ---- GitHub repository baseline -----------------------------------------------
  const baseline = checkGitHubBaseline(files.filter((f) => f.includedInZip).map((f) => f.path));
  const baselineMissing = missingRequired(baseline);
  if (files.length && baselineMissing.length) {
    issues.push(
      `Missing standard GitHub repository ${baselineMissing.length === 1 ? "file" : "files"}: ${baselineMissing.map((b) => b.label).join(", ")}. Send /export-ready in the chat, then extract again.`,
    );
  }

  let overall: RepositoryResult["overall"];
  if (stats.includedInZip === 0 && files.length === 0) overall = "empty";
  else if (
    !(options.requireGitHubBaseline && baselineMissing.length) &&
    stats.incomplete === 0 &&
    stats.conflicting === 0 &&
    stats.unsupported === 0 &&
    stats.notFound === 0 &&
    errorIssues.length === 0 &&
    generatorState !== "CONTINUE" &&
    !files.some((f) => f.includedInZip && f.notes.some((n) => n.startsWith("Content was read from rendered text")))
  ) {
    overall = "complete";
  } else overall = "warnings";

  return { projectName, files, treeEntries, stats, issues, overall, generatorState, baseline };
}
