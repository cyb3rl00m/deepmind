/**
 * Safe path handling. All AI-generated paths are untrusted input.
 *
 * A path is accepted only if, after light normalisation (trimming, removing a
 * leading "./", collapsing duplicate slashes, dropping "." segments), it is a
 * relative path made of valid components that cannot escape the archive root
 * and is portable across Windows, macOS and Linux.
 */

export type PathCheck = { ok: true; path: string } | { ok: false; reason: string };

const WINDOWS_RESERVED = /^(con|prn|aux|nul|com[1-9]|lpt[1-9])(\..*)?$/i;
const INVALID_CHARS = /[<>:"|?*]/;
// eslint-disable-next-line no-control-regex
const CONTROL_CHARS = /[\u0000-\u001f\u007f]/;
const MAX_COMPONENT = 255;
const MAX_PATH = 1024;

export function validatePath(raw: string): PathCheck {
  let s = raw.trim().replace(/^[`"']+|[`"']+$/g, "").trim();
  if (!s) return { ok: false, reason: "The path is empty." };
  if (CONTROL_CHARS.test(s)) return { ok: false, reason: "The path contains control characters." };
  if (s.includes("\\")) return { ok: false, reason: "The path contains backslashes; only forward slashes are allowed." };
  if (/^[a-zA-Z]:/.test(s)) return { ok: false, reason: "Absolute Windows paths (drive letters) are not allowed." };
  if (s.startsWith("/")) return { ok: false, reason: "Absolute paths are not allowed." };
  if (s.startsWith("~")) return { ok: false, reason: "Home-directory paths (~) are not allowed." };
  if (s.endsWith("/")) return { ok: false, reason: "The path names a directory, not a file." };
  while (s.startsWith("./")) s = s.slice(2);
  const parts = s.split("/").filter((p) => p !== "" && p !== ".");
  if (parts.length === 0) return { ok: false, reason: "The path has no file name." };
  for (const part of parts) {
    if (part === "..") return { ok: false, reason: "Path traversal (..) is not allowed." };
    if (INVALID_CHARS.test(part)) return { ok: false, reason: `"${part}" contains characters that are invalid in file names (< > : " | ? *).` };
    if (/[. ]$/.test(part)) return { ok: false, reason: `"${part}" ends with a dot or space, which is not portable.` };
    if (WINDOWS_RESERVED.test(part)) return { ok: false, reason: `"${part}" is a reserved device name on Windows.` };
    if (part.length > MAX_COMPONENT) return { ok: false, reason: "A path component is longer than 255 characters." };
  }
  const path = parts.join("/");
  if (path.length > MAX_PATH) return { ok: false, reason: "The path is longer than 1024 characters." };
  return { ok: true, path };
}

/** Inserts a suffix before the extension: src/app.ts -> src/app.conflict-2.ts */
export function suffixPath(path: string, suffix: string): string {
  const slash = path.lastIndexOf("/");
  const dir = slash >= 0 ? path.slice(0, slash + 1) : "";
  const base = path.slice(slash + 1);
  const dot = base.lastIndexOf(".");
  if (dot > 0) return `${dir}${base.slice(0, dot)}.${suffix}${base.slice(dot)}`;
  return `${dir}${base}.${suffix}`;
}
