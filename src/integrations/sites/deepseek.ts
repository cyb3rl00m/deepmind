/**
 * DeepSeek (chat.deepseek.com). Every lookup tries the candidates in order
 * and the shared integration falls back to structural heuristics, so a
 * single renamed class does not break the integration.
 */
import type { SiteProfile } from "./site-profile";

export const DEEPSEEK: SiteProfile = {
  id: "deepseek",
  name: "DeepSeek",
  hosts: ["chat.deepseek.com"],
  homeUrl: "https://chat.deepseek.com/",
  selectors: {
    composer: [
      "textarea#chat-input",
      'textarea[placeholder*="DeepSeek" i]',
      'textarea[placeholder*="message" i]',
      "textarea",
      'div[contenteditable="true"][role="textbox"]',
      'div[contenteditable="true"]',
    ],
    composerRoot: [],
    fileInput: ['input[type="file"]'],
    // DeepSeek's design system prefixes classes with "ds-".
    assistantMessage: [".ds-markdown", '[data-role="assistant"]', '[class*="assistant" i] [class*="markdown" i]', '[class*="markdown" i]'],
    userMessage: ['[data-role="user"]', '[class*="user-message" i]'],
    codeBlockElement: ["pre"],
    thinking: [".ds-think-content", '[class*="think-content" i]', '[class*="thinking-content" i]', '[class*="reasoning-content" i]'],
    codeBlockBanner: [".md-code-block-banner", '[class*="code-block-banner" i]', '[class*="code-header" i]', '[class*="codeblock-header" i]'],
    codeBlock: [".md-code-block", '[class*="code-block" i]'],
    lineNumbers: ['[class*="line-number" i]', '[class*="linenumber" i]', '[class*="gutter" i]'],
    sendButton: ['[aria-label*="send" i]', 'button[type="submit"]', '[data-testid*="send" i]'],
    notSendButton: ['[aria-label*="stop" i]', '[data-testid*="stop" i]', '[aria-label*="voice" i]'],
    uploadingIndicator: ['[role="progressbar"]', '[aria-busy="true"]'],
  },
  messageKeyAttributes: ["data-message-id", "data-msg-id", "data-virtual-list-item-key", "data-item-key", "data-key", "data-index", "data-item-index"],
  uploadingPattern: /\b\d{1,3}\s?%|upload|parsing|processing|reading|解析|上传|读取/i,
  uploadFailedPattern: /fail|error|unsupported|not supported|too large|invalid|失败|错误|不支持/i,
  conversationIdFromPath(pathname) {
    const m = /\/chat\/s\/([^/?#]+)/.exec(pathname);
    if (m && m[1]) return m[1];
    return pathname === "/" || pathname === "" ? null : pathname;
  },
};
