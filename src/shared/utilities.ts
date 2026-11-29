/** Small, dependency-free helpers shared by every part of the extension. */

export function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/** 53-bit string hash (cyrb53). Used for message de-duplication keys — not for security. */
export function hashString(str: string, seed = 0): string {
  let h1 = 0xdeadbeef ^ seed;
  let h2 = 0x41c6ce57 ^ seed;
  for (let i = 0; i < str.length; i++) {
    const ch = str.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(36);
}

export function formatBytes(n: number): string {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / (1024 * 1024)).toFixed(2)} MB`;
}

export function utf8Length(s: string): number {
  return new TextEncoder().encode(s).length;
}

export function clamp(n: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, n));
}

export function errorMessage(err: unknown): string {
  if (err instanceof Error) return err.message;
  if (typeof err === "string") return err;
  try {
    return JSON.stringify(err);
  } catch {
    return String(err);
  }
}

/** Decode base64 (whitespace tolerant). Throws on invalid input. */
export function decodeBase64(data: string): Uint8Array {
  const clean = data.replace(/\s+/g, "");
  if (!/^[A-Za-z0-9+/]*={0,2}$/.test(clean) || clean.length % 4 !== 0) {
    throw new Error("invalid base64 data");
  }
  const bin = atob(clean);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

/** Returns a filesystem-safe project name (letters, digits, dot, dash, underscore). */
export function sanitizeProjectName(name: string | undefined, fallback: string): string {
  if (!name) return fallback;
  const cleaned = name
    .trim()
    .replace(/\/+$/, "")
    .replace(/[^A-Za-z0-9._-]+/g, "-")
    .replace(/^[-.]+|[-.]+$/g, "")
    .slice(0, 64);
  return cleaned || fallback;
}

export function pluralize(n: number, word: string, plural = `${word}s`): string {
  return `${n} ${n === 1 ? word : plural}`;
}

/** Guess a file type label from the extension (used when TYPE is missing). */
export function guessTypeFromPath(path: string): string {
  const name = path.split("/").pop() ?? path;
  const lower = name.toLowerCase();
  const special: Record<string, string> = {
    dockerfile: "Dockerfile",
    makefile: "Makefile",
    license: "Text",
    ".gitignore": "Text",
    ".env.example": "Text",
  };
  if (special[lower]) return special[lower];
  const ext = lower.includes(".") ? lower.slice(lower.lastIndexOf(".") + 1) : "";
  const map: Record<string, string> = {
    ts: "TypeScript", tsx: "TypeScript (TSX)", js: "JavaScript", jsx: "JavaScript (JSX)", mjs: "JavaScript", cjs: "JavaScript",
    json: "JSON", md: "Markdown", html: "HTML", htm: "HTML", css: "CSS", scss: "SCSS", py: "Python", rs: "Rust",
    go: "Go", java: "Java", kt: "Kotlin", kts: "Kotlin", cs: "C#", c: "C", h: "C", cpp: "C++", hpp: "C++",
    sh: "Shell", bash: "Shell", yml: "YAML", yaml: "YAML", toml: "TOML", xml: "XML", svg: "SVG", sql: "SQL",
    txt: "Text", rb: "Ruby", php: "PHP", swift: "Swift", vue: "Vue", svelte: "Svelte", ini: "INI", cfg: "INI",
  };
  return map[ext] ?? "Text";
}

/** Types that imply binary content (only valid with ENCODING: base64). */
export function isBinaryType(type: string): boolean {
  return /^(binary|png|jpe?g|gif|webp|ico|bmp|woff2?|ttf|otf|eot|pdf|zip|image\/|font\/|application\/octet-stream)/i.test(
    type.trim(),
  );
}
