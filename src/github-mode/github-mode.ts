/**
 * GitHub Mode: loading the bundled prompt and building activation messages.
 */
import { ACK_TOKEN, ACTIVATION_SIGNATURE, GITHUB_MODE_FILE_NAME, GITHUB_MODE_RESOURCE_PATH } from "../shared/constants";
import { DeepMindError } from "../shared/errors";

export type Fetcher = (url: string) => Promise<{ ok: boolean; status: number; text(): Promise<string> }>;

/** Loads src/prompts/github-mode.md as packaged in the extension. */
export async function loadGitHubModePrompt(
  resolveUrl: (path: string) => string = (p) => browser.runtime.getURL(p),
  fetchImpl: Fetcher = (u) => fetch(u),
): Promise<string> {
  let res;
  try {
    res = await fetchImpl(resolveUrl(GITHUB_MODE_RESOURCE_PATH));
  } catch (err) {
    throw new DeepMindError("PROMPT_LOAD_FAILED", err instanceof Error ? err.message : String(err));
  }
  if (!res.ok) throw new DeepMindError("PROMPT_LOAD_FAILED", `HTTP ${res.status}`);
  const text = await res.text();
  validatePrompt(text);
  return text;
}

export function validatePrompt(text: string): void {
  if (!text.trim()) throw new DeepMindError("PROMPT_LOAD_FAILED", "prompt file is empty");
  if (!text.includes("<<<DEEPMIND:FILE:START>>>") || !text.includes(ACK_TOKEN)) {
    throw new DeepMindError("PROMPT_LOAD_FAILED", "prompt file does not contain the DeepMind protocol");
  }
}

/** The two rules models most often skip, repeated in every activation message. */
export const REPOSITORY_REMINDER =
  "Every project must be a complete GitHub repository — README.md, LICENSE, .gitignore, tests, CI workflow and the other baseline files of section 8.1 — even when the program itself is a single file. Put every file in its own protocol block opened with four backticks and the info string deepmind (````deepmind).";

/** Short message sent together with the attached GitHub Mode.md file. */
export function buildAttachmentActivationMessage(): string {
  return [
    ACTIVATION_SIGNATURE,
    `Read the attached file "${GITHUB_MODE_FILE_NAME}" completely. It contains your operating instructions for the rest of this conversation.`,
    "Enter GitHub Mode now and follow the DEEPMIND-PROTOCOL/1 file-output protocol exactly as specified in that file.",
    REPOSITORY_REMINDER,
    "Reply only with the acknowledgement described in section 10 of the file, then wait for my first request.",
  ].join("\n");
}

/** Full activation message used when attaching the file is not possible. */
export function buildInlineActivationMessage(prompt: string): string {
  return [
    ACTIVATION_SIGNATURE,
    `Attaching files was not possible, so the complete content of "${GITHUB_MODE_FILE_NAME}" is included below between the BEGIN and END lines.`,
    "Read all of it. It contains your operating instructions for the rest of this conversation. Enter GitHub Mode now and follow the DEEPMIND-PROTOCOL/1 file-output protocol exactly.",
    REPOSITORY_REMINDER,
    "Reply only with the acknowledgement described in section 10, then wait for my first request.",
    "",
    `===== BEGIN ${GITHUB_MODE_FILE_NAME} =====`,
    prompt.trim(),
    `===== END ${GITHUB_MODE_FILE_NAME} =====`,
  ].join("\n");
}

/** True when a text (e.g. a user message) is a DeepMind activation message. */
export function isActivationText(text: string): boolean {
  return text.includes(ACTIVATION_SIGNATURE);
}

/** True when an assistant reply contains the GitHub Mode acknowledgement. */
export function isAcknowledgement(text: string): boolean {
  return text.includes(ACK_TOKEN);
}
