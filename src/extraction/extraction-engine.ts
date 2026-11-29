/**
 * Conversation collection engine.
 *
 * Drives a scrollable conversation from its earliest message to its end,
 * merging every snapshot of rendered messages into a MessageStore so that
 * virtualised (recycled) DOM nodes never cause messages to be lost.
 *
 * The engine is DOM-agnostic: the chat-site integration supplies a
 * ConversationPort. This keeps it fully unit-testable with simulated
 * (including virtualised) conversations.
 */
import type { ErrorCode } from "../shared/errors";
import type {
  CollectedMessage,
  ExtractionEndStatus,
  ExtractionOptions,
  ExtractionPhase,
  ExtractionProgress,
  VisibleMessage,
} from "../shared/types";
import { sleep as realSleep } from "../shared/utilities";
import { MessageStore } from "./message-store";

export interface ScrollMetrics {
  scrollTop: number;
  scrollHeight: number;
  clientHeight: number;
}

export interface ConversationPort {
  metrics(): ScrollMetrics;
  scrollTo(top: number): void;
  /** Messages currently rendered, in DOM (conversation) order. */
  snapshot(): VisibleMessage[];
  /** True while the page is hidden (background tab); rendering may be throttled. */
  isHidden(): boolean;
  /** True if the page navigated to a different conversation. */
  conversationChanged(): boolean;
  /** Optional: subscribe to DOM changes so content rendered between steps is captured. */
  observe?(onChange: () => void): () => void;
}

export interface CollectorCallbacks {
  onProgress(progress: ExtractionProgress): void;
  onMessages(order: string[], changed: CollectedMessage[]): void;
}

export interface CollectorControl {
  isCancelled(): boolean;
  now?: () => number;
  sleep?: (ms: number) => Promise<void>;
}

export interface CollectionResult {
  status: ExtractionEndStatus;
  messages: CollectedMessage[];
  errorCode?: ErrorCode;
}

class StopSignal {
  constructor(
    readonly status: ExtractionEndStatus,
    readonly code?: ErrorCode,
  ) {}
}

const TOP_STABLE_CHECKS = 3;
const MAX_TOP_ITERATIONS = 400;
const BOTTOM_STABLE_CHECKS = 2;
const STUCK_LIMIT = 6;

export async function collectConversation(
  port: ConversationPort,
  options: ExtractionOptions,
  cb: CollectorCallbacks,
  control: CollectorControl,
): Promise<CollectionResult> {
  const now = control.now ?? (() => Date.now());
  const sleep = control.sleep ?? realSleep;
  const started = now();
  const store = new MessageStore();
  const originalTop = port.metrics().scrollTop;
  let phase: ExtractionPhase = "starting";
  let recording = false;

  const progress = (note: string, fraction: number | null = null) => {
    const m = port.metrics();
    cb.onProgress({
      phase,
      messagesExamined: store.size,
      scrollTop: Math.round(m.scrollTop),
      scrollHeight: Math.round(m.scrollHeight),
      clientHeight: Math.round(m.clientHeight),
      fraction,
      note,
    });
  };

  const ingest = () => {
    if (!recording) return;
    const { added, updated } = store.ingest(port.snapshot());
    if (added.length || updated.length) cb.onMessages(store.keys(), [...added, ...updated]);
  };

  const check = () => {
    if (control.isCancelled()) throw new StopSignal("cancelled");
    if (now() - started > options.timeoutMs) throw new StopSignal("timeout");
    if (port.conversationChanged()) throw new StopSignal("error", "CONVERSATION_CHANGED");
  };

  const waitWhileHidden = async () => {
    if (!port.isHidden()) return;
    const previous = phase;
    phase = "paused";
    progress("Paused: the chat tab is hidden. Bring it to the front to continue.");
    while (port.isHidden()) {
      check();
      await sleep(500);
      progress("Paused: the chat tab is hidden. Bring it to the front to continue.");
    }
    phase = previous;
  };

  const unobserve = port.observe?.(() => ingest());

  let status: ExtractionEndStatus = "completed";
  let errorCode: ErrorCode | undefined;
  try {
    // Phase 1: reach the earliest message. Older messages may load lazily when the top is reached,
    // so wait until scrollTop is 0 and the content height has stopped changing.
    phase = "to-top";
    progress("Moving to the beginning of the conversation…");
    let stable = 0;
    let lastHeight = -1;
    for (let i = 0; i < MAX_TOP_ITERATIONS && stable < TOP_STABLE_CHECKS; i++) {
      check();
      await waitWhileHidden();
      port.scrollTo(0);
      await sleep(options.delayMs);
      const m = port.metrics();
      stable = m.scrollTop <= 1 && m.scrollHeight === lastHeight ? stable + 1 : 0;
      lastHeight = m.scrollHeight;
    }

    // Phase 2: scan downward in steps smaller than one viewport so snapshots overlap.
    phase = "scanning";
    recording = true;
    ingest();
    progress("Collecting messages…", fractionOf(port.metrics()));
    let bottomStable = 0;
    let stuck = 0;
    let lastBottomHeight = -1;
    for (;;) {
      check();
      await waitWhileHidden();
      const m = port.metrics();
      const atBottom = m.scrollTop + m.clientHeight >= m.scrollHeight - 2;
      if (atBottom) {
        bottomStable = m.scrollHeight === lastBottomHeight ? bottomStable + 1 : 0;
        lastBottomHeight = m.scrollHeight;
        if (bottomStable >= BOTTOM_STABLE_CHECKS) break;
        await sleep(options.delayMs);
        ingest();
        progress("Reached the end — confirming no more content loads…", 1);
        continue;
      }
      const step = Math.max(40, Math.floor(m.clientHeight * options.stepRatio));
      port.scrollTo(m.scrollTop + step);
      await sleep(options.delayMs);
      ingest();
      const after = port.metrics();
      if (after.scrollTop <= m.scrollTop + 0.5) {
        stuck++;
        if (stuck >= STUCK_LIMIT) throw new StopSignal("error", "SCROLL_STUCK");
      } else stuck = 0;
      progress("Collecting messages…", fractionOf(after));
    }

    phase = "finishing";
    ingest();
    progress("Finishing…", 1);
    if (store.size === 0) {
      status = "error";
      errorCode = "NO_MESSAGES";
    }
  } catch (err) {
    if (err instanceof StopSignal) {
      status = err.status;
      errorCode = err.code;
    } else {
      throw err;
    }
  } finally {
    unobserve?.();
    if (options.restoreScroll) port.scrollTo(originalTop);
  }
  phase = "done";
  return { status, messages: store.list(), errorCode };
}

function fractionOf(m: ScrollMetrics): number | null {
  if (m.scrollHeight <= 0) return null;
  return Math.min(1, Math.max(0, (m.scrollTop + m.clientHeight) / m.scrollHeight));
}
