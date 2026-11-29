#!/usr/bin/env node
/**
 * DeepMind build script.
 *
 * Bundles the three extension entry points (background, content script,
 * dashboard) as classic IIFE scripts with esbuild — Firefox content scripts
 * cannot be ES modules — and copies static assets into dist/.
 *
 * Usage:
 *   node scripts/build.mjs          production build (readable, no source maps)
 *   node scripts/build.mjs --dev    development build (inline source maps)
 */
import { build } from "esbuild";
import { cp, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { jszipSourcePlugin } from "./esbuild-plugins.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const dist = path.join(root, "dist");
const dev = process.argv.includes("--dev");

const pkg = JSON.parse(await readFile(path.join(root, "package.json"), "utf8"));

const jszipPlugin = jszipSourcePlugin(root);

const entries = [
  { in: "src/background/background.ts", out: "background/background.js" },
  { in: "src/content/content.ts", out: "content/content.js" },
  { in: "src/dashboard/dashboard.ts", out: "dashboard/dashboard.js" },
];

async function main() {
  const started = Date.now();
  await rm(dist, { recursive: true, force: true });
  await mkdir(dist, { recursive: true });

  for (const entry of entries) {
    await build({
      entryPoints: [path.join(root, entry.in)],
      outfile: path.join(dist, entry.out),
      bundle: true,
      format: "iife",
      platform: "browser",
      target: ["firefox140"],
      sourcemap: dev ? "inline" : false,
      minify: false,
      legalComments: "inline",
      charset: "utf8",
      define: {
        __DEEPMIND_VERSION__: JSON.stringify(pkg.version),
        __DEEPMIND_DEV__: JSON.stringify(dev),
      },
      logLevel: "warning",
      plugins: [jszipPlugin],
    });
  }

  // Manifest: keep version in sync with package.json.
  const manifest = JSON.parse(await readFile(path.join(root, "public/manifest.json"), "utf8"));
  manifest.version = pkg.version;
  await writeFile(path.join(dist, "manifest.json"), JSON.stringify(manifest, null, 2) + "\n");

  // Static assets.
  await cp(path.join(root, "public/icons"), path.join(dist, "icons"), { recursive: true });
  await mkdir(path.join(dist, "dashboard"), { recursive: true });
  await cp(path.join(root, "src/dashboard/dashboard.html"), path.join(dist, "dashboard/dashboard.html"));
  await cp(path.join(root, "src/dashboard/dashboard.css"), path.join(dist, "dashboard/dashboard.css"));
  await mkdir(path.join(dist, "prompts"), { recursive: true });
  await cp(path.join(root, "src/prompts/github-mode.md"), path.join(dist, "prompts/github-mode.md"));
  if (existsSync(path.join(root, "LICENSE"))) {
    await cp(path.join(root, "LICENSE"), path.join(dist, "LICENSE"));
  }

  console.log(`DeepMind ${pkg.version} built into dist/ (${dev ? "development" : "production"}) in ${Date.now() - started} ms`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
