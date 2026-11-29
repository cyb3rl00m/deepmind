/**
 * Parses a textual repository tree (box-drawing, ASCII or plain indentation)
 * into a list of file and directory paths.
 *
 *   MyProject/                 <- optional root (project name)
 *   ├── package.json
 *   └── src/
 *       └── main.ts
 *
 * Hierarchy is derived from the width of each line's prefix, so any
 * consistent indentation width works.
 */
import type { ParsedTreeStructure, TreeEntry } from "../shared/types";

const PREFIX_RE = /^([\s │├└┬┼─━┃┣┗|`+\\-]*)(.*)$/u;
const TREE_CHARS = /[│├└─|`+\\]/u;

function cleanName(raw: string): string {
  let name = raw.trim();
  // Strip trailing annotations such as "# entry point", "// comment", "<- new", "← main".
  name = name.replace(/\s+(?:#|\/\/|<-|←|—|–|\(\s*(?:new|updated|optional|generated)[^)]*\)).*$/iu, "").trim();
  name = name.replace(/^[`*"']+|[`*"']+$/g, "").trim();
  return name;
}

export function parseTree(text: string): ParsedTreeStructure {
  const rawLines = text
    .replace(/\r\n?/g, "\n")
    .split("\n")
    .filter((l) => l.trim() !== "" && !/^\s*(```|~~~)/.test(l));
  const entries: TreeEntry[] = [];
  if (rawLines.length === 0) return { entries };

  const parsed = rawLines.map((line) => {
    const m = PREFIX_RE.exec(line)!;
    const prefix = m[1] ?? "";
    return { indent: [...prefix].length, hasTreeChars: TREE_CHARS.test(prefix), name: cleanName(m[2] ?? "") };
  });

  let projectName: string | undefined;
  let startIndex = 0;
  const first = parsed[0]!;
  if (
    first.indent === 0 &&
    first.name.endsWith("/") &&
    parsed.length > 1 &&
    parsed.slice(1).every((p) => p.indent > 0)
  ) {
    projectName = first.name.replace(/\/+$/, "");
    startIndex = 1;
  }

  const stack: { indent: number; path: string; entry: TreeEntry | null }[] = [
    { indent: projectName !== undefined ? 0 : -1, path: "", entry: null },
  ];
  for (let i = startIndex; i < parsed.length; i++) {
    const p = parsed[i]!;
    if (!p.name || /^\.{2,}$|^…$|^\(.*\)$/.test(p.name)) continue;
    while (stack.length > 1 && stack[stack.length - 1]!.indent >= p.indent) stack.pop();
    const parent = stack[stack.length - 1]!;
    if (parent.entry) parent.entry.isDir = true;
    const isDir = p.name.endsWith("/");
    const clean = p.name.replace(/\/+$/, "");
    if (!clean || clean === "." || clean === "..") continue;
    const path = parent.path ? `${parent.path}/${clean}` : clean;
    const entry: TreeEntry = { path, isDir };
    entries.push(entry);
    stack.push({ indent: p.indent, path, entry });
  }
  return { projectName, entries };
}

/** Paths of files (not directories) in a parsed tree. */
export function treeFilePaths(tree: ParsedTreeStructure): string[] {
  return tree.entries.filter((e) => !e.isDir).map((e) => e.path);
}

/** Renders a list of file paths as a box-drawing tree (used for previews and reports). */
export function renderTree(paths: string[], rootName?: string): string {
  interface Node { children: Map<string, Node>; isFile: boolean }
  const root: Node = { children: new Map(), isFile: false };
  for (const p of paths) {
    let node = root;
    const parts = p.split("/");
    parts.forEach((part, i) => {
      let child = node.children.get(part);
      if (!child) {
        child = { children: new Map(), isFile: false };
        node.children.set(part, child);
      }
      if (i === parts.length - 1) child.isFile = true;
      node = child;
    });
  }
  const lines: string[] = [];
  if (rootName) lines.push(`${rootName}/`);
  const walk = (node: Node, prefix: string) => {
    const items = [...node.children.entries()].sort(([a, an], [b, bn]) => {
      const ad = an.children.size > 0 ? 0 : 1;
      const bd = bn.children.size > 0 ? 0 : 1;
      return ad - bd || a.localeCompare(b);
    });
    items.forEach(([name, child], i) => {
      const last = i === items.length - 1;
      const isDir = child.children.size > 0;
      lines.push(`${prefix}${last ? "└── " : "├── "}${name}${isDir ? "/" : ""}`);
      if (isDir) walk(child, `${prefix}${last ? "    " : "│   "}`);
    });
  };
  walk(root, "");
  return lines.join("\n");
}
