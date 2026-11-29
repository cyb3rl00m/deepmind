import { describe, expect, it } from "vitest";
import JSZip from "jszip";
import { parseConversation } from "../../src/extraction/file-parser";
import { buildRepository } from "../../src/extraction/repository-builder";
import { archiveFileName, generateZip } from "../../src/extraction/zip-generator";
import { buildReport } from "../../src/extraction/report";
import { assistant, code, fileBlock, statusBlock, treeBlock, user } from "../helpers";

function build(messages: Parameters<typeof parseConversation>[0], opts = {}) {
  return buildRepository(parseConversation(messages), opts);
}

const TREE = treeBlock([
  "MyProject/",
  "├── README.md",
  "├── package.json",
  "└── src/",
  "    ├── main.ts",
  "    └── components/",
  "        └── Header.tsx",
]);

describe("repository reconstruction", () => {
  it("recreates nested directories with exact filenames and contents", () => {
    const repo = build([
      assistant(
        code(TREE),
        code(fileBlock("README.md", "Markdown", "# MyProject")),
        code(fileBlock("package.json", "JSON", "{}")),
        code(fileBlock("src/main.ts", "TypeScript", "import './components/Header';")),
        code(fileBlock("src/components/Header.tsx", "TypeScript", "export const Header = () => null;")),
        code(statusBlock({ PROJECT: "MyProject", STATE: "COMPLETE", FILES_REMAINING: "none" })),
      ),
    ], { requireGitHubBaseline: false });
    expect(repo.projectName).toBe("MyProject");
    expect(repo.overall).toBe("complete");
    expect(repo.files.map((f) => f.path)).toEqual(["package.json", "README.md", "src/components/Header.tsx", "src/main.ts"]);
    expect(repo.files.every((f) => f.status === "extracted" && f.includedInZip)).toBe(true);
    expect(repo.files.find((f) => f.path === "src/components/Header.tsx")!.content).toBe("export const Header = () => null;\n");
    expect(repo.stats).toMatchObject({ filesDiscovered: 4, filesExtracted: 4, incomplete: 0, conflicting: 0, notFound: 0 });
  });

  it("counts identical duplicates without reporting a conflict", () => {
    const repo = build([assistant(code(fileBlock("a.ts", "TypeScript", "1"))), assistant(code(fileBlock("a.ts", "TypeScript", "1")))]);
    expect(repo.files[0]!.status).toBe("extracted");
    expect(repo.stats.duplicates).toBe(1);
  });

  it("treats a later complete version as an update by default, and as a conflict with other strategies", () => {
    const msgs = [
      assistant(code(fileBlock("src/app.ts", "TypeScript", "v1"))),
      user("/remove-bugs"),
      assistant(code(fileBlock("src/app.ts", "TypeScript", "v2"))),
    ];
    const latest = build(msgs, { requireGitHubBaseline: false });
    expect(latest.files[0]!.status).toBe("extracted");
    expect(latest.files[0]!.content).toBe("v2\n");
    expect(latest.files[0]!.notes.join(" ")).toMatch(/Updated: 2 different complete versions .*latest version is used/);
    expect(latest.overall).toBe("complete");

    const earliest = build(msgs, { duplicateStrategy: "earliest" });
    expect(earliest.files[0]!.status).toBe("conflicting");
    expect(earliest.files[0]!.content).toBe("v1\n");
    expect(earliest.overall).toBe("warnings");

    const keepAll = build(msgs, { duplicateStrategy: "keep-all" });
    expect(keepAll.files.map((f) => [f.path, f.content])).toEqual([
      ["src/app.conflict-2.ts", "v1\n"],
      ["src/app.ts", "v2\n"],
    ]);
  });

  it("never lets an incomplete version replace a complete one", () => {
    const cut = "<<<DEEPMIND:FILE:START>>>\nPATH: a.ts\nTYPE: TypeScript\n<<<DEEPMIND:CONTENT:START>>>\nnew but cut";
    const repo = build([assistant(code(fileBlock("a.ts", "TypeScript", "complete"))), assistant(code(cut))]);
    expect(repo.files[0]!.status).toBe("extracted");
    expect(repo.files[0]!.content).toBe("complete\n");
    expect(repo.files[0]!.notes.join(" ")).toMatch(/later incomplete version/);
  });

  it("reports incomplete-only files and excludes them unless enabled", () => {
    const cut = "<<<DEEPMIND:FILE:START>>>\nPATH: a.ts\nTYPE: TypeScript\n<<<DEEPMIND:CONTENT:START>>>\npartial";
    const repo = build([assistant(code(cut))]);
    expect(repo.files[0]!.status).toBe("incomplete");
    expect(repo.files[0]!.includedInZip).toBe(false);
    expect(repo.overall).toBe("warnings");
    const incl = build([assistant(code(cut))], { includeIncomplete: true });
    expect(incl.files[0]!.includedInZip).toBe(true);
  });

  it("supersedes an earlier cut-off version with a later complete re-output", () => {
    const cut = "<<<DEEPMIND:FILE:START>>>\nPATH: a.ts\nTYPE: TypeScript\n<<<DEEPMIND:CONTENT:START>>>\npartial";
    const repo = build([assistant(code(cut)), user("/continue"), assistant(code(fileBlock("a.ts", "TypeScript", "full")))]);
    expect(repo.files[0]!.status).toBe("extracted");
    expect(repo.files[0]!.content).toBe("full\n");
  });

  it("joins chunks in order and flags missing chunks", () => {
    const ok = build([
      assistant(code(fileBlock("big.txt", "Text", "a", ["CHUNK: 1/3"])), code(fileBlock("big.txt", "Text", "b", ["CHUNK: 2/3"]))),
      assistant(code(fileBlock("big.txt", "Text", "c", ["CHUNK: 3/3"]))),
    ]);
    expect(ok.files[0]!.status).toBe("extracted");
    expect(ok.files[0]!.content).toBe("a\nb\nc\n");
    const missing = build([assistant(code(fileBlock("big.txt", "Text", "a", ["CHUNK: 1/3"])))]);
    expect(missing.files[0]!.status).toBe("incomplete");
    expect(missing.files[0]!.notes.join(" ")).toMatch(/Only 1 of 3 chunks/);
  });

  it("rejects path traversal and absolute paths, never including them", () => {
    const repo = build([
      assistant(
        code(fileBlock("../../evil.sh", "Shell", "rm -rf ~")),
        code(fileBlock("/etc/passwd", "Text", "x")),
        code(fileBlock("ok.txt", "Text", "fine")),
      ),
    ]);
    const evil = repo.files.find((f) => f.path === "../../evil.sh")!;
    expect(evil.status).toBe("unsupported");
    expect(evil.includedInZip).toBe(false);
    expect(evil.notes[0]).toMatch(/traversal/);
    expect(repo.stats.rejectedPaths).toBe(2);
    expect(repo.files.filter((f) => f.includedInZip).map((f) => f.path)).toEqual(["ok.txt"]);
    expect(repo.overall).toBe("warnings");
  });

  it("validates tree information: missing files and files not in the tree", () => {
    const repo = build([
      assistant(code(TREE), code(fileBlock("README.md", "Markdown", "# x")), code(fileBlock("extra.txt", "Text", "y"))),
    ]);
    const nf = repo.files.filter((f) => f.status === "not-found").map((f) => f.path);
    expect(nf).toEqual(["package.json", "src/components/Header.tsx", "src/main.ts"]);
    expect(repo.files.find((f) => f.path === "extra.txt")!.notes.join(" ")).toMatch(/Not listed/);
    expect(repo.overall).toBe("warnings");
  });

  it("strips an accidental project-folder prefix", () => {
    const repo = build([assistant(code(TREE), code(fileBlock("MyProject/README.md", "Markdown", "# x")))]);
    expect(repo.files.some((f) => f.path === "README.md" && f.status === "extracted")).toBe(true);
  });

  it("marks file/directory collisions and binary types without base64 as unsupported", () => {
    const repo = build([
      assistant(
        code(fileBlock("src", "Text", "i am a file")),
        code(fileBlock("src/a.ts", "TypeScript", "1")),
        code(fileBlock("logo.png", "PNG", "not base64 binary")),
        code(fileBlock("icon.png", "PNG", "iVBORw0KGgo=", ["ENCODING: base64"])),
      ),
    ]);
    expect(repo.files.find((f) => f.path === "src")!.status).toBe("unsupported");
    expect(repo.files.find((f) => f.path === "logo.png")!.status).toBe("unsupported");
    const icon = repo.files.find((f) => f.path === "icon.png")!;
    expect(icon.status).toBe("extracted");
    expect(icon.size).toBe(8);
  });

  it("reports STATE: CONTINUE as a warning", () => {
    const repo = build([assistant(code(fileBlock("a.ts", "TypeScript", "1")), code(statusBlock({ PROJECT: "X", STATE: "CONTINUE", FILES_REMAINING: "b.ts" })))]);
    expect(repo.overall).toBe("warnings");
    expect(repo.issues.join(" ")).toMatch(/STATE: CONTINUE.*b\.ts/);
  });

  it("uses legacy files only when no protocol block exists for that path", () => {
    const repo = build([
      assistant({ kind: "text", text: "src/a.ts" }, code("legacy a", "ts"), { kind: "text", text: "src/b.ts" }, code("legacy b", "ts")),
      assistant(code(fileBlock("src/a.ts", "TypeScript", "protocol a"))),
    ]);
    expect(repo.files.find((f) => f.path === "src/a.ts")!.content).toBe("protocol a\n");
    const b = repo.files.find((f) => f.path === "src/b.ts")!;
    expect(b.source).toBe("legacy");
    expect(b.content).toBe("legacy b\n");
    const noLegacy = build([assistant({ kind: "text", text: "src/b.ts" }, code("legacy b", "ts"))], { legacyParsing: false });
    expect(noLegacy.files).toHaveLength(0);
    expect(noLegacy.overall).toBe("empty");
  });
});

describe("ZIP generation", () => {
  it("produces a valid archive with the directory structure and every extracted file", async () => {
    const repo = build([
      assistant(
        code(TREE),
        code(fileBlock("README.md", "Markdown", "# MyProject")),
        code(fileBlock("package.json", "JSON", "{}")),
        code(fileBlock("src/main.ts", "TypeScript", "main")),
        code(fileBlock("src/components/Header.tsx", "TypeScript", "header")),
        code(fileBlock("icon.png", "PNG", "iVBORw0KGgo=", ["ENCODING: base64"])),
        code(fileBlock("../escape.txt", "Text", "nope")),
      ),
    ]);
    const out = await generateZip(repo);
    expect(out.fileName).toBe("MyProject.zip");
    expect(out.fileCount).toBe(5);
    const zip = await JSZip.loadAsync(out.data);
    const names = Object.keys(zip.files).filter((n) => !zip.files[n]!.dir).sort();
    expect(names).toEqual([
      "MyProject/README.md",
      "MyProject/icon.png",
      "MyProject/package.json",
      "MyProject/src/components/Header.tsx",
      "MyProject/src/main.ts",
    ]);
    expect(await zip.file("MyProject/src/components/Header.tsx")!.async("string")).toBe("header\n");
    const png = await zip.file("MyProject/icon.png")!.async("uint8array");
    expect(Array.from(png.slice(0, 4))).toEqual([0x89, 0x50, 0x4e, 0x47]);
    expect(names.some((n) => n.includes(".."))).toBe(false);
  });

  it("uses sensible archive names", async () => {
    expect(archiveFileName("MyProject")).toBe("MyProject.zip");
    const repo = build([assistant(code(fileBlock("a.txt", "Text", "x")), code(statusBlock({ PROJECT: "my cool/app!!", STATE: "COMPLETE" })))]);
    expect(repo.projectName).toBe("my-cool-app");
    const unnamed = build([assistant(code(fileBlock("a.txt", "Text", "x")))]);
    expect((await generateZip(unnamed)).fileName).toBe("ExtractedRepository.zip");
  });

  it("refuses to write a path that fails re-validation", async () => {
    const repo = build([assistant(code(fileBlock("a.txt", "Text", "x")))]);
    repo.files[0]!.path = "../a.txt";
    await expect(generateZip(repo)).rejects.toThrow(/unsafe path/);
  });

  it("builds a readable report", () => {
    const repo = build([assistant(code(fileBlock("a.txt", "Text", "x")), code(fileBlock("../b", "Text", "y")))]);
    const report = buildReport(repo, new Date("2026-01-01T00:00:00Z"));
    expect(report).toMatch(/EXTRACTION COMPLETED WITH WARNINGS/);
    expect(report).toMatch(/Rejected unsafe paths \| 1/);
    expect(report).toMatch(/`a\.txt` \| Successfully extracted/);
  });
});

describe("GitHub repository baseline", () => {
  const files = (paths: string[]) =>
    assistant(...paths.map((p) => code(fileBlock(p, "Text", `content of ${p}`))), code(statusBlock({ STATE: "COMPLETE", FILES_REMAINING: "none" })));

  it("is complete only with README, LICENSE and .gitignore", () => {
    const partial = build([files(["index.html"])]);
    expect(partial.overall).toBe("warnings");
    expect(partial.issues.join("\n")).toMatch(/Missing standard GitHub repository files: README\.md, LICENSE, \.gitignore/);
    expect(partial.baseline.filter((b) => b.required).map((b) => b.present)).toEqual([false, false, false]);

    const full = build([files(["index.html", "README.md", "LICENSE", ".gitignore"])]);
    expect(full.overall).toBe("complete");
    expect(full.issues.some((i) => i.includes("Missing standard"))).toBe(false);
  });

  it("recognises common variants and recommended files", () => {
    const repo = build([
      files([
        "readme.md",
        "LICENSE.txt",
        ".gitignore",
        "CHANGELOG.md",
        ".github/CONTRIBUTING.md",
        "SECURITY.md",
        ".editorconfig",
        ".gitattributes",
        ".github/workflows/ci.yml",
        ".github/ISSUE_TEMPLATE/bug_report.md",
        ".github/pull_request_template.md",
      ]),
    ]);
    expect(repo.overall).toBe("complete");
    expect(repo.baseline.every((b) => b.present)).toBe(true);
    expect(repo.baseline.find((b) => b.id === "license")!.matched).toBe("LICENSE.txt");
  });

  it("does not count files nested in sub-folders as the root README / LICENSE", () => {
    const repo = build([files(["docs/README.md", "src/LICENSE", ".gitignore"])]);
    expect(repo.baseline.find((b) => b.id === "readme")!.present).toBe(false);
    expect(repo.baseline.find((b) => b.id === "license")!.present).toBe(false);
  });

  it("lists the checklist in the report", () => {
    const report = buildReport(build([files(["index.html", "README.md"])]));
    expect(report).toContain("## GitHub repository checklist");
    expect(report).toMatch(/\| LICENSE \| yes \| \*\*no\*\* \|/);
  });
});
