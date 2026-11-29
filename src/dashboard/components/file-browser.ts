/** Repository tree preview and file inspector for extraction results. */
import { STATUS_LABELS } from "../../extraction/report";
import { validatePath } from "../../extraction/file-validator";
import type { RepositoryFile, RepositoryResult } from "../../shared/types";
import { decodeBase64, formatBytes } from "../../shared/utilities";
import { button, h, icon, replace } from "./dom";

interface DirNode {
  name: string;
  path: string;
  dirs: Map<string, DirNode>;
  files: RepositoryFile[];
}

const MAX_LINES = 4000;

function buildTree(files: RepositoryFile[]): { root: DirNode; rejected: RepositoryFile[] } {
  const root: DirNode = { name: "", path: "", dirs: new Map(), files: [] };
  const rejected: RepositoryFile[] = [];
  for (const f of files) {
    if (!validatePath(f.path).ok) {
      rejected.push(f);
      continue;
    }
    const parts = f.path.split("/");
    let node = root;
    for (let i = 0; i < parts.length - 1; i++) {
      const name = parts[i]!;
      let next = node.dirs.get(name);
      if (!next) {
        next = { name, path: node.path ? `${node.path}/${name}` : name, dirs: new Map(), files: [] };
        node.dirs.set(name, next);
      }
      node = next;
    }
    node.files.push(f);
  }
  return { root, rejected };
}

const SHORT_LABELS: Record<RepositoryFile["status"], string> = {
  extracted: "Extracted",
  incomplete: "Incomplete",
  conflicting: "Conflict",
  unsupported: "Unsupported",
  "not-found": "Missing",
};

function badge(f: RepositoryFile): HTMLSpanElement {
  return h("span", { class: `badge ${f.status}`, text: SHORT_LABELS[f.status], title: STATUS_LABELS[f.status] });
}

export function createFileBrowser() {
  const treePane = h("div", { class: "tree-pane", attrs: { role: "tree", "aria-label": "Extracted files" } });
  const viewer = h("div", { class: "viewer" });
  const filterSelect = h(
    "select",
    { class: "select small", attrs: { "aria-label": "Filter files" } },
    h("option", { value: "all", text: "All files" }),
    h("option", { value: "issues", text: "Only files with issues" }),
    h("option", { value: "zip", text: "Only files in the ZIP" }),
  );
  const collapsed = new Set<string>();
  let repo: RepositoryResult | null = null;
  let selected: string | null = null;

  filterSelect.addEventListener("change", () => renderTree());

  const root = h(
    "div",
    { class: "browser" },
    h("div", {}, h("div", { class: "tree-toolbar" }, filterSelect), treePane),
    viewer,
  );

  function visible(f: RepositoryFile): boolean {
    const mode = filterSelect.value;
    if (mode === "issues") return f.status !== "extracted" || f.notes.some((n) => /Not listed|rendered text|legacy/i.test(n));
    if (mode === "zip") return f.includedInZip;
    return true;
  }

  function fileNode(f: RepositoryFile, depth: number, label = f.path.split("/").pop() ?? f.path): HTMLButtonElement {
    return h(
      "button",
      {
        class: `tree-node${f.includedInZip ? "" : " excluded"}`,
        type: "button",
        title: `${f.path} — ${STATUS_LABELS[f.status]}${f.includedInZip ? "" : " (not in ZIP)"}`,
        attrs: { role: "treeitem", "aria-selected": selected === f.path ? "true" : "false", style: `padding-left:${10 + depth * 14}px` },
        onClick: () => select(f.path),
      },
      icon("file", 14),
      h("span", { class: "name", text: label }),
      f.source === "legacy" ? h("span", { class: "badge legacy", text: "legacy" }) : null,
      f.status !== "extracted" ? badge(f) : null,
    );
  }

  function dirHasVisible(d: DirNode): boolean {
    return d.files.some(visible) || [...d.dirs.values()].some(dirHasVisible);
  }

  function renderDir(d: DirNode, depth: number, out: Node[]) {
    const dirs = [...d.dirs.values()].sort((a, b) => a.name.localeCompare(b.name));
    for (const sub of dirs) {
      if (!dirHasVisible(sub)) continue;
      const isCollapsed = collapsed.has(sub.path);
      out.push(
        h(
          "button",
          {
            class: "tree-node dir",
            type: "button",
            title: sub.path,
            attrs: { role: "treeitem", "aria-expanded": isCollapsed ? "false" : "true", style: `padding-left:${10 + depth * 14}px` },
            onClick: () => {
              if (collapsed.has(sub.path)) collapsed.delete(sub.path);
              else collapsed.add(sub.path);
              renderTree();
            },
          },
          icon(isCollapsed ? "chevronRight" : "chevronDown", 12),
          icon("folder", 14),
          h("span", { class: "name", text: `${sub.name}/` }),
        ),
      );
      if (!isCollapsed) renderDir(sub, depth + 1, out);
    }
    const files = d.files.filter(visible).sort((a, b) => a.path.localeCompare(b.path));
    for (const f of files) out.push(fileNode(f, depth));
  }

  function renderTree() {
    if (!repo) return replace(treePane);
    const { root: tree, rejected } = buildTree(repo.files);
    const out: Node[] = [];
    out.push(h("div", { class: "tree-node dir", attrs: { "aria-hidden": "true" } }, icon("folder", 14), h("span", { class: "name", text: `${repo.projectName}/` })));
    renderDir(tree, 1, out);
    const rej = rejected.filter(visible);
    if (rej.length) {
      out.push(h("div", { class: "command-group-title", text: "Rejected paths", attrs: { style: "padding: 8px 10px 2px" } }));
      for (const f of rej) out.push(fileNode(f, 0, f.path));
    }
    if (out.length === 1) out.push(h("div", { class: "empty small", text: "No files match this filter." }));
    replace(treePane, out);
  }

  function renderViewer() {
    const f = repo?.files.find((x) => x.path === selected);
    if (!f) {
      replace(viewer, h("div", { class: "empty" }, icon("file", 28), h("div", { text: "Select a file to inspect its status and content." })));
      return;
    }
    const meta = [f.type || "unknown type", formatBytes(f.size), f.source === "legacy" ? "legacy format" : "DeepMind protocol", f.includedInZip ? "included in ZIP" : "not in ZIP"].join(" · ");
    const versions = f.versions.length
      ? `${f.versions.length} ${f.versions.length === 1 ? "version" : "versions"}: ` +
        f.versions.map((v) => `message #${v.messageIndex + 1} (${v.complete ? "complete" : "incomplete"}${v.selected ? ", used" : ""})`).join(", ")
      : "";
    const head = h(
      "div",
      { class: "viewer-head" },
      h("div", { class: "row" }, h("span", { class: "viewer-path", text: f.path }), badge(f)),
      h("div", { class: "viewer-meta", text: meta }),
      versions ? h("div", { class: "viewer-meta", text: versions }) : null,
      f.notes.length ? h("ul", { class: "viewer-notes" }, f.notes.map((n) => h("li", { text: n }))) : null,
    );
    let body: Node;
    if (f.status === "not-found") {
      body = h("div", { class: "empty", text: "This file is listed in the repository tree, but the AI never output it. Ask for it with /export-ready or /continue, then extract again." });
    } else if (f.encoding === "base64") {
      let size = 0;
      try {
        size = decodeBase64(f.content).length;
      } catch {
        /* invalid */
      }
      body = h("div", { class: "empty", text: `Binary file (${formatBytes(size)}, base64-encoded in the conversation). Preview not available.` });
    } else {
      const lines = f.content.split("\n");
      if (lines.length > 1 && lines[lines.length - 1] === "") lines.pop();
      const pre = h("pre", { class: "code-view", attrs: { tabindex: "0", "aria-label": `Content of ${f.path}` } });
      const renderLines = (limit: number) => {
        replace(pre, lines.slice(0, limit).map((l) => h("span", { class: "ln", text: l.length ? l : " " })));
      };
      renderLines(MAX_LINES);
      body =
        lines.length > MAX_LINES
          ? h("div", { class: "stack" }, pre, h("div", { class: "row", attrs: { style: "padding: 0 14px 12px" } }, h("span", { class: "small muted", text: `Showing ${MAX_LINES} of ${lines.length} lines.` }), button("Show all lines", () => renderLines(lines.length))))
          : f.content === ""
            ? h("div", { class: "empty", text: "Empty file." })
            : pre;
    }
    replace(viewer, head, body);
  }

  function select(path: string) {
    selected = path;
    renderTree();
    renderViewer();
  }

  function setRepository(r: RepositoryResult | null) {
    repo = r;
    if (r && !r.files.some((f) => f.path === selected)) {
      selected = r.files.find((f) => f.status !== "extracted")?.path ?? r.files[0]?.path ?? null;
    }
    renderTree();
    renderViewer();
  }

  return { root, setRepository };
}
