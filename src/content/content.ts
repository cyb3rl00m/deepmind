/**
 * DeepMind content script for chat.deepseek.com and chatgpt.com.
 * The site profile is chosen from the page hostname by ChatSiteAdapter.
 *
 * Only reacts to explicit requests from the extension (sent after a user
 * action in the dashboard). It never reads cookies, storage or network data,
 * and it reads conversation content only during an extraction the user started.
 */
import { ChatSiteAdapter } from "../integrations/chat/chat-adapter";
import { isContentRequest } from "../shared/messages";
import { createContentHandler } from "./message-handler";
import { ExtractionRunner } from "./extraction-runner";

const FLAG = "__deepmindContentScriptLoaded";
const scope = globalThis as unknown as Record<string, unknown>;

if (!scope[FLAG]) {
  scope[FLAG] = true;
  const adapter = new ChatSiteAdapter(document);
  const runner = new ExtractionRunner(adapter, (msg) => {
    browser.runtime.sendMessage(msg).catch(() => {
      /* dashboard closed: events are dropped, the run continues */
    });
  });
  const handle = createContentHandler(adapter, runner);
  browser.runtime.onMessage.addListener((message: unknown) => {
    if (!isContentRequest(message)) return undefined;
    return handle(message);
  });
}
