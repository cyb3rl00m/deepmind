/**
 * Message contracts between the extension contexts.
 *
 *   dashboard ──runtime.sendMessage──▶ background ──tabs.sendMessage──▶ content script
 *   content script ──runtime.sendMessage (broadcast)──▶ dashboard   (extraction events)
 *
 * Every request/response pair is typed here so all three contexts agree.
 */
import type {
  ActivationResult,
  CollectedMessage,
  ChatTabInfo,
  ExtractionEndStatus,
  ExtractionOptions,
  ExtractionProgress,
  IntegrationErrorInfo,
  PageDiagnostics,
  PageState,
} from "./types";
import type { LogEntry } from "./logger";

export type Result<T> = { ok: true; data: T } | { ok: false; error: IntegrationErrorInfo };

export function ok<T>(data: T): Result<T> {
  return { ok: true, data };
}

export function fail<T = never>(error: IntegrationErrorInfo): Result<T> {
  return { ok: false, error };
}

// ---------------------------------------------------------------------------
// Dashboard -> background
// ---------------------------------------------------------------------------

export interface ActivationRecord {
  tabId: number;
  conversationId: string | null;
  method: "attachment" | "inline";
  sent: boolean;
  at: number;
}

export interface CommandInsertResult {
  text: string;
  sent: boolean;
}

export type BackgroundRequest =
  | { target: "background"; type: "tabs/list" }
  | { target: "background"; type: "page/status"; tabId: number }
  | { target: "background"; type: "github/activate"; tabId: number }
  | { target: "background"; type: "command/insert"; tabId: number; commandId: string; context: string; submit: boolean }
  | { target: "background"; type: "extraction/start"; tabId: number; runId: string; options: ExtractionOptions }
  | { target: "background"; type: "extraction/cancel"; tabId: number; runId: string }
  | { target: "background"; type: "permissions/check" }
  | { target: "background"; type: "diagnostics/logs" }
  | { target: "background"; type: "diagnostics/clear" }
  | { target: "background"; type: "diagnostics/page"; tabId: number }
  | { target: "background"; type: "prompt/get" };

export interface BackgroundResponseMap {
  "tabs/list": { tabs: ChatTabInfo[] };
  "page/status": { state: PageState; activation: ActivationRecord | null };
  "github/activate": ActivationResult;
  "command/insert": CommandInsertResult;
  "extraction/start": { runId: string };
  "extraction/cancel": { cancelled: boolean };
  "permissions/check": { granted: boolean };
  "diagnostics/logs": { entries: LogEntry[] };
  "diagnostics/clear": { cleared: boolean };
  "diagnostics/page": PageDiagnostics;
  "prompt/get": { text: string };
}

// ---------------------------------------------------------------------------
// Background -> content script
// ---------------------------------------------------------------------------

export type ContentRequest =
  | { target: "content"; type: "cs/ping" }
  | { target: "content"; type: "cs/insert"; text: string; mode: "replace" | "command" }
  | { target: "content"; type: "cs/send"; readyTimeoutMs: number }
  | { target: "content"; type: "cs/attachment-check"; fileName: string }
  | { target: "content"; type: "cs/attachment-verify"; fileName: string; timeoutMs: number }
  | { target: "content"; type: "cs/attachment-isolated"; fileName: string; content: string; strategy: AttachStrategy }
  | { target: "content"; type: "cs/extraction-start"; runId: string; options: ExtractionOptions }
  | { target: "content"; type: "cs/extraction-cancel"; runId: string }
  | { target: "content"; type: "cs/diagnose" };

export type AttachStrategy = "file-input" | "paste" | "drop";

export interface AttachDispatchResult {
  dispatched: boolean;
  detail: string;
}

export interface AttachVerifyResult {
  state: "attached" | "failed" | "timeout";
  detail: string;
}

export interface ContentResponseMap {
  "cs/ping": PageState;
  "cs/insert": { method: string; length: number };
  "cs/send": { method: string };
  "cs/attachment-check": { present: boolean };
  "cs/attachment-verify": AttachVerifyResult;
  "cs/attachment-isolated": AttachDispatchResult;
  "cs/extraction-start": { runId: string };
  "cs/extraction-cancel": { cancelled: boolean };
  "cs/diagnose": PageDiagnostics;
}

// ---------------------------------------------------------------------------
// Content script -> dashboard (broadcast events)
// ---------------------------------------------------------------------------

export type ExtractionEvent =
  | { kind: "progress"; progress: ExtractionProgress }
  | { kind: "messages"; order: string[]; added: CollectedMessage[] }
  | {
      kind: "done";
      status: ExtractionEndStatus;
      messagesExamined: number;
      error?: IntegrationErrorInfo;
    };

export interface ExtractionEventMessage {
  target: "dashboard";
  type: "extraction/event";
  tabId?: number;
  runId: string;
  event: ExtractionEvent;
}

export function isBackgroundRequest(msg: unknown): msg is BackgroundRequest {
  return !!msg && typeof msg === "object" && (msg as { target?: unknown }).target === "background";
}

export function isContentRequest(msg: unknown): msg is ContentRequest {
  return !!msg && typeof msg === "object" && (msg as { target?: unknown }).target === "content";
}

export function isExtractionEvent(msg: unknown): msg is ExtractionEventMessage {
  return (
    !!msg &&
    typeof msg === "object" &&
    (msg as { target?: unknown }).target === "dashboard" &&
    (msg as { type?: unknown }).type === "extraction/event"
  );
}
