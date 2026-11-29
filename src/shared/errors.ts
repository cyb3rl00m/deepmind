import type { IntegrationErrorInfo } from "./types";

/**
 * Every user-visible failure has a specific code, an explanation and, where
 * possible, a recovery action. Generic "something went wrong" messages are
 * deliberately avoided.
 */
export const ERRORS = {
  NO_CHAT_TAB: {
    message: "No DeepSeek or ChatGPT tab is open.",
    recovery: "Open https://chat.deepseek.com/ or https://chatgpt.com/ in a Firefox tab, sign in, then press Refresh in DeepMind.",
  },
  TAB_CLOSED: {
    message: "The selected chat tab was closed or no longer exists.",
    recovery: "Choose another chat tab from the tab selector in the header.",
  },
  WRONG_SITE: {
    message: "The selected tab is not on DeepSeek or ChatGPT.",
    recovery: "Navigate the tab back to https://chat.deepseek.com/ or https://chatgpt.com/, or pick another tab.",
  },
  NO_HOST_PERMISSION: {
    message: "DeepMind does not have permission to access chat.deepseek.com or chatgpt.com.",
    recovery: "Click \"Grant site access\" in Settings → Diagnostics, or allow the site in about:addons → DeepMind → Permissions.",
  },
  CONTENT_SCRIPT_UNAVAILABLE: {
    message: "DeepMind could not connect to the chat page.",
    recovery: "Reload the chat tab (F5) and try again. Private windows require allowing DeepMind in private windows.",
  },
  PAGE_LOADING: {
    message: "The chat is still loading — the message box is not available yet.",
    recovery: "Wait until the chat has fully loaded and you are signed in, then try again.",
  },
  COMPOSER_NOT_FOUND: {
    message: "The chat message box could not be found on the page.",
    recovery: "Make sure a chat is open and you are signed in. If the site changed its layout, see docs/TROUBLESHOOTING.md.",
  },
  INSERT_FAILED: {
    message: "Text could not be written into the chat message box.",
    recovery: "Click into the chat message box once, then try again.",
  },
  SEND_NOT_CONFIRMED: {
    message: "DeepMind pressed send, but the chat did not accept the message.",
    recovery: "The text is still in the message box — review it and press Enter in the chat yourself.",
  },
  PROMPT_LOAD_FAILED: {
    message: "The bundled GitHub Mode.md could not be loaded from the extension package.",
    recovery: "Reinstall or rebuild the extension (npm run build).",
  },
  ATTACHMENT_UNAVAILABLE: {
    message: "The chat did not accept GitHub Mode.md as an attachment.",
    recovery: "Enable \"Use inline prompt fallback\" in Settings, or download GitHub Mode.md from the GitHub Mode page and attach it manually.",
  },
  ACTIVATION_IN_PROGRESS: {
    message: "An activation is already running for this tab.",
    recovery: "Wait for it to finish.",
  },
  GENERATING: {
    message: "The AI is still generating a response.",
    recovery: "Wait until the response is finished, then start the extraction again.",
  },
  SCROLLER_NOT_FOUND: {
    message: "The scrollable conversation area could not be identified.",
    recovery: "Open a conversation that contains messages. See docs/TROUBLESHOOTING.md → Automatic scrolling.",
  },
  NO_MESSAGES: {
    message: "No assistant messages were found in this conversation.",
    recovery:
      "Open the conversation that contains the generated repository and reload the tab (F5). If it still fails, the site changed its layout: create a page structure report in Settings → Diagnostics and send it to the developer.",
  },
  SCROLL_STUCK: {
    message: "The conversation stopped scrolling before its end was reached.",
    recovery: "Increase the scroll delay in Settings → Extraction and try again. Already collected content was kept.",
  },
  CONVERSATION_CHANGED: {
    message: "The chat tab switched to another conversation during extraction.",
    recovery: "Stay on the conversation until extraction finishes. Content collected before the switch was kept.",
  },
  EXTRACTION_RUNNING: {
    message: "An extraction is already running in this tab.",
    recovery: "Wait for it to finish or cancel it.",
  },
  ZIP_FAILED: {
    message: "The ZIP archive could not be generated.",
    recovery: "Try again; if it keeps failing, enable diagnostic logging and check the log in Settings → Diagnostics.",
  },
  DOWNLOAD_BLOCKED: {
    message: "Firefox blocked or cancelled the download.",
    recovery: "Check Firefox download settings (Settings → General → Downloads) and try again.",
  },
  INVALID_COMMAND: {
    message: "This command needs additional context.",
    recovery: "Type the context in the field above the command buttons.",
  },
  INTEGRATION_ERROR: {
    message: "DeepMind could not complete the operation on the chat page.",
    recovery: "Reload the chat tab and try again. Enable diagnostic logging in Settings for details.",
  },
  UNKNOWN_REQUEST: {
    message: "DeepMind received a request it does not understand.",
    recovery: "Reload the extension (about:debugging → Reload) so all parts run the same version.",
  },
} as const satisfies Record<string, { message: string; recovery?: string }>;

export type ErrorCode = keyof typeof ERRORS;

export class DeepMindError extends Error {
  readonly code: ErrorCode;
  readonly recovery?: string;
  readonly detail?: string;

  constructor(code: ErrorCode, detail?: string) {
    const base = ERRORS[code];
    super(detail ? `${base.message} (${detail})` : base.message);
    this.name = "DeepMindError";
    this.code = code;
    this.recovery = base.recovery;
    this.detail = detail;
  }

  toInfo(): IntegrationErrorInfo {
    return { code: this.code, message: this.message, recovery: this.recovery };
  }
}

export function toErrorInfo(err: unknown, fallbackCode: ErrorCode = "UNKNOWN_REQUEST"): IntegrationErrorInfo {
  if (err instanceof DeepMindError) return err.toInfo();
  if (err && typeof err === "object" && "code" in err && "message" in err) {
    const e = err as { code: string; message: string; recovery?: string };
    if (typeof e.code === "string" && e.code in ERRORS) {
      return { code: e.code, message: e.message, recovery: e.recovery };
    }
  }
  const raw = err instanceof Error ? err.message : String(err);
  if (/Receiving end does not exist|Could not establish connection/i.test(raw)) {
    return new DeepMindError("CONTENT_SCRIPT_UNAVAILABLE").toInfo();
  }
  if (/Missing host permission|host permission/i.test(raw)) {
    return new DeepMindError("NO_HOST_PERMISSION").toInfo();
  }
  if (/Invalid tab ID|No tab with id/i.test(raw)) {
    return new DeepMindError("TAB_CLOSED").toInfo();
  }
  const base = ERRORS[fallbackCode];
  return { code: fallbackCode, message: `${base.message} Details: ${raw}`, recovery: base.recovery };
}
