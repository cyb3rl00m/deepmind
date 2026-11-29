/**
 * Runs an extraction inside the chat tab and streams events to the
 * dashboard. Messages are streamed as they are collected, so a failure or
 * cancellation never loses content that was already read.
 */
import { collectConversation, type ConversationPort } from "../extraction/extraction-engine";
import type { ChatSiteAdapter } from "../integrations/chat/chat-adapter";
import { DeepMindError, toErrorInfo } from "../shared/errors";
import type { ExtractionEvent, ExtractionEventMessage } from "../shared/messages";
import type { CollectedMessage, ExtractionOptions } from "../shared/types";
import { sleep } from "../shared/utilities";
import { createLogger } from "../shared/logger";

const log = createLogger("content/extraction");

export type EventSink = (msg: ExtractionEventMessage) => void;

interface Run {
  runId: string;
  cancelled: boolean;
}

/** A port for conversations that fit on screen (nothing to scroll). */
class StaticPort implements ConversationPort {
  constructor(private readonly inner: ConversationPort) {}
  metrics() {
    return { scrollTop: 0, scrollHeight: 0, clientHeight: 0 };
  }
  scrollTo(): void {}
  snapshot() {
    return this.inner.snapshot();
  }
  isHidden() {
    return this.inner.isHidden();
  }
  conversationChanged() {
    return this.inner.conversationChanged();
  }
}

export class ExtractionRunner {
  private current: Run | null = null;

  constructor(
    private readonly adapter: ChatSiteAdapter,
    private readonly sink: EventSink,
  ) {}

  get running(): boolean {
    return !!this.current;
  }

  cancel(runId: string): boolean {
    if (this.current && this.current.runId === runId) {
      this.current.cancelled = true;
      return true;
    }
    return false;
  }

  /** Validates preconditions, then starts the run in the background. */
  async start(runId: string, options: ExtractionOptions): Promise<void> {
    if (this.current) throw new DeepMindError("EXTRACTION_RUNNING");
    const state = this.adapter.pageState();
    if (state.assistantMessages === 0) throw new DeepMindError("NO_MESSAGES");
    // Refuse to extract while the site is still writing: no stop control, and the last message must be stable.
    if (this.adapter.generating()) throw new DeepMindError("GENERATING");
    const sig1 = this.adapter.lastMessageSignature();
    await sleep(1200);
    if (this.adapter.lastMessageSignature() !== sig1) throw new DeepMindError("GENERATING");

    const run: Run = { runId, cancelled: false };
    this.current = run;
    void this.execute(run, options).finally(() => {
      if (this.current === run) this.current = null;
    });
  }

  private emit(runId: string, event: ExtractionEvent): void {
    this.sink({ target: "dashboard", type: "extraction/event", runId, event });
  }

  private async execute(run: Run, options: ExtractionOptions): Promise<void> {
    const domPort = this.adapter.conversationPort();
    const port: ConversationPort = domPort.hasScroller ? domPort : new StaticPort(domPort);
    if (!domPort.hasScroller) log.warn("no scrollable conversation container found; reading visible messages only");

    // Batch message events to keep messaging overhead low.
    let pendingOrder: string[] | null = null;
    let pendingAdded = new Map<string, CollectedMessage>();
    let flushTimer: ReturnType<typeof setTimeout> | null = null;
    const flush = () => {
      if (flushTimer) clearTimeout(flushTimer);
      flushTimer = null;
      if (!pendingOrder) return;
      this.emit(run.runId, { kind: "messages", order: pendingOrder, added: [...pendingAdded.values()] });
      pendingOrder = null;
      pendingAdded = new Map();
    };

    try {
      const result = await collectConversation(
        port,
        options,
        {
          onProgress: (progress) => this.emit(run.runId, { kind: "progress", progress }),
          onMessages: (order, changed) => {
            pendingOrder = order;
            for (const m of changed) pendingAdded.set(m.key, m);
            if (!flushTimer) flushTimer = setTimeout(flush, 250);
          },
        },
        { isCancelled: () => run.cancelled },
      );
      flush();
      this.emit(run.runId, {
        kind: "done",
        status: result.status,
        messagesExamined: result.messages.length,
        error: result.errorCode ? new DeepMindError(result.errorCode).toInfo() : undefined,
      });
      log.info(`extraction ${result.status}: ${result.messages.length} messages`);
    } catch (err) {
      flush();
      log.error("extraction failed", err);
      this.emit(run.runId, { kind: "done", status: "error", messagesExamined: 0, error: toErrorInfo(err) });
    }
  }
}
