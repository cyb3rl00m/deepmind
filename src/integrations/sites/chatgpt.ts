/**
 * ChatGPT (chatgpt.com, legacy chat.openai.com).
 *
 * Structure the integration relies on (two renderers are supported):
 *  - current renderer (seen Nov 2026): turns carry `data-conversation-role`,
 *    the answer body is `[data-dil-response]` with `data-dil-message-id`,
 *    code blocks are `div[data-code-block]` with a controls bar
 *    `[data-code-block-controls]` and the code in a `[data-code-block-source]`
 *    / <pre> area;
 *  - previous renderer:
 *  - composer: a ProseMirror contenteditable `#prompt-textarea` inside the
 *    composer <form>; a hidden fallback <textarea> exists and is skipped
 *    because it is not visible;
 *  - messages: `[data-message-author-role="assistant"]` with a stable
 *    `data-message-id`; the answer body is `.markdown`;
 *  - code blocks: a <pre> whose header (language + "Copy code") sits inside
 *    the <pre> before the <code> element;
 *  - send: Enter in the composer or `[data-testid="send-button"]`; while an
 *    answer is generated the button becomes `[data-testid="stop-button"]`,
 *    which must never be clicked.
 */
import type { SiteProfile } from "./site-profile";

export const CHATGPT: SiteProfile = {
  id: "chatgpt",
  name: "ChatGPT",
  hosts: ["chatgpt.com", "chat.openai.com"],
  homeUrl: "https://chatgpt.com/",
  selectors: {
    composer: [
      '#prompt-textarea[contenteditable="true"]',
      'div.ProseMirror[contenteditable="true"]',
      'form div[contenteditable="true"][role="textbox"]',
      'form div[contenteditable="true"]',
      "textarea#prompt-textarea",
      'textarea[name="prompt-textarea"]',
      "form textarea",
    ],
    composerRoot: ['form[data-type="unified-composer"]', "form"],
    fileInput: ['input[type="file"]'],
    // Turn wrappers are section/article[data-turn] (2025–2026); the role attribute is not on every build.
    assistantMessage: [
      '[data-conversation-role="assistant"] [data-dil-response]',
      "[data-dil-response]",
      '[data-conversation-role="assistant"]',
      '[data-message-author-role="assistant"] .markdown',
      '[data-turn="assistant"] .markdown',
      '[data-message-author-role="assistant"] [class*="markdown" i]',
      '[data-turn="assistant"] [class*="markdown" i]',
      '[data-message-author-role="assistant"]',
      '[data-turn="assistant"]',
      '[data-message-model-slug]',
      '[data-testid^="conversation-turn-"] .markdown',
    ],
    userMessage: [
      '[data-conversation-role="user"]',
      '[data-message-author-role="user"]',
      '[data-turn="user"]',
      '[data-testid="collapsible-user-message-root"]',
      ".user-message-bubble-color",
    ],
    codeBlockElement: ["[data-code-block]", "pre", ".cm-editor"],
    thinking: ['[data-testid*="reasoning" i]', '[class*="reasoning-content" i]', '[class*="thoughts-content" i]'],
    codeBlockBanner: [
      "[data-code-block-controls]",
      'pre [class*="code-block-header" i]',
      'pre div[class*="rounded-t" i]',
      "pre div.sticky",
      'pre div[class*="items-center"][class*="justify-between"]',
    ],
    codeBlock: ["[data-code-block]", "pre"],
    lineNumbers: ['[class*="line-number" i]', '[class*="linenumber" i]', ".cm-gutters", '[class*="gutter" i]'],
    sendButton: ['[data-testid="send-button"]', "button#composer-submit-button", 'button[aria-label*="send" i]'],
    notSendButton: [
      '[data-testid="stop-button"]',
      '[aria-label*="stop" i]',
      '[data-testid*="voice" i]',
      '[aria-label*="voice" i]',
      '[aria-label*="dictat" i]',
      '[data-testid*="composer-plus" i]',
    ],
    uploadingIndicator: ['[role="progressbar"]', '[aria-busy="true"]', ".animate-spin", "circle[stroke-dasharray]"],
  },
  messageKeyAttributes: ["data-dil-message-id", "data-chatgpt-selection-message-id", "data-message-id", "data-turn-id"],
  uploadingPattern: /\b\d{1,3}\s?%|uploading|processing/i,
  uploadFailedPattern: /fail|error|unsupported|not supported|too large|invalid|unable to/i,
  conversationIdFromPath(pathname) {
    // /c/<id>, /g/<gpt-or-project>/c/<id>
    const m = /\/c\/([^/?#]+)/.exec(pathname);
    if (m && m[1]) return m[1];
    return null;
  },
};
