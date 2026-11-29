/** Handles requests from the background script inside the chat tab (DeepSeek or ChatGPT). */
import type { ChatSiteAdapter } from "../integrations/chat/chat-adapter";
import { toErrorInfo } from "../shared/errors";
import { fail, ok, type ContentRequest, type ContentResponseMap, type Result } from "../shared/messages";
import type { ExtractionRunner } from "./extraction-runner";

export function createContentHandler(adapter: ChatSiteAdapter, runner: ExtractionRunner) {
  return async function handle(req: ContentRequest): Promise<Result<ContentResponseMap[ContentRequest["type"]]>> {
    try {
      switch (req.type) {
        case "cs/ping":
          return ok(adapter.pageState());
        case "cs/insert":
          return ok(await adapter.insert(req.text, req.mode));
        case "cs/send":
          return ok(await adapter.send(req.readyTimeoutMs));
        case "cs/attachment-check":
          return ok({ present: adapter.attachmentPresent(req.fileName) });
        case "cs/attachment-verify":
          return ok(await adapter.verifyAttachment(req.fileName, req.timeoutMs));
        case "cs/attachment-isolated":
          return ok(adapter.attachIsolated(req.content, req.fileName, req.strategy));
        case "cs/extraction-start":
          await runner.start(req.runId, req.options);
          return ok({ runId: req.runId });
        case "cs/diagnose":
          return ok(adapter.diagnose());
        case "cs/extraction-cancel":
          return ok({ cancelled: runner.cancel(req.runId) });
        default:
          return fail({ code: "UNKNOWN_REQUEST", message: "Unknown request type." });
      }
    } catch (err) {
      return fail(toErrorInfo(err, "INTEGRATION_ERROR"));
    }
  };
}
