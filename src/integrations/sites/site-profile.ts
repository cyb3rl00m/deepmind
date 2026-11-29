/**
 * A site profile holds everything about one chat website that may change when
 * the website changes: hosts, ordered selector candidates, message-id
 * attributes, upload status patterns and URL rules.
 *
 * The DOM integration in ../chat is shared by every site and only reads
 * selectors from the profile, so adding a site means adding a profile file,
 * registering it in ./registry.ts and adding its hosts to manifest.json.
 */

import type { SiteId } from "../../shared/types";

export type { SiteId };

export interface SiteSelectors {
  /** The message composer, in priority order. */
  composer: readonly string[];
  /** Closest ancestor of the composer that holds attachment chips and the send button. */
  composerRoot: readonly string[];
  /** File inputs used by the upload (paperclip) button. */
  fileInput: readonly string[];
  /** Rendered assistant answers. */
  assistantMessage: readonly string[];
  /** User messages; never read as answers (used by the selector-free fallback). */
  userMessage: readonly string[];
  /** Elements that hold one verbatim code block (normally <pre>). */
  codeBlockElement: readonly string[];
  /** Reasoning ("thinking") output, which must not be parsed as the answer. */
  thinking: readonly string[];
  /** Code-block header bars (language label + copy buttons), excluded from code text. */
  codeBlockBanner: readonly string[];
  /** Code-block containers, used to find a language label. */
  codeBlock: readonly string[];
  /** Line-number gutters that must be excluded from code text. */
  lineNumbers: readonly string[];
  /** Explicit send buttons. */
  sendButton: readonly string[];
  /** Buttons that must never be clicked as "send" (stop generating, voice input…). */
  notSendButton: readonly string[];
  /** Elements inside an attachment chip that mean "still uploading" (spinners, progress bars). */
  uploadingIndicator: readonly string[];
}

export interface SiteProfile {
  id: SiteId;
  /** Display name used in the dashboard and messages. */
  name: string;
  /** Exact hostnames (https only). */
  hosts: readonly string[];
  /** Start page opened from the dashboard when no tab exists. */
  homeUrl: string;
  selectors: SiteSelectors;
  /** Data attributes that may carry a stable per-message identifier. */
  messageKeyAttributes: readonly string[];
  /** Attachment chip text while it is still uploading / being processed. */
  uploadingPattern: RegExp;
  /** Attachment chip text when the upload failed. */
  uploadFailedPattern: RegExp;
  /** Identifier of the open conversation, derived from the URL path, or null on a new-chat page. */
  conversationIdFromPath(pathname: string): string | null;
}
