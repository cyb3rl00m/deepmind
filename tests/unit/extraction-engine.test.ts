import { describe, expect, it } from "vitest";
import { collectConversation, type ConversationPort } from "../../src/extraction/extraction-engine";
import { MessageMirror, MessageStore } from "../../src/extraction/message-store";
import type { ExtractionOptions, VisibleMessage } from "../../src/shared/types";

const OPTIONS: ExtractionOptions = { stepRatio: 0.6, delayMs: 10, timeoutMs: 60_000, restoreScroll: true };

interface SimOptions {
  count: number;
  itemHeight: number;
  viewport: number;
  /** Render only items intersecting the viewport (+overscan) — like a virtualised list. */
  virtualized: boolean;
  overscan?: number;
  /** Number of older messages that load lazily when the top is reached. */
  lazyOlder?: number;
  /** Scrolling silently stops working above this position. */
  stuckAt?: number;
  domKeys?: boolean;
}

/** Simulated conversation scroller. Time is virtual: sleep() advances a fake clock. */
function simulate(o: SimOptions) {
  let loadedOlder = 0;
  let total = o.count;
  let scrollTop = 0;
  let clock = 0;
  const first = () => (o.lazyOlder ?? 0) - loadedOlder; // index offset of first loaded message
  const contentHeight = () => total * o.itemHeight;
  const maxTop = () => Math.max(0, contentHeight() - o.viewport);
  scrollTop = maxTop(); // the user is at the bottom of the conversation
  const messageAt = (i: number): VisibleMessage => {
    const globalIndex = i + first(); // stable index across lazy loading
    return {
      domKey: o.domKeys ? `msg-${globalIndex}` : undefined,
      role: "assistant",
      segments: [{ kind: "text", text: `message ${globalIndex}` }],
    };
  };
  const port: ConversationPort = {
    metrics: () => ({ scrollTop, scrollHeight: contentHeight(), clientHeight: o.viewport }),
    scrollTo: (top) => {
      let t = Math.min(Math.max(0, top), maxTop());
      if (o.stuckAt !== undefined && t > o.stuckAt) t = o.stuckAt;
      scrollTop = t;
      if (t === 0 && o.lazyOlder && loadedOlder < o.lazyOlder) {
        // Older messages are inserted above; browser keeps the visual position (scroll anchoring).
        const batch = Math.min(5, o.lazyOlder - loadedOlder);
        loadedOlder += batch;
        total += batch;
        scrollTop = batch * o.itemHeight;
      }
    },
    snapshot: () => {
      const overscan = o.overscan ?? 1;
      const start = o.virtualized ? Math.max(0, Math.floor(scrollTop / o.itemHeight) - overscan) : 0;
      const end = o.virtualized ? Math.min(total, Math.ceil((scrollTop + o.viewport) / o.itemHeight) + overscan) : total;
      const out: VisibleMessage[] = [];
      for (let i = start; i < end; i++) out.push(messageAt(i));
      return out;
    },
    isHidden: () => false,
    conversationChanged: () => false,
  };
  const control = { isCancelled: () => false, now: () => clock, sleep: async (ms: number) => void (clock += ms) };
  return { port, control, get scrollTop() { return scrollTop; } };
}

const texts = (msgs: { segments: { text: string }[] }[]) => msgs.map((m) => m.segments[0]!.text);

describe("message store", () => {
  it("avoids duplicate message collection and keeps order", () => {
    const s = new MessageStore();
    const v = (n: number): VisibleMessage => ({ role: "assistant", segments: [{ kind: "text", text: `m${n}` }] });
    s.ingest([v(1), v(2)]);
    s.ingest([v(2), v(3)]);
    s.ingest([v(1), v(2), v(3)]);
    expect(texts(s.list())).toEqual(["m1", "m2", "m3"]);
    // a message discovered before a known one is inserted before it
    s.ingest([v(0), v(1)]);
    expect(texts(s.list())).toEqual(["m0", "m1", "m2", "m3"]);
  });

  it("updates a DOM-keyed message whose content grew", () => {
    const s = new MessageStore();
    s.ingest([{ domKey: "a", role: "assistant", segments: [{ kind: "text", text: "par" }] }]);
    const r = s.ingest([{ domKey: "a", role: "assistant", segments: [{ kind: "text", text: "partial complete" }] }]);
    expect(r.updated).toHaveLength(1);
    expect(texts(s.list())).toEqual(["partial complete"]);
  });

  it("mirrors streamed events on the receiving side", () => {
    const s = new MessageStore();
    const m = new MessageMirror();
    const v = (n: number): VisibleMessage => ({ role: "assistant", segments: [{ kind: "text", text: `m${n}` }] });
    const r1 = s.ingest([v(2)]);
    m.apply(s.keys(), r1.added);
    const r2 = s.ingest([v(1), v(2)]);
    m.apply(s.keys(), r2.added);
    expect(texts(m.list())).toEqual(["m1", "m2"]);
  });
});

describe("extraction engine", () => {
  it("collects every message of a non-virtualised conversation and stops at the end", async () => {
    const sim = simulate({ count: 30, itemHeight: 100, viewport: 500, virtualized: false });
    const before = sim.scrollTop;
    const r = await collectConversation(sim.port, OPTIONS, { onProgress: () => {}, onMessages: () => {} }, sim.control);
    expect(r.status).toBe("completed");
    expect(texts(r.messages)).toEqual(Array.from({ length: 30 }, (_, i) => `message ${i}`));
    expect(sim.scrollTop).toBe(before); // scroll position restored
  });

  it("handles virtualised content where nodes are removed while scrolling", async () => {
    const sim = simulate({ count: 120, itemHeight: 90, viewport: 450, virtualized: true, overscan: 0 });
    const r = await collectConversation(sim.port, OPTIONS, { onProgress: () => {}, onMessages: () => {} }, sim.control);
    expect(r.status).toBe("completed");
    expect(texts(r.messages)).toEqual(Array.from({ length: 120 }, (_, i) => `message ${i}`));
  });

  it("waits for lazily loaded older messages at the top", async () => {
    const sim = simulate({ count: 20, itemHeight: 100, viewport: 400, virtualized: true, lazyOlder: 12, domKeys: true });
    const r = await collectConversation(sim.port, OPTIONS, { onProgress: () => {}, onMessages: () => {} }, sim.control);
    expect(r.status).toBe("completed");
    expect(r.messages).toHaveLength(32);
    expect(texts(r.messages)[0]).toBe("message 0");
    expect(texts(r.messages)[31]).toBe("message 31");
  });

  it("supports cancellation and keeps already collected content", async () => {
    const sim = simulate({ count: 200, itemHeight: 100, viewport: 400, virtualized: true });
    let steps = 0;
    let cancelled = false;
    const r = await collectConversation(
      sim.port,
      OPTIONS,
      {
        onProgress: (p) => {
          if (p.phase === "scanning" && ++steps === 5) cancelled = true;
        },
        onMessages: () => {},
      },
      { ...sim.control, isCancelled: () => cancelled },
    );
    expect(r.status).toBe("cancelled");
    expect(r.messages.length).toBeGreaterThan(0);
    expect(r.messages.length).toBeLessThan(200);
  });

  it("reports a stuck scroller without losing collected messages", async () => {
    const sim = simulate({ count: 50, itemHeight: 100, viewport: 400, virtualized: true, stuckAt: 1000 });
    const r = await collectConversation(sim.port, OPTIONS, { onProgress: () => {}, onMessages: () => {} }, sim.control);
    expect(r.status).toBe("error");
    expect(r.errorCode).toBe("SCROLL_STUCK");
    expect(r.messages.length).toBeGreaterThan(5);
  });

  it("times out according to the configured limit", async () => {
    const sim = simulate({ count: 500, itemHeight: 100, viewport: 400, virtualized: true });
    const r = await collectConversation(sim.port, { ...OPTIONS, timeoutMs: 500 }, { onProgress: () => {}, onMessages: () => {} }, sim.control);
    expect(r.status).toBe("timeout");
  });

  it("reports an empty conversation", async () => {
    const sim = simulate({ count: 0, itemHeight: 100, viewport: 400, virtualized: false });
    const r = await collectConversation(sim.port, OPTIONS, { onProgress: () => {}, onMessages: () => {} }, sim.control);
    expect(r.status).toBe("error");
    expect(r.errorCode).toBe("NO_MESSAGES");
  });

  it("emits indeterminate progress before reaching the top and a fraction while scanning", async () => {
    const sim = simulate({ count: 40, itemHeight: 100, viewport: 400, virtualized: true });
    const seen: { phase: string; fraction: number | null }[] = [];
    await collectConversation(sim.port, OPTIONS, { onProgress: (p) => seen.push({ phase: p.phase, fraction: p.fraction }), onMessages: () => {} }, sim.control);
    expect(seen.find((p) => p.phase === "to-top")!.fraction).toBeNull();
    const scanning = seen.filter((p) => p.phase === "scanning" && p.fraction !== null);
    expect(scanning.length).toBeGreaterThan(3);
    expect(scanning.at(-1)!.fraction).toBe(1);
  });
});
