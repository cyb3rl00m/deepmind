/** Repository Extraction page: run, live progress, validation summary, preview and download. */
import { parseConversation, summarizeParse } from "../../extraction/file-parser";
import { MessageMirror } from "../../extraction/message-store";
import { buildRepository } from "../../extraction/repository-builder";
import { pastedAnswerToMessage } from "../../extraction/pasted-answer";
import { buildReport, overallHeadline } from "../../extraction/report";
import { generateZip } from "../../extraction/zip-generator";
import { DeepMindError } from "../../shared/errors";
import type { ExtractionEventMessage } from "../../shared/messages";
import type { ExtractionEndStatus, ExtractionProgress, IntegrationErrorInfo, RepositoryResult } from "../../shared/types";
import { extractionOptionsFrom } from "../../settings/settings";
import { call } from "../api";
import { saveBlob } from "../download";
import type { AppState, Store } from "../state";
import { alertBox, errorBox, errorToast, toast } from "./feedback";
import { createFileBrowser } from "./file-browser";
import { button, h, icon, replace } from "./dom";

interface RunState {
  runId: string;
  tabId: number;
  mirror: MessageMirror;
  progress: ExtractionProgress | null;
  lastEventAt: number;
  cancelling: boolean;
}

const PHASE_TEXT: Record<string, string> = {
  starting: "Preparing…",
  "to-top": "Moving to the beginning of the conversation…",
  scanning: "Scanning conversation…",
  paused: "Paused — the chat tab is hidden",
  finishing: "Finishing…",
  done: "Done",
};

function newRunId(): string {
  return typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

function stat(label: string, value: string | number, tone = ""): HTMLDivElement {
  return h("div", { class: `stat ${tone}` }, h("div", { class: "stat-value", text: String(value) }), h("div", { class: "stat-label", text: label }));
}

export function createExtractionView(store: Store) {
  let run: RunState | null = null;
  let repo: RepositoryResult | null = null;
  let collected: MessageMirror | null = null;
  let endStatus: { status: ExtractionEndStatus; error?: IntegrationErrorInfo } | null = null;
  let liveTimer: ReturnType<typeof setTimeout> | null = null;
  let live = { discovered: 0, parsed: 0, duplicates: 0, incompleteOrInvalid: 0 };

  const extractBtn = button("EXTRACT REPOSITORY", () => void start(), { variant: "primary", iconName: "download", large: true });
  const cancelBtn = button("Cancel Extraction", () => void cancel(), { variant: "danger", iconName: "stop" });
  const statusLine = h("div", { class: "headline" });
  const noteLine = h("div", { class: "small muted" });
  const bar = h("div");
  const progressEl = h("div", { class: "progress", attrs: { role: "progressbar", "aria-label": "Extraction progress" } }, bar);
  const counters = h("div", { class: "stats" });
  const progressPanel = h("div", { class: "panel stack hidden" }, h("div", { class: "panel-header" }, h("h2", { text: "DEEPMIND REPOSITORY EXTRACTION" })), statusLine, progressEl, noteLine, counters, h("div", { class: "row" }, cancelBtn));
  const results = h("div", { class: "stack" });
  const browser_ = createFileBrowser();
  const browserWrap = h("div", { class: "stack hidden" }, h("h2", { class: "view-title", text: "Repository preview" }), browser_.root);
  const readiness = h("div");

  // Exact path: the answer's Markdown source, copied with the chat's own Copy button.
  const pasteArea = h("textarea", {
    class: "textarea mono",
    attrs: {
      rows: 8,
      spellcheck: "false",
      "aria-label": "Copied answer",
      placeholder: "Paste the answer here (copied with the Copy button under the answer). Paste several answers one after another to combine them.",
    },
  });
  const pastePanel = h(
    "details",
    { class: "panel stack paste-import" },
    h("summary", { class: "panel-summary", text: "Import a copied answer (exact)" }),
    h("p", {
      class: "small muted",
      text: "Reading the page works when the AI puts every file in its own code block. If it does not (unclosed code blocks turn files into formatted text), use this: click the Copy button under the answer in ChatGPT or DeepSeek, paste it here and rebuild. The copied text is the original Markdown, so file contents come out exactly as the AI wrote them.",
    }),
    pasteArea,
    h(
      "div",
      { class: "row" },
      button("Rebuild from pasted text", () => importPasted(), { variant: "primary", iconName: "download" }),
      button("Clear", () => {
        pasteArea.value = "";
      }),
    ),
  );

  const root = h(
    "section",
    { class: "stack" },
    h(
      "div",
      {},
      h("h1", { class: "view-title" }, h("span", { class: "icon-badge green" }, icon("download", 18)), "Repository Extraction"),
      h("p", { class: "view-subtitle", text: "Collects every file the AI generated in the selected conversation and rebuilds the repository as a ZIP." }),
    ),
    readiness,
    h(
      "div",
      { class: "panel extract-cta" },
      extractBtn,
      h(
        "div",
        { class: "small muted", attrs: { style: "flex:1; min-width:240px" } },
        "DeepMind scrolls the conversation from the first message to the last, reads every answer, and parses DeepMind protocol blocks (plus filename + code block pairs as a fallback). Nothing leaves your browser.",
      ),
    ),
    pastePanel,
    progressPanel,
    results,
    browserWrap,
  );

  // ---------------------------------------------------------------- helpers

  function setRunning(v: boolean) {
    store.set({ extractionRunning: v });
  }

  function renderProgress() {
    if (!run) return;
    const p = run.progress;
    progressPanel.classList.remove("hidden");
    statusLine.textContent = `Status: ${run.cancelling ? "Cancelling…" : p ? PHASE_TEXT[p.phase] ?? p.phase : "Starting…"}`;
    noteLine.textContent = p ? p.note : "Connecting to the chat tab…";
    if (p && p.fraction !== null && p.phase !== "to-top") {
      progressEl.classList.remove("indeterminate");
      bar.style.width = `${Math.round(p.fraction * 100)}%`;
      progressEl.setAttribute("aria-valuenow", String(Math.round(p.fraction * 100)));
    } else {
      progressEl.classList.add("indeterminate");
      bar.style.width = "";
      progressEl.removeAttribute("aria-valuenow");
    }
    const scroll = p && p.scrollHeight > 0 ? `${p.scrollTop.toLocaleString()} / ${p.scrollHeight.toLocaleString()} px` : "—";
    replace(
      counters,
      stat("Messages examined", run.mirror.size),
      stat("Files discovered", live.discovered),
      stat("Files parsed", live.parsed, "ok"),
      stat("Duplicates detected", live.duplicates),
      stat("Incomplete / invalid", live.incompleteOrInvalid, live.incompleteOrInvalid ? "warn" : ""),
      stat("Scroll position", scroll, "compact"),
    );
    cancelBtn.disabled = run.cancelling;
  }

  function scheduleLiveParse() {
    if (liveTimer) return;
    liveTimer = setTimeout(() => {
      liveTimer = null;
      if (!run) return;
      live = summarizeParse(parseConversation(run.mirror.list(), { legacy: store.get().settings.extraction.legacyParsing }));
      renderProgress();
    }, 600);
  }

  function rebuild() {
    if (!collected) return;
    const s = store.get().settings.extraction;
    const parse = parseConversation(collected.list(), { legacy: s.legacyParsing });
    repo = buildRepository(parse, {
      duplicateStrategy: s.duplicateStrategy,
      includeIncomplete: s.includeIncomplete,
      includeUnsupported: s.includeUnsupported,
      legacyParsing: s.legacyParsing,
      requireGitHubBaseline: s.requireGitHubBaseline,
    });
    renderResults();
  }

  async function downloadZip() {
    if (!repo) return;
    let blob: Blob;
    let fileName: string;
    try {
      const out = await generateZip(repo);
      blob = new Blob([out.data as BlobPart], { type: "application/zip" });
      fileName = out.fileName;
    } catch (err) {
      errorToast(new DeepMindError("ZIP_FAILED", err instanceof Error ? err.message : String(err)).toInfo());
      return;
    }
    try {
      const outcome = await saveBlob(blob, fileName);
      if (outcome.state === "complete") toast(`Saved ${outcome.filename} (${repo.stats.includedInZip} files).`, "ok", 6000);
      else toast("Download cancelled.", "info");
    } catch (err) {
      errorToast(err instanceof DeepMindError ? err.toInfo() : new DeepMindError("DOWNLOAD_BLOCKED", String(err)).toInfo());
    }
  }

  async function downloadReport() {
    if (!repo) return;
    try {
      const outcome = await saveBlob(new Blob([buildReport(repo)], { type: "text/markdown" }), `${repo.projectName}-extraction-report.md`);
      if (outcome.state === "complete") toast(`Saved ${outcome.filename}`, "ok");
      else toast("Download cancelled.", "info");
    } catch (err) {
      errorToast(err instanceof DeepMindError ? err.toInfo() : new DeepMindError("DOWNLOAD_BLOCKED", String(err)).toInfo());
    }
  }

  function renderResults() {
    const nodes: Node[] = [];
    const showDetails = store.get().settings.diagnostics.showIntegrationErrors;
    if (endStatus) {
      if (endStatus.status === "cancelled") nodes.push(alertBox("info", "Extraction cancelled", "The results below only include messages collected before cancelling."));
      if (endStatus.status === "timeout") nodes.push(alertBox("warn", "Extraction timed out", "The time limit (Settings → Extraction) was reached. Results include only messages collected so far."));
      if (endStatus.status === "error" && endStatus.error) {
        nodes.push(errorBox(endStatus.error, showDetails));
        if (collected && collected.size > 0) nodes.push(alertBox("info", "Collected content was kept", `${collected.size} messages read before the error are included below.`));
      }
    }
    if (repo) {
      const s = repo.stats;
      const tone = repo.overall === "complete" ? "ok" : repo.overall === "empty" ? "err" : "warn";
      const body =
        repo.overall === "complete"
          ? `All ${s.includedInZip} files were extracted completely and are ready to download.`
          : repo.overall === "empty"
            ? "No repository files were found. Make sure GitHub Mode was active when the AI generated the code, or send /export-ready and extract again."
            : "The repository ZIP is available, but it may be incomplete. Review the extraction report before uploading to GitHub.";
      nodes.push(alertBox(tone, overallHeadline(repo), body));
      nodes.push(
        h(
          "div",
          { class: "panel stack" },
          h("div", { class: "panel-header" }, h("h2", { text: `${repo.projectName}` }), h("span", { class: "spacer" }), h("span", { class: "small muted", text: `${s.messagesExamined} assistant ${s.messagesExamined === 1 ? "message" : "messages"} examined` })),
          h(
            "div",
            { class: "stats" },
            stat("Files discovered", s.filesDiscovered),
            stat("Files extracted", s.filesExtracted, "ok"),
            stat("In ZIP", s.includedInZip),
            stat("Incomplete", s.incomplete, s.incomplete ? "warn" : ""),
            stat("Conflicting", s.conflicting, s.conflicting ? "warn" : ""),
            stat("Unsupported", s.unsupported, s.unsupported ? "err" : ""),
            stat("Not found", s.notFound, s.notFound ? "warn" : ""),
            stat("Duplicates", s.duplicates),
          ),
          repo.baseline.length
            ? h(
                "div",
                { class: "stack baseline" },
                h("div", { class: "small muted", text: "GitHub repository checklist" }),
                h(
                  "div",
                  { class: "row wrap" },
                  repo.baseline.map((b) =>
                    h("span", {
                      class: `pill ${b.present ? "ok" : b.required ? "err" : ""}`,
                      text: `${b.present ? "✓" : "✗"} ${b.label}`,
                      title: b.present ? `Found: ${b.matched}` : b.required ? "Required — send /export-ready in the chat" : "Recommended",
                    }),
                  ),
                ),
              )
            : null,
          repo.issues.length
            ? h(
                "details",
                { attrs: { open: repo.overall !== "complete" } },
                h("summary", { text: `${repo.issues.length} ${repo.issues.length === 1 ? "warning" : "warnings"}` }),
                h("ul", { class: "issues" }, repo.issues.slice(0, 60).map((i) => h("li", { text: i })), repo.issues.length > 60 ? h("li", { text: `… ${repo.issues.length - 60} more in the report` }) : null),
              )
            : null,
          h(
            "div",
            { class: "row" },
            button(`Download ${repo.projectName}.zip`, () => void downloadZip(), { variant: "primary", iconName: "download", disabled: s.includedInZip === 0, title: "Save the reconstructed repository as a ZIP archive" }),
            button("Download report", () => void downloadReport(), { iconName: "report", title: "Markdown report with every file's status and all warnings" }),
            button("Re-validate with current settings", () => rebuild(), { variant: "ghost", iconName: "refresh", title: "Rebuild using the current duplicate/incomplete settings without scrolling again" }),
          ),
        ),
      );
    }
    replace(results, nodes);
    browserWrap.classList.toggle("hidden", !repo || repo.files.length === 0);
    browser_.setRepository(repo);
  }

  function finish(status: ExtractionEndStatus, error?: IntegrationErrorInfo) {
    if (!run) return;
    collected = run.mirror;
    endStatus = { status, error };
    run = null;
    if (liveTimer) clearTimeout(liveTimer);
    liveTimer = null;
    progressPanel.classList.add("hidden");
    setRunning(false);
    rebuild();
    if (repo && status === "completed") {
      toast(repo.overall === "complete" ? "Extraction completed." : "Extraction completed with warnings.", repo.overall === "complete" ? "ok" : "warn");
    }
    if (store.get().settings.general.autoOpenResultsAfterExtraction) results.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  // ---------------------------------------------------------------- actions

  function importPasted() {
    if (run) {
      toast("Wait until the running extraction has finished.", "warn");
      return;
    }
    const text = pasteArea.value;
    if (!text.trim()) {
      toast("Paste an answer first.", "warn");
      return;
    }
    const message = pastedAnswerToMessage(text);
    const mirror = new MessageMirror();
    mirror.apply([message.key], [message]);
    collected = mirror;
    endStatus = { status: "completed" };
    rebuild();
    if (!repo || repo.files.length === 0) {
      toast("No files found in the pasted text. Copy the whole answer with the Copy button under it.", "warn", 6000);
      return;
    }
    toast(
      repo.overall === "complete" ? `Rebuilt ${repo.projectName} from the pasted answer.` : `Rebuilt ${repo.projectName} from the pasted answer, with warnings.`,
      repo.overall === "complete" ? "ok" : "warn",
    );
    results.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  async function start() {
    const s = store.get();
    if (run) return;
    if (s.selectedTabId === null || s.connection !== "connected") {
      toast("Select a connected DeepSeek or ChatGPT tab first.", "warn");
      return;
    }
    run = { runId: newRunId(), tabId: s.selectedTabId, mirror: new MessageMirror(), progress: null, lastEventAt: Date.now(), cancelling: false };
    live = { discovered: 0, parsed: 0, duplicates: 0, incompleteOrInvalid: 0 };
    repo = null;
    endStatus = null;
    renderResults();
    setRunning(true);
    renderProgress();
    const r = await call("extraction/start", { tabId: run.tabId, runId: run.runId, options: extractionOptionsFrom(s.settings) });
    if (!r.ok && run) {
      const failedRun = run;
      run = null;
      progressPanel.classList.add("hidden");
      setRunning(false);
      endStatus = { status: "error", error: r.error };
      collected = failedRun.mirror;
      repo = null;
      renderResults();
    }
  }

  async function cancel() {
    if (!run) return;
    run.cancelling = true;
    renderProgress();
    const r = await call("extraction/cancel", { tabId: run.tabId, runId: run.runId });
    if (!r.ok) finish("cancelled", r.error); // page unreachable: finish locally with what we have
  }

  function handleEvent(msg: ExtractionEventMessage) {
    if (!run || msg.runId !== run.runId) return;
    run.lastEventAt = Date.now();
    const ev = msg.event;
    if (ev.kind === "progress") {
      run.progress = ev.progress;
      renderProgress();
    } else if (ev.kind === "messages") {
      run.mirror.apply(ev.order, ev.added);
      scheduleLiveParse();
      renderProgress();
    } else if (ev.kind === "done") {
      finish(ev.status, ev.error);
    }
  }

  /** Called when the target tab is closed or navigates away. */
  function tabGone(tabId: number) {
    if (run && run.tabId === tabId) finish("error", new DeepMindError("TAB_CLOSED").toInfo());
  }

  // Watchdog: if the page stops answering (reload, crash), finish with the content collected so far.
  setInterval(() => {
    if (run && Date.now() - run.lastEventAt > 25_000) {
      finish("error", new DeepMindError("CONTENT_SCRIPT_UNAVAILABLE", "the chat page stopped responding during extraction").toInfo());
    }
  }, 5000);

  function update(s: AppState) {
    extractBtn.disabled = s.extractionRunning || s.connection !== "connected";
    replace(
      readiness,
      s.connection !== "connected" && !s.extractionRunning
        ? alertBox("warn", "No chat is connected", "Open the DeepSeek or ChatGPT conversation that contains the generated repository and select its tab in the header.")
        : null,
    );
  }

  return { root, update, handleEvent, tabGone, rebuild };
}
