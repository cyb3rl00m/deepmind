/**
 * Ordered, de-duplicated store of messages collected while scrolling.
 *
 * Virtualised lists add and remove DOM nodes as the user scrolls, so nodes
 * cannot be kept. Instead every snapshot of visible messages is merged into
 * this store:
 *  - identity: a stable DOM key when the site provides one, otherwise a hash
 *    of role + content;
 *  - order: a new message is inserted right after the closest preceding
 *    message that is already known (or before the closest following one),
 *    which preserves conversation order as long as consecutive snapshots
 *    overlap — guaranteed by scrolling less than one viewport per step.
 */
import type { CollectedMessage, VisibleMessage } from "../shared/types";
import { hashString } from "../shared/utilities";

export function messageText(m: { segments: { text: string }[] }): string {
  return m.segments.map((s) => s.text).join("\n");
}

export function messageKey(v: VisibleMessage): string {
  if (v.domKey) return `d:${v.role}:${v.domKey}`;
  return `h:${v.role}:${hashString(`${v.role}\u0000${messageText(v)}`)}`;
}

export class MessageStore {
  private order: string[] = [];
  private map = new Map<string, CollectedMessage>();

  get size(): number {
    return this.order.length;
  }

  keys(): string[] {
    return this.order.slice();
  }

  list(): CollectedMessage[] {
    return this.order.map((k) => this.map.get(k)!);
  }

  has(key: string): boolean {
    return this.map.has(key);
  }

  /** Merge one snapshot (visible messages in DOM order). Returns added and updated messages. */
  ingest(visible: VisibleMessage[]): { added: CollectedMessage[]; updated: CollectedMessage[] } {
    const added: CollectedMessage[] = [];
    const updated: CollectedMessage[] = [];
    const keys = visible.map(messageKey);
    let lastPos = -1;
    visible.forEach((v, i) => {
      const key = keys[i]!;
      const text = messageText(v);
      const existing = this.map.get(key);
      if (existing) {
        lastPos = this.order.indexOf(key);
        // Same DOM key, different (usually longer) content: keep the newest rendering.
        if (messageText(existing) !== text && text.length >= existing.textLength) {
          existing.segments = v.segments;
          existing.textLength = text.length;
          updated.push(existing);
        }
        return;
      }
      const record: CollectedMessage = { key, role: v.role, segments: v.segments, textLength: text.length };
      let insertAt: number;
      if (lastPos >= 0) {
        insertAt = lastPos + 1;
      } else {
        // No known predecessor in this snapshot: insert before the next known message, if any.
        const nextKnown = keys.slice(i + 1).find((k) => this.map.has(k));
        insertAt = nextKnown ? this.order.indexOf(nextKnown) : this.order.length;
      }
      this.order.splice(insertAt, 0, key);
      this.map.set(key, record);
      lastPos = insertAt;
      added.push(record);
    });
    return { added, updated };
  }
}

/** Rebuilds an ordered list on the receiving side (dashboard) from streamed events. */
export class MessageMirror {
  private order: string[] = [];
  private map = new Map<string, CollectedMessage>();

  apply(order: string[], added: CollectedMessage[]): void {
    for (const m of added) this.map.set(m.key, m);
    this.order = order.slice();
  }

  list(): CollectedMessage[] {
    return this.order.map((k) => this.map.get(k)).filter((m): m is CollectedMessage => !!m);
  }

  get size(): number {
    return this.order.length;
  }

  clear(): void {
    this.order = [];
    this.map.clear();
  }
}
