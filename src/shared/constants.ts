/** Application-wide constants. */

export const APP_NAME = "DeepMind";

export const APP_VERSION: string =
  typeof __DEEPMIND_VERSION__ !== "undefined" ? __DEEPMIND_VERSION__ : "0.0.0-test";

/** Name the GitHub Mode prompt is attached under in the chat. */
export const GITHUB_MODE_FILE_NAME = "GitHub Mode.md";

/** Location of the bundled prompt inside the extension package. */
export const GITHUB_MODE_RESOURCE_PATH = "prompts/github-mode.md";

/** Dashboard page inside the extension package. */
export const DASHBOARD_PATH = "dashboard/dashboard.html";

/** Content script file, used for programmatic injection into already-open tabs. */
export const CONTENT_SCRIPT_PATH = "content/content.js";

/** Protocol markers (DEEPMIND-PROTOCOL/1). Keep in sync with src/prompts/github-mode.md. */
export const MARKERS = {
  TREE_START: "<<<DEEPMIND:TREE:START>>>",
  TREE_END: "<<<DEEPMIND:TREE:END>>>",
  FILE_START: "<<<DEEPMIND:FILE:START>>>",
  FILE_END: "<<<DEEPMIND:FILE:END>>>",
  CONTENT_START: "<<<DEEPMIND:CONTENT:START>>>",
  CONTENT_END: "<<<DEEPMIND:CONTENT:END>>>",
  STATUS_START: "<<<DEEPMIND:STATUS:START>>>",
  STATUS_END: "<<<DEEPMIND:STATUS:END>>>",
  MODE_ACTIVE: "<<<DEEPMIND:MODE:ACTIVE>>>",
} as const;

/** Text DeepMind puts at the top of every activation message (used to detect activation in a conversation). */
export const ACTIVATION_SIGNATURE = "[DEEPMIND GITHUB MODE ACTIVATION]";

/** Substring of the acknowledgement marker; searched in assistant output to confirm GitHub Mode. */
export const ACK_TOKEN = "DEEPMIND:MODE:ACTIVE";

export const DEFAULT_PROJECT_NAME = "ExtractedRepository";

/** Storage keys. */
export const STORAGE_KEYS = {
  settings: "deepmind.settings",
  windowState: "deepmind.windowState",
  activation: "deepmind.activation",
  dashboardWindowId: "deepmind.dashboardWindowId",
  lastChatTab: "deepmind.lastChatTab",
} as const;
