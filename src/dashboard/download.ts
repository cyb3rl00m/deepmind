/**
 * Saves a Blob through the downloads API and reports the real outcome:
 * success is only announced when Firefox reports the download as complete.
 */
import { DeepMindError } from "../shared/errors";

export type DownloadOutcome = { state: "complete"; filename: string } | { state: "cancelled" };

function waitForDownload(id: number): Promise<browser.downloads.DownloadItem> {
  return new Promise((resolve, reject) => {
    const listener = async (delta: browser.downloads._OnChangedDownloadDelta) => {
      if (delta.id !== id || !delta.state) return;
      if (delta.state.current === "complete" || delta.state.current === "interrupted") {
        browser.downloads.onChanged.removeListener(listener);
        const [item] = await browser.downloads.search({ id });
        if (item) resolve(item);
        else reject(new Error("download disappeared"));
      }
    };
    browser.downloads.onChanged.addListener(listener);
  });
}

export async function saveBlob(blob: Blob, filename: string): Promise<DownloadOutcome> {
  const url = URL.createObjectURL(blob);
  try {
    let id: number;
    try {
      id = await browser.downloads.download({ url, filename, saveAs: true, conflictAction: "uniquify" });
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (/cancel/i.test(msg)) return { state: "cancelled" };
      throw new DeepMindError("DOWNLOAD_BLOCKED", msg);
    }
    const item = await waitForDownload(id);
    if (item.state === "complete") return { state: "complete", filename: item.filename.split(/[\\/]/).pop() ?? filename };
    if (item.error === "USER_CANCELED") return { state: "cancelled" };
    throw new DeepMindError("DOWNLOAD_BLOCKED", item.error ?? "interrupted");
  } finally {
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
  }
}
