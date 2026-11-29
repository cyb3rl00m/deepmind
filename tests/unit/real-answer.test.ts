import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { parseConversation } from "../../src/extraction/file-parser";
import { buildRepository } from "../../src/extraction/repository-builder";
import { markdownToSegments, pastedAnswerToMessage } from "../../src/extraction/pasted-answer";

const fixture = (name: string) => readFileSync(path.join(__dirname, "../fixtures", name), "utf8");

describe("real ChatGPT answer 1 (Neon Dodge, single file)", () => {
  const md = fixture("chatgpt-neon-dodge-answer.md");

  it("rendered as code blocks: extracts index.html exactly and flags the missing GitHub files", () => {
    const repo = buildRepository(parseConversation([{ key: "a-1", role: "assistant", segments: markdownToSegments(md), textLength: md.length }]));
    expect(repo.projectName).toBe("Neon-Dodge");
    expect(repo.files.map((f) => [f.path, f.status])).toEqual([["index.html", "extracted"]]);
    const html = repo.files[0]!.content;
    expect(html.startsWith("<!DOCTYPE html>\n")).toBe(true);
    expect(html.trimEnd().endsWith("</html>")).toBe(true);
    expect(html).toContain('const HIGH_SCORE_KEY = "neon-dodge-high-score-v1";');
    expect(repo.overall).toBe("warnings");
    expect(repo.issues.join("\n")).toMatch(/Missing standard GitHub repository files: README\.md, LICENSE, \.gitignore/);
  });

  it("pasted: gives the same file", () => {
    const repo = buildRepository(parseConversation([pastedAnswerToMessage(md)]));
    expect(repo.files.map((f) => f.path)).toEqual(["index.html"]);
  });
});

describe("real ChatGPT answer 2 (Neon Dodge repository with broken fences)", () => {
  const md = fixture("chatgpt-neon-dodge-repo-answer.md");

  it("pasted: rebuilds all 20 files exactly, using the corrected README and CONTRIBUTING", () => {
    const repo = buildRepository(parseConversation([pastedAnswerToMessage(md)]));
    expect(repo.projectName).toBe("Neon-Dodge");
    expect(repo.files).toHaveLength(20);
    expect(repo.files.every((f) => f.status === "extracted" && f.includedInZip)).toBe(true);
    expect(repo.baseline.every((b) => b.present)).toBe(true);
    expect(repo.overall).toBe("complete");
    const readme = repo.files.find((f) => f.path === "README.md")!;
    expect(readme.content).toContain("```bash\ncd Neon-Dodge\n```");
    expect(readme.content).not.toContain("YOUR_ACCOUNT");
    expect(readme.notes.join(" ")).toMatch(/Updated: 2 different complete versions/);
    const html = repo.files.find((f) => f.path === "index.html")!.content;
    expect(html.startsWith("<!DOCTYPE html>\n")).toBe(true);
    expect(html.trimEnd().endsWith("</html>")).toBe(true);
    expect(repo.files.find((f) => f.path === "tests/game.test.js")!.content).toContain("test('score formatting is padded and rejects invalid values'");
  });

  it("rendered with its broken fences: files outside code blocks are flagged, pointing to the import", () => {
    const repo = buildRepository(parseConversation([{ key: "a", role: "assistant", segments: markdownToSegments(md), textLength: md.length }]));
    expect(repo.issues.join("\n")).toMatch(/Import a copied answer/);
  });
});

describe("markdownToSegments", () => {
  it("handles tildes, info strings and longer closing fences", () => {
    expect(markdownToSegments("a\n~~~py\nx = 1\n~~~\nb\n````deepmind\n```\ninner\n```\n`````\nc")).toEqual([
      { kind: "text", text: "a" },
      { kind: "code", text: "x = 1", lang: "py" },
      { kind: "text", text: "b" },
      { kind: "code", text: "```\ninner\n```", lang: "deepmind" },
      { kind: "text", text: "c" },
    ]);
  });
});
