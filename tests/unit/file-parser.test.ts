import { describe, expect, it } from "vitest";
import { detectMarker, parseConversation, summarizeParse } from "../../src/extraction/file-parser";
import { assistant, code, fileBlock, statusBlock, text, treeBlock, user } from "../helpers";

describe("file parser", () => {
  it("parses a valid file block", () => {
    const r = parseConversation([assistant(code(fileBlock("src/main.ts", "TypeScript", 'console.log("Hello World");')))]);
    expect(r.files).toHaveLength(1);
    const f = r.files[0]!;
    expect(f.rawPath).toBe("src/main.ts");
    expect(f.type).toBe("TypeScript");
    expect(f.complete).toBe(true);
    expect(f.content).toBe('console.log("Hello World");\n');
    expect(f.problems).toEqual([]);
  });

  it("parses multiple files, a tree and a status block in one message", () => {
    const r = parseConversation([
      assistant(
        text("Here is the project."),
        code(treeBlock(["MyProject/", "├── package.json", "└── src/", "    └── main.ts"])),
        code(fileBlock("package.json", "JSON", '{\n  "name": "my-project",\n  "version": "1.0.0"\n}')),
        code(fileBlock("src/main.ts", "TypeScript", "export const x = 1;")),
        code(statusBlock({ PROJECT: "MyProject", STATE: "COMPLETE", FILES_REMAINING: "none" })),
      ),
    ]);
    expect(r.files.map((f) => f.rawPath)).toEqual(["package.json", "src/main.ts"]);
    expect(r.files[0]!.content).toBe('{\n  "name": "my-project",\n  "version": "1.0.0"\n}\n');
    expect(r.trees).toHaveLength(1);
    expect(r.trees[0]!.complete).toBe(true);
    expect(r.statuses[0]!.fields).toMatchObject({ PROJECT: "MyProject", STATE: "COMPLETE" });
    expect(r.issues).toEqual([]);
  });

  it("preserves multiline source code exactly, including blank lines and indentation", () => {
    const src = "def f(x):\n    if x:\n\n        return 1\n\treturn 2\n\n";
    const r = parseConversation([assistant(code(fileBlock("a.py", "Python", src.slice(0, -1))))]);
    expect(r.files[0]!.content).toBe(src);
  });

  it("handles empty files", () => {
    const r = parseConversation([assistant(code(fileBlock("src/__init__.py", "Python", "")))]);
    expect(r.files[0]!.complete).toBe(true);
    expect(r.files[0]!.content).toBe("");
  });

  it("handles unusual file extensions and extensionless names", () => {
    const r = parseConversation([
      assistant(
        code(fileBlock("config/app.config.local.toml", "TOML", "a = 1")),
        code(fileBlock("Dockerfile", "Dockerfile", "FROM node:22")),
        code(fileBlock(".github/workflows/ci.yml", "YAML", "on: push")),
        code(fileBlock("weird.name.with.dots.zz9", "Text", "x")),
      ),
    ]);
    expect(r.files.map((f) => f.rawPath)).toEqual([
      "config/app.config.local.toml",
      "Dockerfile",
      ".github/workflows/ci.yml",
      "weird.name.with.dots.zz9",
    ]);
    expect(r.files.every((f) => f.complete)).toBe(true);
  });

  it("keeps Markdown, HTML and JSON content containing fences and angle brackets verbatim", () => {
    const md = "# Title\n\n```bash\nnpm install\n```\n\n<div>html</div>\n> quote";
    const r = parseConversation([assistant(code(fileBlock("README.md", "Markdown", md)))]);
    expect(r.files[0]!.content).toBe(`${md}\n`);
  });

  it("detects a missing CONTENT:END marker at the end of a message", () => {
    const block = ["<<<DEEPMIND:FILE:START>>>", "PATH: src/big.ts", "TYPE: TypeScript", "<<<DEEPMIND:CONTENT:START>>>", "line 1", "line 2"].join("\n");
    const r = parseConversation([assistant(code(block))]);
    expect(r.files).toHaveLength(1);
    expect(r.files[0]!.complete).toBe(false);
    expect(r.files[0]!.problems.join(" ")).toMatch(/not found/);
    expect(r.issues.some((i) => i.severity === "error")).toBe(true);
  });

  it("marks a file incomplete when its code block ends before CONTENT:END (cut off / broken fence)", () => {
    const part1 = ["<<<DEEPMIND:FILE:START>>>", "PATH: a.ts", "TYPE: TypeScript", "<<<DEEPMIND:CONTENT:START>>>", "const a = 1;"].join("\n");
    const r = parseConversation([assistant(code(part1), text("some prose"), code("const b = 2;\n<<<DEEPMIND:CONTENT:END>>>\n<<<DEEPMIND:FILE:END>>>"))]);
    expect(r.files[0]!.complete).toBe(false);
    expect(r.files[0]!.problems.join(" ")).toMatch(/code block ended/);
  });

  it("detects a missing FILE:END marker but keeps complete content", () => {
    const block = ["<<<DEEPMIND:FILE:START>>>", "PATH: a.txt", "TYPE: Text", "<<<DEEPMIND:CONTENT:START>>>", "hi", "<<<DEEPMIND:CONTENT:END>>>"].join("\n");
    const r = parseConversation([assistant(code(block))]);
    expect(r.files[0]!.complete).toBe(true);
    expect(r.files[0]!.notes.join(" ")).toMatch(/FILE:END/);
  });

  it("treats a new FILE:START before CONTENT:END as an incomplete previous file", () => {
    const block = [
      "<<<DEEPMIND:FILE:START>>>", "PATH: a.ts", "TYPE: TypeScript", "<<<DEEPMIND:CONTENT:START>>>", "x",
      "<<<DEEPMIND:FILE:START>>>", "PATH: b.ts", "TYPE: TypeScript", "<<<DEEPMIND:CONTENT:START>>>", "y", "<<<DEEPMIND:CONTENT:END>>>", "<<<DEEPMIND:FILE:END>>>",
    ].join("\n");
    const r = parseConversation([assistant(code(block))]);
    expect(r.files.map((f) => [f.rawPath, f.complete])).toEqual([["a.ts", false], ["b.ts", true]]);
  });

  it("reports a file without PATH as incomplete/invalid", () => {
    const block = ["<<<DEEPMIND:FILE:START>>>", "TYPE: Text", "<<<DEEPMIND:CONTENT:START>>>", "x", "<<<DEEPMIND:CONTENT:END>>>", "<<<DEEPMIND:FILE:END>>>"].join("\n");
    const r = parseConversation([assistant(code(block))]);
    expect(r.files[0]!.complete).toBe(false);
    expect(r.files[0]!.problems.join(" ")).toMatch(/no PATH/);
  });

  it("handles files across separate assistant messages (tree in one, files in others, chunks across messages)", () => {
    const r = parseConversation([
      assistant(code(treeBlock(["P/", "├── a.ts", "└── big.ts"]))),
      user("/continue"),
      assistant(code(fileBlock("a.ts", "TypeScript", "a")), code(fileBlock("big.ts", "TypeScript", "part1", ["CHUNK: 1/2"]))),
      user("/continue"),
      assistant(code(fileBlock("big.ts", "TypeScript", "part2", ["CHUNK: 2/2"]))),
    ]);
    expect(r.trees).toHaveLength(1);
    expect(r.files.map((f) => `${f.rawPath}:${f.chunk?.index ?? "-"}:${f.messageIndex}`)).toEqual(["a.ts:-:2", "big.ts:1:2", "big.ts:2:4"]);
    // user messages are not parsed
    expect(r.messagesParsed).toBe(3);
  });

  it("uses a single code block between prose markers verbatim", () => {
    const r = parseConversation([
      assistant(
        text("<<<DEEPMIND:FILE:START>>>\nPATH: src/x.ts\nTYPE: TypeScript\n<<<DEEPMIND:CONTENT:START>>>"),
        code("const   x = '*bold*';", "ts"),
        text("<<<DEEPMIND:CONTENT:END>>>\n<<<DEEPMIND:FILE:END>>>"),
      ),
    ]);
    expect(r.files[0]!.complete).toBe(true);
    expect(r.files[0]!.content).toBe("const   x = '*bold*';\n");
    expect(r.files[0]!.fromRenderedText).toBe(false);
  });

  it("flags content taken from rendered prose", () => {
    const r = parseConversation([
      assistant(text("<<<DEEPMIND:FILE:START>>>\nPATH: notes.txt\nTYPE: Text\n<<<DEEPMIND:CONTENT:START>>>\nhello world\n<<<DEEPMIND:CONTENT:END>>>\n<<<DEEPMIND:FILE:END>>>")),
    ]);
    expect(r.files[0]!.complete).toBe(true);
    expect(r.files[0]!.fromRenderedText).toBe(true);
    expect(r.files[0]!.content).toBe("hello world\n");
  });

  it("ignores DeepMind activation messages and unknown markers are reported", () => {
    const r = parseConversation([
      assistant(text("[DEEPMIND GITHUB MODE ACTIVATION]"), code(fileBlock("x.ts", "TypeScript", "1"))),
      assistant(code("<<<DEEPMIND:BOGUS>>>")),
    ]);
    expect(r.files).toHaveLength(0);
    expect(r.issues.some((i) => /Unknown protocol marker/.test(i.message))).toBe(true);
  });

  it("detects markers only when they are alone on a line", () => {
    expect(detectMarker("  <<<DEEPMIND:FILE:START>>>  ")).toBe("FILE:START");
    expect(detectMarker('const s = "<<<DEEPMIND:FILE:START>>>";')).toBeNull();
    expect(detectMarker("<<<DEEPMIND:NOPE:X>>>")).toBe("UNKNOWN");
  });

  it("summarizes live counters", () => {
    const r = parseConversation([
      assistant(
        code(fileBlock("a.ts", "TypeScript", "1")),
        code(fileBlock("a.ts", "TypeScript", "1")),
        code(fileBlock("b.ts", "TypeScript", "x", ["CHUNK: 1/2"])),
        code(fileBlock("b.ts", "TypeScript", "y", ["CHUNK: 2/2"])),
        code("<<<DEEPMIND:FILE:START>>>\nPATH: c.ts\nTYPE: TypeScript\n<<<DEEPMIND:CONTENT:START>>>\ncut"),
      ),
    ]);
    expect(summarizeParse(r)).toEqual({ discovered: 3, parsed: 2, duplicates: 1, incompleteOrInvalid: 1 });
  });
});
