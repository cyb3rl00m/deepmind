/**
 * Turns an answer the user copied with the chat's own "Copy" button (the
 * original Markdown source) into a collected message.
 *
 * Text with DeepMind protocol markers becomes ONE raw code segment: in the
 * Markdown source every byte between the markers is exactly what the AI
 * wrote, even when its code fences are broken (a fence the AI forgot to
 * close, a README whose own ``` fences end the outer block, …). Text without
 * markers is split at its fences so "filename + code block" detection works.
 */
import type { CollectedMessage, Segment } from "../shared/types";
import { hasProtocolMarker } from "./file-parser";

export function markdownToSegments(markdown: string): Segment[] {
  const segments: Segment[] = [];
  const lines = markdown.replace(/\r\n?/g, "\n").split("\n");
  let text: string[] = [];
  const flush = () => {
    if (text.join("").trim()) segments.push({ kind: "text", text: text.join("\n").trim() });
    text = [];
  };
  for (let i = 0; i < lines.length; i++) {
    const open = /^\s{0,3}(`{3,}|~{3,})\s*([^\s`]*)[^`]*$/.exec(lines[i]!);
    if (!open) {
      text.push(lines[i]!);
      continue;
    }
    flush();
    const fence = open[1]!;
    const body: string[] = [];
    for (i++; i < lines.length; i++) {
      const close = /^\s{0,3}(`{3,}|~{3,})\s*$/.exec(lines[i]!);
      if (close && close[1]![0] === fence[0] && close[1]!.length >= fence.length) break;
      body.push(lines[i]!);
    }
    segments.push({ kind: "code", text: body.join("\n"), lang: open[2] || undefined });
  }
  flush();
  return segments;
}

export function pastedAnswerToMessage(pasted: string, index = 1): CollectedMessage {
  const text = pasted.replace(/\r\n?/g, "\n");
  const segments: Segment[] = hasProtocolMarker(text) ? [{ kind: "code", text }] : markdownToSegments(text);
  return { key: `pasted-${index}`, role: "assistant", segments, textLength: text.length };
}
