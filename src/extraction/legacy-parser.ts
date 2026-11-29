/**
 * Secondary compatibility parser for conversations that do not use the
 * DeepMind protocol: a filename line (heading, bold text, "File: x") directly
 * before a fenced code block, or a code block whose first line is a comment
 * naming the file (`// src/app.ts`, `# app/main.py`).
 *
 * Results are marked `source: "legacy"`. The repository builder only uses a
 * legacy file when no protocol block exists for the same path.
 */
import type { CollectedMessage, ParsedFileBlock } from "../shared/types";
import { ACTIVATION_SIGNATURE } from "../shared/constants";
import { guessTypeFromPath } from "../shared/utilities";

const KNOWN_NAMES = new Set([
  "Dockerfile", "Makefile", "LICENSE", "Procfile", "Gemfile", "Rakefile", "Vagrantfile", "Jenkinsfile", "CNAME",
  ".gitignore", ".gitattributes", ".dockerignore", ".editorconfig", ".npmrc", ".nvmrc", ".prettierrc", ".eslintrc",
  ".env.example", ".babelrc",
]);

/** Extensions accepted for bare filenames without a directory part. */
const KNOWN_EXTENSIONS = new Set([
  "ts", "tsx", "js", "jsx", "mjs", "cjs", "json", "md", "html", "htm", "css", "scss", "sass", "less", "py", "rs", "go",
  "java", "kt", "kts", "cs", "c", "h", "cpp", "hpp", "cc", "sh", "bash", "zsh", "ps1", "yml", "yaml", "toml", "xml",
  "svg", "sql", "txt", "rb", "php", "swift", "vue", "svelte", "ini", "cfg", "conf", "env", "gradle", "lock", "csv",
  "properties", "dart", "lua", "r", "pl", "ex", "exs", "erl", "hs", "scala", "clj", "graphql", "proto", "mdx", "astro",
]);

const PATH_CHARS = /^[A-Za-z0-9_.@+\-/]+$/;

/** Product names that look like filenames but are not ("Node.js"). */
const NOT_FILES = new Set([
  "node.js", "vue.js", "next.js", "nuxt.js", "react.js", "express.js", "three.js", "d3.js", "chart.js", "ember.js",
  "backbone.js", "angular.js", "angularjs", "p5.js", "nest.js", "deno.js", "socket.io", "solid.js", "alpine.js", "asp.net",
]);

/** Returns a path if the line looks like nothing but a filename / path label. */
export function extractPathCandidate(line: string): string | null {
  let s = line.trim();
  if (!s || s.length > 220) return null;
  s = s.replace(/^#{1,6}\s+/, "").replace(/^[-*•]\s+/, "").replace(/^\d+[.)]\s+/, "");
  s = s.replace(/^(?:📄|📁|🗂️|🗎)\s*/u, "");
  s = s.replace(/^(?:file\s*name|filename|file|path|datei)\s*[:：-]\s*/i, "");
  s = s.replace(/^[*_`"'“‘]+|[*_`"'”’]+$/g, "");
  s = s.replace(/\s*[:：]$/, "");
  s = s.replace(/\s*\((?:new|updated|modified|complete|full|fixed|final|unchanged)[^)]*\)$/i, "");
  s = s.replace(/^[*_`"'“‘]+|[*_`"'”’]+$/g, "").trim();
  return isPathLike(s) ? s : null;
}

export function isPathLike(s: string): boolean {
  if (!s || !PATH_CHARS.test(s) || s.startsWith("/") || s.endsWith("/")) return false;
  if (NOT_FILES.has(s.toLowerCase())) return false;
  if (s.split("/").some((c) => c === "" || c === "..")) return false;
  const base = s.split("/").pop() ?? "";
  if (KNOWN_NAMES.has(base)) return true;
  const dot = base.lastIndexOf(".");
  if (dot <= 0 && !(base.startsWith(".") && base.length > 1)) return false;
  const ext = base.slice(dot + 1).toLowerCase();
  if (!/^[a-z0-9]{1,10}$/.test(ext)) return false;
  // Bare names (no directory) must have a well-known extension to avoid "Node.js"-style false positives.
  return s.includes("/") || KNOWN_EXTENSIONS.has(ext);
}

const COMMENT_HEADER =
  /^\s*(?:\/\/|#|--|;|<!--|\/\*)\s*(?:(?:file\s*name|filename|file|path)\s*[:：]?\s*)?([A-Za-z0-9_.@+\-/]+)\s*(?:-->|\*\/)?\s*$/i;

export function parseLegacyFiles(messages: CollectedMessage[]): Omit<ParsedFileBlock, "order">[] {
  const out: Omit<ParsedFileBlock, "order">[] = [];
  messages.forEach((message, messageIndex) => {
    if (message.role !== "assistant") return;
    const segs = message.segments;
    if (segs.some((s) => s.text.includes(ACTIVATION_SIGNATURE))) return;
    segs.forEach((seg, i) => {
      if (seg.kind !== "code") return;
      if (seg.lang?.toLowerCase() === "deepmind" || seg.text.includes("<<DEEPMIND:")) return;
      let path: string | null = null;
      const prev = segs[i - 1];
      if (prev && prev.kind === "text") {
        const prevLines = prev.text.split("\n").map((l) => l.trim()).filter(Boolean);
        const last = prevLines[prevLines.length - 1];
        if (last) path = extractPathCandidate(last);
      }
      if (!path) {
        const first = seg.text.split("\n", 1)[0] ?? "";
        const m = COMMENT_HEADER.exec(first);
        if (m && m[1] && isPathLike(m[1]) && m[1].includes(".")) path = m[1];
      }
      if (!path) return;
      let text = seg.text.replace(/\r\n?/g, "\n");
      if (text.length && !text.endsWith("\n")) text += "\n";
      out.push({
        rawPath: path,
        type: seg.lang && seg.lang.toLowerCase() !== "text" ? seg.lang : guessTypeFromPath(path),
        encoding: "utf-8",
        content: text,
        complete: true,
        problems: [],
        notes: ["Detected from a filename label followed by a code block (legacy format, not the DeepMind protocol)."],
        messageIndex,
        source: "legacy",
        fromRenderedText: false,
      });
    });
  });
  return out;
}
