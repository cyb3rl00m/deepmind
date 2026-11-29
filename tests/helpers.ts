import type { CollectedMessage, Segment } from "../src/shared/types";

let counter = 0;

export function assistant(...segments: Segment[]): CollectedMessage {
  return {
    key: `m${counter++}`,
    role: "assistant",
    segments,
    textLength: segments.reduce((n, s) => n + s.text.length, 0),
  };
}

export function user(text: string): CollectedMessage {
  return { key: `u${counter++}`, role: "user", segments: [{ kind: "text", text }], textLength: text.length };
}

export const code = (text: string, lang = "deepmind"): Segment => ({ kind: "code", text, lang });
export const text = (t: string): Segment => ({ kind: "text", text: t });

/** Builds the inside of one protocol code block for a file (content given without trailing newline). */
export function fileBlock(path: string, type: string, content: string, extraHeaders: string[] = []): string {
  return [
    "<<<DEEPMIND:FILE:START>>>",
    `PATH: ${path}`,
    `TYPE: ${type}`,
    ...extraHeaders,
    "<<<DEEPMIND:CONTENT:START>>>",
    ...(content === "" ? [] : [content]),
    "<<<DEEPMIND:CONTENT:END>>>",
    "<<<DEEPMIND:FILE:END>>>",
  ].join("\n");
}

export function treeBlock(lines: string[]): string {
  return ["<<<DEEPMIND:TREE:START>>>", ...lines, "<<<DEEPMIND:TREE:END>>>"].join("\n");
}

export function statusBlock(fields: Record<string, string>): string {
  return [
    "<<<DEEPMIND:STATUS:START>>>",
    ...Object.entries(fields).map(([k, v]) => `${k}: ${v}`),
    "<<<DEEPMIND:STATUS:END>>>",
  ].join("\n");
}
