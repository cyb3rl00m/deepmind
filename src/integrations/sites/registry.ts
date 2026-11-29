/** All supported chat sites and URL helpers shared by the background, content script and dashboard. */
import { CHATGPT } from "./chatgpt";
import { DEEPSEEK } from "./deepseek";
import type { SiteId, SiteProfile } from "./site-profile";

export type { SiteId, SiteProfile } from "./site-profile";

export const SITES: readonly SiteProfile[] = [DEEPSEEK, CHATGPT];

/** Match patterns for every supported host (host permissions, tab queries). */
export const URL_PATTERNS: string[] = SITES.flatMap((s) => s.hosts.map((h) => `https://${h}/*`));

/** "DeepSeek or ChatGPT" — used when no specific site is known. */
export const SITE_NAMES = SITES.map((s) => s.name).join(" or ");

export function siteById(id: SiteId): SiteProfile {
  return SITES.find((s) => s.id === id) ?? DEEPSEEK;
}

export function siteForUrl(url: string | undefined | null): SiteProfile | null {
  if (!url) return null;
  try {
    const u = new URL(url);
    if (u.protocol !== "https:") return null;
    return SITES.find((s) => s.hosts.includes(u.hostname)) ?? null;
  } catch {
    return null;
  }
}

export function isSupportedUrl(url: string | undefined | null): boolean {
  return siteForUrl(url) !== null;
}

/** Site of the page a document belongs to (DeepSeek when the host is unknown, e.g. a blank test page). */
export function siteForDocument(doc: Document): SiteProfile {
  return siteForUrl(doc.location?.href) ?? DEEPSEEK;
}

/** Identifier of the open conversation, derived from the URL. */
export function conversationIdFromUrl(url: string): string | null {
  const site = siteForUrl(url);
  if (!site) return null;
  try {
    return site.conversationIdFromPath(new URL(url).pathname);
  } catch {
    return null;
  }
}
