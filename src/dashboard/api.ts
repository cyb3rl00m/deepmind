/** Typed client for requests from the dashboard to the background script. */
import type { BackgroundRequest, BackgroundResponseMap, Result } from "../shared/messages";
import { toErrorInfo } from "../shared/errors";

type RequestOf<T extends BackgroundRequest["type"]> = Omit<Extract<BackgroundRequest, { type: T }>, "target" | "type">;

export async function call<T extends BackgroundRequest["type"]>(type: T, payload: RequestOf<T> = {} as RequestOf<T>): Promise<Result<BackgroundResponseMap[T]>> {
  try {
    const res = (await browser.runtime.sendMessage({ target: "background", type, ...payload })) as Result<BackgroundResponseMap[T]> | undefined;
    if (!res) return { ok: false, error: { code: "UNKNOWN_REQUEST", message: "The background script did not answer.", recovery: "Reload the extension in about:debugging or about:addons." } };
    return res;
  } catch (err) {
    return { ok: false, error: toErrorInfo(err, "UNKNOWN_REQUEST") };
  }
}
