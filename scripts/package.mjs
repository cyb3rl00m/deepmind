#!/usr/bin/env node
/**
 * Packages dist/ into a distributable Firefox extension archive.
 *
 * Produces:
 *   artifacts/deepmind-<version>.xpi   (unsigned; install via about:debugging,
 *                                       or sign through AMO for permanent use)
 *   artifacts/deepmind-<version>.zip   (identical bytes, for AMO upload)
 *   artifacts/deepmind-<version>-source.zip (source code bundle for AMO review)
 *
 * The manifest must sit at the archive root, which is what Firefox requires.
 */
import JSZip from "jszip";
import { readFile, readdir, mkdir, writeFile, stat } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const dist = path.join(root, "dist");
const artifacts = path.join(root, "artifacts");
const pkg = JSON.parse(await readFile(path.join(root, "package.json"), "utf8"));

async function walk(dir, prefix = "", skip = () => false) {
  const out = [];
  for (const e of await readdir(dir, { withFileTypes: true })) {
    const rel = prefix ? `${prefix}/${e.name}` : e.name;
    if (skip(rel, e)) continue;
    if (e.isDirectory()) out.push(...(await walk(path.join(dir, e.name), rel, skip)));
    else out.push(rel);
  }
  return out.sort();
}

async function zipFiles(baseDir, files) {
  const zip = new JSZip();
  // Fixed timestamp => reproducible archives.
  const date = new Date("2026-01-01T00:00:00Z");
  for (const rel of files) {
    zip.file(rel, await readFile(path.join(baseDir, rel)), { date, createFolders: false });
  }
  return zip.generateAsync({ type: "nodebuffer", compression: "DEFLATE", compressionOptions: { level: 9 } });
}

try {
  await stat(path.join(dist, "manifest.json"));
} catch {
  console.error("dist/manifest.json not found. Run `npm run build` first.");
  process.exit(1);
}

await mkdir(artifacts, { recursive: true });
const distFiles = await walk(dist);
const ext = await zipFiles(dist, distFiles);
const base = `deepmind-${pkg.version}`;
await writeFile(path.join(artifacts, `${base}.xpi`), ext);
await writeFile(path.join(artifacts, `${base}.zip`), ext);

const sourceSkip = (rel) =>
  /^(node_modules|dist|artifacts|\.git|coverage)(\/|$)/.test(rel) || rel.endsWith(".DS_Store");
const srcFiles = await walk(root, "", sourceSkip);
const src = await zipFiles(root, srcFiles);
await writeFile(path.join(artifacts, `${base}-source.zip`), src);

console.log(`Packaged ${distFiles.length} files:`);
console.log(`  artifacts/${base}.xpi  (${ext.length} bytes)`);
console.log(`  artifacts/${base}.zip  (${ext.length} bytes)`);
console.log(`  artifacts/${base}-source.zip  (${src.length} bytes, ${srcFiles.length} files)`);
