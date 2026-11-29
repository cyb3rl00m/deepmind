/**
 * Persistent settings, stored in browser.storage.local.
 *
 * `normalizeSettings` validates and clamps any stored value so a corrupted or
 * outdated settings object can never break the extension.
 */
import { STORAGE_KEYS } from "../shared/constants";
import { clamp } from "../shared/utilities";
import type { DuplicateStrategy, ExtractionOptions } from "../shared/types";

export type Appearance = "dark" | "light" | "system";
export type ScrollSpeed = "slow" | "normal" | "fast";

export interface Settings {
  general: {
    appearance: Appearance;
    autoDetectConnection: boolean;
    rememberWindowState: boolean;
    /** Default extraction behaviour */
    autoOpenResultsAfterExtraction: boolean;
    restoreScrollPosition: boolean;
  };
  githubMode: {
    preferAttachment: boolean;
    autoSendActivation: boolean;
    inlineFallback: boolean;
    showCommandDescriptions: boolean;
    autoSubmitCommands: boolean;
  };
  extraction: {
    scrollSpeed: ScrollSpeed;
    scrollDelayMs: number;
    timeoutSeconds: number;
    duplicateStrategy: DuplicateStrategy;
    includeIncomplete: boolean;
    includeUnsupported: boolean;
    legacyParsing: boolean;
    requireGitHubBaseline: boolean;
  };
  diagnostics: {
    logging: boolean;
    showIntegrationErrors: boolean;
  };
}

export const DEFAULT_SETTINGS: Settings = {
  general: {
    appearance: "dark",
    autoDetectConnection: true,
    rememberWindowState: true,
    autoOpenResultsAfterExtraction: true,
    restoreScrollPosition: true,
  },
  githubMode: {
    preferAttachment: true,
    autoSendActivation: true,
    inlineFallback: true,
    showCommandDescriptions: true,
    autoSubmitCommands: false,
  },
  extraction: {
    scrollSpeed: "normal",
    scrollDelayMs: 450,
    timeoutSeconds: 600,
    duplicateStrategy: "latest",
    includeIncomplete: false,
    includeUnsupported: false,
    legacyParsing: true,
    requireGitHubBaseline: true,
  },
  diagnostics: {
    logging: false,
    showIntegrationErrors: true,
  },
};

const SCROLL_RATIOS: Record<ScrollSpeed, number> = { slow: 0.35, normal: 0.6, fast: 0.85 };

function pick<T extends string>(value: unknown, allowed: readonly T[], fallback: T): T {
  return typeof value === "string" && (allowed as readonly string[]).includes(value) ? (value as T) : fallback;
}

function bool(value: unknown, fallback: boolean): boolean {
  return typeof value === "boolean" ? value : fallback;
}

function num(value: unknown, min: number, max: number, fallback: number): number {
  return typeof value === "number" && Number.isFinite(value) ? clamp(Math.round(value), min, max) : fallback;
}

export function normalizeSettings(raw: unknown): Settings {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, Record<string, unknown> | undefined>;
  const g = r.general ?? {};
  const gm = r.githubMode ?? {};
  const ex = r.extraction ?? {};
  const dg = r.diagnostics ?? {};
  const d = DEFAULT_SETTINGS;
  return {
    general: {
      appearance: pick(g.appearance, ["dark", "light", "system"] as const, d.general.appearance),
      autoDetectConnection: bool(g.autoDetectConnection, d.general.autoDetectConnection),
      rememberWindowState: bool(g.rememberWindowState, d.general.rememberWindowState),
      autoOpenResultsAfterExtraction: bool(g.autoOpenResultsAfterExtraction, d.general.autoOpenResultsAfterExtraction),
      restoreScrollPosition: bool(g.restoreScrollPosition, d.general.restoreScrollPosition),
    },
    githubMode: {
      preferAttachment: bool(gm.preferAttachment, d.githubMode.preferAttachment),
      autoSendActivation: bool(gm.autoSendActivation, d.githubMode.autoSendActivation),
      inlineFallback: bool(gm.inlineFallback, d.githubMode.inlineFallback),
      showCommandDescriptions: bool(gm.showCommandDescriptions, d.githubMode.showCommandDescriptions),
      autoSubmitCommands: bool(gm.autoSubmitCommands, d.githubMode.autoSubmitCommands),
    },
    extraction: {
      scrollSpeed: pick(ex.scrollSpeed, ["slow", "normal", "fast"] as const, d.extraction.scrollSpeed),
      scrollDelayMs: num(ex.scrollDelayMs, 100, 5000, d.extraction.scrollDelayMs),
      timeoutSeconds: num(ex.timeoutSeconds, 30, 3600, d.extraction.timeoutSeconds),
      duplicateStrategy: pick(ex.duplicateStrategy, ["latest", "earliest", "keep-all"] as const, d.extraction.duplicateStrategy),
      includeIncomplete: bool(ex.includeIncomplete, d.extraction.includeIncomplete),
      includeUnsupported: bool(ex.includeUnsupported, d.extraction.includeUnsupported),
      legacyParsing: bool(ex.legacyParsing, d.extraction.legacyParsing),
      requireGitHubBaseline: bool(ex.requireGitHubBaseline, d.extraction.requireGitHubBaseline),
    },
    diagnostics: {
      logging: bool(dg.logging, d.diagnostics.logging),
      showIntegrationErrors: bool(dg.showIntegrationErrors, d.diagnostics.showIntegrationErrors),
    },
  };
}

export function extractionOptionsFrom(settings: Settings): ExtractionOptions {
  return {
    stepRatio: SCROLL_RATIOS[settings.extraction.scrollSpeed],
    delayMs: settings.extraction.scrollDelayMs,
    timeoutMs: settings.extraction.timeoutSeconds * 1000,
    restoreScroll: settings.general.restoreScrollPosition,
  };
}

export async function loadSettings(): Promise<Settings> {
  const stored = await browser.storage.local.get(STORAGE_KEYS.settings);
  return normalizeSettings(stored[STORAGE_KEYS.settings]);
}

export async function saveSettings(settings: Settings): Promise<Settings> {
  const normalized = normalizeSettings(settings);
  await browser.storage.local.set({ [STORAGE_KEYS.settings]: normalized });
  return normalized;
}

export function onSettingsChanged(callback: (settings: Settings) => void): () => void {
  const listener = (changes: Record<string, browser.storage.StorageChange>, area: string) => {
    if (area === "local" && changes[STORAGE_KEYS.settings]) {
      callback(normalizeSettings(changes[STORAGE_KEYS.settings]?.newValue));
    }
  };
  browser.storage.onChanged.addListener(listener);
  return () => browser.storage.onChanged.removeListener(listener);
}
