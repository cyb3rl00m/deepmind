/**
 * Facade over the chat-site integration (DeepSeek, ChatGPT). The content
 * script talks only to this module; nothing else in the extension touches the
 * website's DOM. The site profile is chosen from the page's hostname.
 */
import type { PageState } from "../../shared/types";
import type { AttachStrategy } from "../../shared/messages";
import { ACTIVATION_SIGNATURE } from "../../shared/constants";
import { isAcknowledgement, isActivationText } from "../../github-mode/github-mode";
import { conversationIdFromUrl, isSupportedUrl, siteForDocument } from "../sites/registry";
import type { SiteProfile } from "../sites/site-profile";
import { findComposer, insertIntoComposer, isGenerating, sendComposer } from "./composer";
import { findAttachmentIndicator, verifyAttachment, attachInIsolatedWorld } from "./attachment";
import { findAssistantMessageElements } from "./message-reader";
import { DomConversationPort, findConversationScroller } from "./conversation-scroller";
import { renderedText } from "./dom-utils";
import { collectPageDiagnostics } from "./page-diagnostics";

function countActivations(text: string): number {
  return text.split(ACTIVATION_SIGNATURE).length - 1;
}

export class ChatSiteAdapter {
  private readonly loadedAt = Date.now();

  constructor(private readonly doc: Document = document) {}

  get site(): SiteProfile {
    return siteForDocument(this.doc);
  }

  pageState(): PageState {
    const url = this.doc.location?.href ?? "";
    const composer = findComposer(this.doc);
    const messages = findAssistantMessageElements(this.doc);
    const acknowledged = messages.some((m) => isAcknowledgement(m.textContent ?? ""));
    const scroller = findConversationScroller(this.doc);
    const root = scroller ?? this.doc.body;
    const conversationText = root ? renderedText(root) : "";
    // A contenteditable composer is part of the page text; an unsent activation draft must not count.
    const draft = composer && composer.tagName !== "TEXTAREA" && root?.contains(composer) ? renderedText(composer) : "";
    const activationSent = isActivationText(conversationText) && countActivations(conversationText) > countActivations(draft);
    return {
      url,
      site: { id: this.site.id, name: this.site.name },
      supported: isSupportedUrl(url),
      composerFound: !!composer,
      loading: !composer && (this.doc.readyState !== "complete" || Date.now() - this.loadedAt < 15000),
      conversationId: conversationIdFromUrl(url),
      assistantMessages: messages.length,
      githubMode: { activationSent: activationSent || acknowledged, acknowledged },
    };
  }

  insert(text: string, mode: "replace" | "command") {
    return insertIntoComposer(this.doc, text, mode);
  }

  send(readyTimeoutMs: number) {
    return sendComposer(this.doc, readyTimeoutMs);
  }

  attachmentPresent(fileName: string): boolean {
    return findAttachmentIndicator(this.doc, fileName).found;
  }

  verifyAttachment(fileName: string, timeoutMs: number) {
    return verifyAttachment(this.doc, fileName, timeoutMs);
  }

  attachIsolated(content: string, fileName: string, strategy: AttachStrategy) {
    return attachInIsolatedWorld(this.doc, content, fileName, strategy);
  }

  conversationPort(): DomConversationPort {
    return new DomConversationPort(this.doc);
  }

  /** Text length of the last assistant message (used to detect an answer still being generated). */
  lastMessageSignature(): string {
    const last = findAssistantMessageElements(this.doc).at(-1);
    return last ? `${(last.textContent ?? "").length}:${last.querySelectorAll("pre").length}` : "";
  }

  /** Structure-only page report (selector matches, element counts) for fixing selectors. */
  diagnose() {
    return collectPageDiagnostics(this.doc);
  }

  /** True while the site shows its "stop generating" control. */
  generating(): boolean {
    return isGenerating(this.doc);
  }
}
