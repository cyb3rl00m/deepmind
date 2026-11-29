/**
 * Privacy-preserving diagnostic logger.
 *
 * - Disabled by default; enabled through Settings → Diagnostics.
 * - Keeps a bounded in-memory ring buffer per extension context.
 * - Redacts anything that resembles credentials and truncates long values, so
 *   conversation content, cookies or tokens never end up in logs.
 */

export type LogLevel = "debug" | "info" | "warn" | "error";

export interface LogEntry {
  time: string;
  level: LogLevel;
  context: string;
  message: string;
}

const MAX_ENTRIES = 300;
const MAX_VALUE_LENGTH = 200;
const buffer: LogEntry[] = [];
let enabled = false;

const SENSITIVE = /\b(token|cookie|authorization|password|passwd|secret|session|bearer|api[_-]?key)\b\s*[:=]?\s*["']?[^\s"',;]+/gi;

export function redact(value: string): string {
  let s = value.replace(SENSITIVE, (m) => `${m.split(/[:=\s]/)[0]}=[redacted]`);
  if (s.length > MAX_VALUE_LENGTH) s = `${s.slice(0, MAX_VALUE_LENGTH)}… [${s.length - MAX_VALUE_LENGTH} chars truncated]`;
  return s;
}

function stringify(part: unknown): string {
  if (part instanceof Error) return `${part.name}: ${part.message}`;
  if (typeof part === "string") return part;
  try {
    return JSON.stringify(part);
  } catch {
    return String(part);
  }
}

export function setLoggingEnabled(value: boolean): void {
  enabled = value;
}

export function isLoggingEnabled(): boolean {
  return enabled;
}

export function getLogEntries(): LogEntry[] {
  return buffer.slice();
}

export function clearLogEntries(): void {
  buffer.length = 0;
}

export function createLogger(context: string) {
  const write = (level: LogLevel, parts: unknown[]) => {
    // Errors and warnings are always buffered (redacted) so the diagnostics view can show
    // integration errors even when verbose logging is off.
    if (!enabled && (level === "debug" || level === "info")) return;
    const message = redact(parts.map(stringify).join(" "));
    buffer.push({ time: new Date().toISOString(), level, context, message });
    if (buffer.length > MAX_ENTRIES) buffer.splice(0, buffer.length - MAX_ENTRIES);
    if (enabled) {
      const fn = level === "error" ? console.error : level === "warn" ? console.warn : console.log;
      fn(`[DeepMind:${context}]`, message);
    }
  };
  return {
    debug: (...p: unknown[]) => write("debug", p),
    info: (...p: unknown[]) => write("info", p),
    warn: (...p: unknown[]) => write("warn", p),
    error: (...p: unknown[]) => write("error", p),
  };
}

export type Logger = ReturnType<typeof createLogger>;
