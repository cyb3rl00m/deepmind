import { describe, expect, it } from "vitest";
import { parseTree, renderTree, treeFilePaths } from "../../src/extraction/tree-parser";
import { suffixPath, validatePath } from "../../src/extraction/file-validator";
import { extractPathCandidate, parseLegacyFiles } from "../../src/extraction/legacy-parser";
import { assistant, code, text } from "../helpers";

describe("tree parser", () => {
  it("parses a box-drawing tree with a root folder", () => {
    const t = parseTree(
      [
        "MyProject/",
        "├── package.json",
        "├── README.md",
        "├── src/",
        "│   ├── main.ts",
        "│   ├── components/",
        "│   │   ├── Header.tsx",
        "│   │   └── Footer.tsx",
        "│   └── styles/",
        "│       └── main.css",
        "└── public/",
        "    └── logo.svg",
      ].join("\n"),
    );
    expect(t.projectName).toBe("MyProject");
    expect(treeFilePaths(t)).toEqual([
      "package.json",
      "README.md",
      "src/main.ts",
      "src/components/Header.tsx",
      "src/components/Footer.tsx",
      "src/styles/main.css",
      "public/logo.svg",
    ]);
    expect(t.entries.find((e) => e.path === "src")?.isDir).toBe(true);
  });

  it("parses ASCII trees, strips annotations and infers directories from children", () => {
    const t = parseTree(["app", "|-- main.py   # entry point", "|-- lib", "|   `-- util.py", "`-- requirements.txt"].join("\n"));
    expect(t.projectName).toBeUndefined();
    expect(treeFilePaths(t)).toEqual(["app/main.py", "app/lib/util.py", "app/requirements.txt"]);
  });

  it("parses plain indentation", () => {
    const t = parseTree(["proj/", "  a.txt", "  dir/", "    b.txt"].join("\n"));
    expect(t.projectName).toBe("proj");
    expect(treeFilePaths(t)).toEqual(["a.txt", "dir/b.txt"]);
  });

  it("renders paths back into a tree", () => {
    const out = renderTree(["b.txt", "src/a.ts", "src/lib/c.ts"], "P");
    expect(out).toBe(["P/", "├── src/", "│   ├── lib/", "│   │   └── c.ts", "│   └── a.ts", "└── b.txt"].join("\n"));
  });
});

describe("path validation", () => {
  it("accepts and normalises safe relative paths", () => {
    expect(validatePath("src/main.ts")).toEqual({ ok: true, path: "src/main.ts" });
    expect(validatePath("./src//main.ts")).toEqual({ ok: true, path: "src/main.ts" });
    expect(validatePath("`.github/workflows/ci.yml`")).toEqual({ ok: true, path: ".github/workflows/ci.yml" });
    expect(validatePath("src/./a.ts")).toEqual({ ok: true, path: "src/a.ts" });
  });

  it.each([
    ["../etc/passwd", /traversal/],
    ["src/../../x", /traversal/],
    ["/etc/passwd", /Absolute/],
    ["C:/Windows/x", /drive/],
    ["~/x", /Home/],
    ["src\\main.ts", /backslash/],
    ["a/b:c.ts", /invalid/],
    ["con.txt", /reserved/],
    ["dir/", /directory/],
    ["", /empty/],
    ["a\u0000b", /control/],
    ["name. ", /dot or space|empty/],
  ])("rejects %j", (input, reason) => {
    const r = validatePath(input);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.reason).toMatch(reason);
  });

  it("builds conflict suffix paths", () => {
    expect(suffixPath("src/app.ts", "conflict-2")).toBe("src/app.conflict-2.ts");
    expect(suffixPath("Dockerfile", "conflict-2")).toBe("Dockerfile.conflict-2");
  });
});

describe("legacy parser", () => {
  it("extracts path candidates from labels", () => {
    expect(extractPathCandidate("### src/main.ts")).toBe("src/main.ts");
    expect(extractPathCandidate("**`package.json`**")).toBe("package.json");
    expect(extractPathCandidate("File: app/models/user.py")).toBe("app/models/user.py");
    expect(extractPathCandidate("src/app.ts (updated)")).toBe("src/app.ts");
    expect(extractPathCandidate("Install Node.js:")).toBeNull();
    expect(extractPathCandidate("Node.js")).toBeNull();
    expect(extractPathCandidate("Run the following")).toBeNull();
  });

  it("detects heading + code block and comment headers", () => {
    const files = parseLegacyFiles([
      assistant(text("Here you go.\nsrc/index.js"), code("console.log(1);", "javascript"), text("And:"), code("// lib/util.ts\nexport {}", "ts"), text("Run it:"), code("npm start", "bash")),
    ]);
    expect(files.map((f) => f.rawPath)).toEqual(["src/index.js", "lib/util.ts"]);
    expect(files[0]!.content).toBe("console.log(1);\n");
    expect(files[0]!.source).toBe("legacy");
  });
});
