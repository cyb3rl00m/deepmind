#!/usr/bin/env node
/**
 * Verifies the generated dist/ directory: manifest structure, permissions,
 * and that every file referenced by the manifest or the dashboard exists.
 * Exits with code 1 on any failure.
 */
import { readFile, stat, readdir } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const dist = path.join(root, "dist");
const errors = [];
const ok = [];

async function exists(rel) {
  try {
    await stat(path.join(dist, rel));
    return true;
  } catch {
    return false;
  }
}

function check(cond, message) {
  (cond ? ok : errors).push(message);
}

const manifest = JSON.parse(await readFile(path.join(dist, "manifest.json"), "utf8"));
const pkg = JSON.parse(await readFile(path.join(root, "package.json"), "utf8"));

check(manifest.manifest_version === 3, "manifest_version is 3");
check(manifest.version === pkg.version, `version matches package.json (${pkg.version})`);
check(Array.isArray(manifest.background?.scripts) && manifest.background.scripts.length > 0, "background.scripts declared (Firefox event page)");
check(!manifest.background?.service_worker, "no Chrome-only service_worker background");
check(typeof manifest.browser_specific_settings?.gecko?.id === "string", "gecko id present (required for MV3 signing)");
check(
  JSON.stringify(manifest.browser_specific_settings?.gecko?.data_collection_permissions?.required) === '["none"]',
  "data_collection_permissions.required = [\"none\"]",
);

const allowedPerms = new Set(["storage", "scripting", "downloads"]);
for (const p of manifest.permissions ?? []) check(allowedPerms.has(p), `permission "${p}" is in the minimal allowed set`);
// Must match URL_PATTERNS in src/integrations/sites/registry.ts (a test enforces that too).
const allowedHosts = new Set(["https://chat.deepseek.com/*", "https://chatgpt.com/*", "https://chat.openai.com/*"]);
for (const h of manifest.host_permissions ?? []) check(allowedHosts.has(h), `host permission "${h}" is a supported chat site`);
check(
  JSON.stringify([...(manifest.content_scripts?.[0]?.matches ?? [])].sort()) === JSON.stringify([...(manifest.host_permissions ?? [])].sort()),
  "content script matches equal host permissions",
);
check(!(manifest.host_permissions ?? []).includes("<all_urls>"), "no <all_urls> host permission");

const referenced = new Set();
for (const s of manifest.background?.scripts ?? []) referenced.add(s);
for (const cs of manifest.content_scripts ?? []) for (const s of cs.js ?? []) referenced.add(s);
for (const icon of Object.values(manifest.icons ?? {})) referenced.add(icon);
for (const icon of Object.values(manifest.action?.default_icon ?? {})) referenced.add(icon);
referenced.add("dashboard/dashboard.html");
referenced.add("dashboard/dashboard.js");
referenced.add("dashboard/dashboard.css");
referenced.add("prompts/github-mode.md");
for (const rel of referenced) check(await exists(rel), `file exists: ${rel}`);

// No remote scripts in the dashboard page.
const html = await readFile(path.join(dist, "dashboard/dashboard.html"), "utf8");
check(!/<script[^>]+src=["']https?:/i.test(html), "dashboard loads no remote scripts");

// Prompt sanity.
const prompt = await readFile(path.join(dist, "prompts/github-mode.md"), "utf8");
check(prompt.includes("<<<DEEPMIND:FILE:START>>>") && prompt.includes("<<<DEEPMIND:CONTENT:END>>>"), "GitHub Mode prompt contains the file protocol");

async function walk(dir, prefix = "") {
  const out = [];
  for (const e of await readdir(dir, { withFileTypes: true })) {
    const rel = prefix ? `${prefix}/${e.name}` : e.name;
    if (e.isDirectory()) out.push(...(await walk(path.join(dir, e.name), rel)));
    else out.push(rel);
  }
  return out;
}
const files = await walk(dist);

for (const m of ok) console.log(`  ok   ${m}`);
for (const m of errors) console.log(`  FAIL ${m}`);
console.log(`\ndist/ contains ${files.length} files:`);
for (const f of files.sort()) console.log(`  ${f}`);
if (errors.length) {
  console.error(`\nManifest verification failed with ${errors.length} error(s).`);
  process.exit(1);
}
console.log(`\nManifest verification passed (${ok.length} checks).`);
