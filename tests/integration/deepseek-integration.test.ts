// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { ChatSiteAdapter } from "../../src/integrations/chat/chat-adapter";
import { readVisibleMessages } from "../../src/integrations/chat/message-reader";
import { insertIntoComposer, sendComposer, findComposer } from "../../src/integrations/chat/composer";
import { deepmindAttachInPage, verifyAttachment, attachArgs } from "../../src/integrations/chat/attachment";
import { DomConversationPort, findConversationScroller } from "../../src/integrations/chat/conversation-scroller";
import { conversationIdFromUrl, isSupportedUrl } from "../../src/integrations/sites/registry";
import { DEEPSEEK } from "../../src/integrations/sites/deepseek";
import { createContentHandler } from "../../src/content/message-handler";
import { ExtractionRunner } from "../../src/content/extraction-runner";
import { parseConversation } from "../../src/extraction/file-parser";
import { buildRepository } from "../../src/extraction/repository-builder";
import { MessageStore } from "../../src/extraction/message-store";
import { buildCommandText } from "../../src/github-mode/command-registry";
import type { ExtractionEventMessage } from "../../src/shared/messages";
import { installDataTransferPolyfill, installMockDeepSeek } from "./mock-deepseek";

const OPTIONS = { stepRatio: 0.6, delayMs: 20, timeoutMs: 10_000, restoreScroll: true };

describe("DeepSeek page detection", () => {
  beforeEach(() => installMockDeepSeek());

  it("detects supported pages and the conversation id", () => {
    expect(isSupportedUrl("https://chat.deepseek.com/a/chat/s/abc")).toBe(true);
    expect(isSupportedUrl("https://example.com/")).toBe(false);
    expect(isSupportedUrl("http://chat.deepseek.com/")).toBe(false);
    expect(isSupportedUrl("https://chat.deepseek.com.evil.com/")).toBe(false);
    expect(conversationIdFromUrl("https://chat.deepseek.com/a/chat/s/abc123")).toBe("abc123");
    expect(conversationIdFromUrl("https://chat.deepseek.com/")).toBeNull();
  });

  it("reports page state including GitHub Mode activation and acknowledgement", () => {
    const state = new ChatSiteAdapter(document).pageState();
    expect(state.supported).toBe(true);
    expect(state.composerFound).toBe(true);
    expect(state.conversationId).toBe("abc123");
    expect(state.assistantMessages).toBe(2); // reasoning block excluded
    expect(state.githubMode).toEqual({ activationSent: true, acknowledged: true });
  });

  it("reports inactive GitHub Mode in a fresh conversation", () => {
    document.querySelectorAll(".user-row, .assistant-row").forEach((n) => n.remove());
    const state = new ChatSiteAdapter(document).pageState();
    expect(state.githubMode).toEqual({ activationSent: false, acknowledged: false });
    expect(state.assistantMessages).toBe(0);
  });

  it("handles pages without a composer (still loading / unsupported layout)", async () => {
    document.body.innerHTML = "<div>Loading…</div>";
    const adapter = new ChatSiteAdapter(document);
    expect(adapter.pageState().composerFound).toBe(false);
    const handler = createContentHandler(adapter, new ExtractionRunner(adapter, () => {}));
    const r = await handler({ target: "content", type: "cs/insert", text: "/debug", mode: "command" });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error.code).toBe("COMPOSER_NOT_FOUND");
  });
});

describe("message reading and extraction from the mock DeepSeek DOM", () => {
  beforeEach(() => installMockDeepSeek());

  it("reads answers with exact code text and reconstructs the repository", () => {
    const visible = readVisibleMessages(document);
    expect(visible).toHaveLength(2);
    expect(visible[1]!.domKey).toBe("data-virtual-list-item-key=a2");
    const store = new MessageStore();
    store.ingest(visible);
    // The fixture is a minimal project without LICENSE / .gitignore: reported, but not blocking here.
    expect(buildRepository(parseConversation(store.list())).overall).toBe("warnings");
    const repo = buildRepository(parseConversation(store.list()), { requireGitHubBaseline: false });
    expect(repo.projectName).toBe("HelloTS");
    expect(repo.overall).toBe("complete");
    expect(repo.issues.some((i) => /Missing standard GitHub repository files: LICENSE, \.gitignore/.test(i))).toBe(true);
    expect(repo.files.map((f) => f.path)).toEqual(["package.json", "README.md", "src/main.ts"]);
    const main = repo.files.find((f) => f.path === "src/main.ts")!;
    expect(main.content).toBe('const greet = (name: string) => `Hello, ${name}!`;\nconsole.log(greet("World"));\n');
    expect(repo.files.find((f) => f.path === "README.md")!.content).toBe("# HelloTS\n\n```bash\nnpm start\n```\n");
    expect(repo.files.find((f) => f.path === "package.json")!.content).toContain('"start": "tsx src/main.ts"');
  });

  it("excludes reasoning output and code-block banners", () => {
    const texts = readVisibleMessages(document).flatMap((m) => m.segments.map((s) => s.text));
    expect(texts.join("\n")).not.toContain("Thinking:");
    expect(texts.join("\n")).not.toMatch(/\bCopy\b|\bDownload\b/);
    const codeSegs = readVisibleMessages(document)[1]!.segments.filter((s) => s.kind === "code");
    expect(codeSegs).toHaveLength(5);
    expect(codeSegs.every((s) => s.lang === "deepmind")).toBe(true);
  });

  it("locates the conversation scroller and exposes scroll metrics", () => {
    const el = document.querySelector<HTMLElement>(".chat-scroll")!;
    let top = 0;
    Object.defineProperty(el, "scrollHeight", { configurable: true, get: () => 2000 });
    Object.defineProperty(el, "clientHeight", { configurable: true, get: () => 600 });
    Object.defineProperty(el, "scrollTop", { configurable: true, get: () => top, set: (v: number) => (top = v) });
    el.scrollTo = ((o: ScrollToOptions) => (top = Math.min(1400, Math.max(0, o.top ?? 0)))) as typeof el.scrollTo;
    expect(findConversationScroller(document)).toBe(el);
    const port = new DomConversationPort(document);
    port.scrollTo(500);
    expect(port.metrics()).toEqual({ scrollTop: 500, scrollHeight: 2000, clientHeight: 600 });
    expect(port.snapshot()).toHaveLength(2);
    expect(port.conversationChanged()).toBe(false);
  });

  it("runs a full extraction through the content-script runner and streams events", async () => {
    const adapter = new ChatSiteAdapter(document);
    const events: ExtractionEventMessage[] = [];
    const runner = new ExtractionRunner(adapter, (m) => events.push(m));
    const handler = createContentHandler(adapter, runner);
    const r = await handler({ target: "content", type: "cs/extraction-start", runId: "run-1", options: OPTIONS });
    expect(r.ok).toBe(true);
    const start = Date.now();
    while (!events.some((e) => e.event.kind === "done") && Date.now() - start < 8000) await new Promise((res) => setTimeout(res, 50));
    const done = events.find((e) => e.event.kind === "done")!;
    expect(done.event).toMatchObject({ kind: "done", status: "completed", messagesExamined: 2 });
    const messageEvents = events.filter((e) => e.event.kind === "messages");
    expect(messageEvents.length).toBeGreaterThan(0);
    expect(events.every((e) => e.runId === "run-1")).toBe(true);
  });

  it("refuses to start a second extraction and refuses empty conversations", async () => {
    const adapter = new ChatSiteAdapter(document);
    const runner = new ExtractionRunner(adapter, () => {});
    await runner.start("a", OPTIONS);
    await expect(runner.start("b", OPTIONS)).rejects.toMatchObject({ code: "EXTRACTION_RUNNING" });
    runner.cancel("a");
    document.querySelectorAll(".assistant-row").forEach((n) => n.remove());
    const r2 = new ExtractionRunner(new ChatSiteAdapter(document), () => {});
    await expect(r2.start("c", OPTIONS)).rejects.toMatchObject({ code: "NO_MESSAGES" });
  });
});

describe("composer integration", () => {
  let mock: ReturnType<typeof installMockDeepSeek>;
  beforeEach(() => {
    mock = installMockDeepSeek();
  });

  it("inserts command text into the composer", async () => {
    const r = await insertIntoComposer(document, buildCommandText("debug"), "command");
    expect(mock.textarea.value).toBe("/debug");
    expect(r.method).toBe("value-setter"); // jsdom has no execCommand; Firefox uses execCommand
    await insertIntoComposer(document, buildCommandText("add-feature", "Create a user authentication system"), "command");
    expect(mock.textarea.value).toBe("/add-feature Create a user authentication system");
  });

  it("keeps the user's draft below a new command", async () => {
    mock.textarea.value = "The crash happens on startup";
    await insertIntoComposer(document, "/troubleshoot", "command");
    expect(mock.textarea.value).toBe("/troubleshoot\n\nThe crash happens on startup");
  });

  it("sends with Enter and confirms the composer was cleared", async () => {
    await insertIntoComposer(document, "/tree", "command");
    const r = await sendComposer(document, 3000);
    expect(r.method).toBe("enter-key");
    expect(mock.sent).toEqual(["/tree"]);
    expect(findComposer(document)!.textContent).toBe("");
    expect(mock.textarea.value).toBe("");
  });

  it("falls back to the send button when Enter is ignored", async () => {
    mock = installMockDeepSeek({ acceptEnter: false });
    await insertIntoComposer(document, "/audit", "command");
    const r = await sendComposer(document, 3000);
    expect(r.method).toBe("send-button");
    expect(mock.sent).toEqual(["/audit"]);
  });

  it("never reports success when the site does not accept the message", async () => {
    mock = installMockDeepSeek({ acceptEnter: false, acceptButton: false });
    await insertIntoComposer(document, "/audit", "command");
    await expect(sendComposer(document, 2000)).rejects.toMatchObject({ code: "SEND_NOT_CONFIRMED" });
    expect(mock.textarea.value).toBe("/audit");
  });
});

describe("GitHub Mode.md attachment", () => {
  beforeEach(() => installDataTransferPolyfill());
  afterEach(() => {
    delete (globalThis as { DataTransfer?: unknown }).DataTransfer;
  });

  it("hands the file to the upload input and verifies the attachment chip", async () => {
    const mock = installMockDeepSeek();
    const r = deepmindAttachInPage(...attachArgs(DEEPSEEK, "# GitHub Mode\n", "GitHub Mode.md", "file-input"));
    expect(r.dispatched).toBe(true);
    expect((mock.input.files as unknown as File[])[0]!.name).toBe("GitHub Mode.md");
    const v = await verifyAttachment(document, "GitHub Mode.md", 2000);
    expect(v.state).toBe("attached");
    expect(new ChatSiteAdapter(document).attachmentPresent("GitHub Mode.md")).toBe(true);
  });

  it("reports a rejected upload as failed", async () => {
    installMockDeepSeek({ uploadResult: "unsupported" });
    deepmindAttachInPage(...attachArgs(DEEPSEEK, "x", "GitHub Mode.md", "file-input"));
    const v = await verifyAttachment(document, "GitHub Mode.md", 2000);
    expect(v.state).toBe("failed");
  });

  it("reports a timeout when no attachment appears", async () => {
    installMockDeepSeek({ withFileInput: false });
    const r = deepmindAttachInPage(...attachArgs(DEEPSEEK, "x", "GitHub Mode.md", "file-input"));
    expect(r).toEqual({ dispatched: false, detail: "no file input element on the page" });
    const v = await verifyAttachment(document, "GitHub Mode.md", 600);
    expect(v.state).toBe("timeout");
  });

  it("does not mistake the conversation's earlier attachment for a new one", () => {
    installMockDeepSeek();
    // The fixture's first user message shows a "GitHub Mode.md" chip; only the input area counts.
    expect(new ChatSiteAdapter(document).attachmentPresent("GitHub Mode.md")).toBe(false);
  });

  it("returns a clear error when the page lacks the needed APIs", () => {
    delete (globalThis as { DataTransfer?: unknown }).DataTransfer;
    installMockDeepSeek();
    const r = deepmindAttachInPage(...attachArgs(DEEPSEEK, "x", "GitHub Mode.md", "paste"));
    expect(r.dispatched).toBe(false);
    expect(r.detail).toMatch(/rejected the operation/);
  });
});
