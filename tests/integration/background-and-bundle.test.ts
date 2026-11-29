import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { build } from "esbuild";
import { mkdtempSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import JSZip from "jszip";
// @ts-expect-error — plain ESM helper shared with the build script
import { jszipSourcePlugin } from "../../scripts/esbuild-plugins.mjs";

const root = path.resolve(__dirname, "../..");

describe("background tab verification", () => {
  const tabs: Record<number, { id: number; url?: string; title: string }> = {
    1: { id: 1, url: "https://chat.deepseek.com/a/chat/s/x", title: "DeepSeek" },
    2: { id: 2, url: "https://example.com/", title: "Example" },
    3: { id: 3, title: "No URL visible" },
    4: { id: 4, url: "https://chatgpt.com/c/abc", title: "ChatGPT" },
    5: { id: 5, url: "https://chat.openai.com/", title: "ChatGPT" },
  };
  let granted = true;

  beforeAll(() => {
    (globalThis as unknown as { browser: unknown }).browser = {
      tabs: {
        get: async (id: number) => {
          const t = tabs[id];
          if (!t) throw new Error(`Invalid tab ID: ${id}`);
          return t;
        },
      },
      permissions: { contains: async () => granted },
    };
  });
  afterAll(() => {
    delete (globalThis as { browser?: unknown }).browser;
  });

  it("declares exactly the supported sites in the manifest", async () => {
    const { URL_PATTERNS } = await import("../../src/integrations/sites/registry");
    const { readFileSync } = await import("node:fs");
    const manifest = JSON.parse(readFileSync(path.join(root, "public/manifest.json"), "utf8"));
    expect([...manifest.host_permissions].sort()).toEqual([...URL_PATTERNS].sort());
    expect([...manifest.content_scripts[0].matches].sort()).toEqual([...URL_PATTERNS].sort());
  });

  it("accepts DeepSeek and ChatGPT tabs and rejects other sites, closed tabs and missing permission", async () => {
    const { verifyChatTab } = await import("../../src/background/tab-registry");
    await expect(verifyChatTab(1)).resolves.toMatchObject({ id: 1, site: { id: "deepseek" } });
    await expect(verifyChatTab(4)).resolves.toMatchObject({ id: 4, site: { id: "chatgpt" } });
    await expect(verifyChatTab(5)).resolves.toMatchObject({ id: 5, site: { id: "chatgpt" } });
    await expect(verifyChatTab(2)).rejects.toMatchObject({ code: "WRONG_SITE" });
    await expect(verifyChatTab(99)).rejects.toMatchObject({ code: "TAB_CLOSED" });
    granted = false;
    await expect(verifyChatTab(3)).rejects.toMatchObject({ code: "NO_HOST_PERMISSION" });
  });
});

describe("browser bundle of the ZIP pipeline (JSZip sources + safe shims)", () => {
  let dir: string;
  beforeAll(() => {
    dir = mkdtempSync(path.join(os.tmpdir(), "deepmind-bundle-"));
  });
  afterAll(() => rmSync(dir, { recursive: true, force: true }));

  it("bundles without eval and produces a valid ZIP", async () => {
    const outfile = path.join(dir, "zip-entry.mjs");
    await build({
      stdin: {
        contents: `
          export { parseConversation } from "./src/extraction/file-parser";
          export { buildRepository } from "./src/extraction/repository-builder";
          export { generateZip } from "./src/extraction/zip-generator";
        `,
        resolveDir: root,
        loader: "ts",
      },
      bundle: true,
      format: "esm",
      platform: "browser",
      outfile,
      plugins: [jszipSourcePlugin(root)],
      logLevel: "silent",
    });
    const { readFileSync } = await import("node:fs");
    const code = readFileSync(outfile, "utf8");
    expect(code).not.toMatch(/new Function\(|\beval\(/);
    const mod = await import(pathToFileURL(outfile).href);
    const block = ["<<<DEEPMIND:FILE:START>>>", "PATH: src/a.ts", "TYPE: TypeScript", "<<<DEEPMIND:CONTENT:START>>>", "export {};", "<<<DEEPMIND:CONTENT:END>>>", "<<<DEEPMIND:FILE:END>>>"].join("\n");
    const repo = mod.buildRepository(mod.parseConversation([{ key: "k", role: "assistant", segments: [{ kind: "code", text: block }], textLength: block.length }]));
    const out = await mod.generateZip(repo);
    const zip = await JSZip.loadAsync(out.data);
    expect(await zip.file("ExtractedRepository/src/a.ts")!.async("string")).toBe("export {};\n");
  });
});
