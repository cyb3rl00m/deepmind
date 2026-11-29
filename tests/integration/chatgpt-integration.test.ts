// @vitest-environment jsdom
import { afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { ChatSiteAdapter } from "../../src/integrations/chat/chat-adapter";
import { lookupAnswers, readVisibleMessages } from "../../src/integrations/chat/message-reader";
import { findComposer, findComposerRoot, findSendButton, insertIntoComposer, isGenerating, sendComposer } from "../../src/integrations/chat/composer";
import { attachArgs, deepmindAttachInPage, verifyAttachment } from "../../src/integrations/chat/attachment";
import { conversationIdFromUrl, isSupportedUrl, siteForDocument, siteForUrl, URL_PATTERNS } from "../../src/integrations/sites/registry";
import { CHATGPT } from "../../src/integrations/sites/chatgpt";
import { createContentHandler } from "../../src/content/message-handler";
import { ExtractionRunner } from "../../src/content/extraction-runner";
import { parseConversation } from "../../src/extraction/file-parser";
import { buildRepository } from "../../src/extraction/repository-builder";
import { MessageStore } from "../../src/extraction/message-store";
import { buildCommandText } from "../../src/github-mode/command-registry";
import type { ExtractionEventMessage } from "../../src/shared/messages";
import { installMockChatGpt } from "./mock-chatgpt";
import { installClipboardEventPolyfill, installDataTransferPolyfill } from "./mock-deepseek";

declare const jsdom: { reconfigure(o: { url: string }): void };

const OPTIONS = { stepRatio: 0.6, delayMs: 20, timeoutMs: 10_000, restoreScroll: true };

beforeAll(() => {
  // Run this file on a ChatGPT URL: the site profile is chosen from the page hostname.
  jsdom.reconfigure({ url: "https://chatgpt.com/c/chat-123" });
});

beforeEach(() => {
  installDataTransferPolyfill();
  installClipboardEventPolyfill();
});
afterEach(() => {
  delete (globalThis as { DataTransfer?: unknown }).DataTransfer;
  delete (globalThis as { ClipboardEvent?: unknown }).ClipboardEvent;
});

describe("ChatGPT site detection", () => {
  it("recognises ChatGPT URLs and conversation ids", () => {
    expect(siteForDocument(document).id).toBe("chatgpt");
    expect(isSupportedUrl("https://chatgpt.com/")).toBe(true);
    expect(isSupportedUrl("https://chat.openai.com/c/abc")).toBe(true);
    expect(isSupportedUrl("http://chatgpt.com/")).toBe(false);
    expect(isSupportedUrl("https://chatgpt.com.evil.com/")).toBe(false);
    expect(siteForUrl("https://chatgpt.com/c/x")?.id).toBe("chatgpt");
    expect(siteForUrl("https://chat.deepseek.com/a/chat/s/x")?.id).toBe("deepseek");
    expect(conversationIdFromUrl("https://chatgpt.com/c/abc-123")).toBe("abc-123");
    expect(conversationIdFromUrl("https://chatgpt.com/g/g-p-6789/c/abc-123")).toBe("abc-123");
    expect(conversationIdFromUrl("https://chatgpt.com/")).toBeNull();
    expect(URL_PATTERNS).toEqual(["https://chat.deepseek.com/*", "https://chatgpt.com/*", "https://chat.openai.com/*"]);
  });

  it("reports page state for ChatGPT including GitHub Mode activation and acknowledgement", () => {
    installMockChatGpt();
    const state = new ChatSiteAdapter(document).pageState();
    expect(state.site).toEqual({ id: "chatgpt", name: "ChatGPT" });
    expect(state.supported).toBe(true);
    expect(state.composerFound).toBe(true);
    expect(state.conversationId).toBe("chat-123");
    expect(state.assistantMessages).toBe(2);
    expect(state.githubMode).toEqual({ activationSent: true, acknowledged: true });
  });

  it("uses the visible ProseMirror editor, not the hidden fallback textarea", () => {
    installMockChatGpt();
    expect(findComposer(document)?.id).toBe("prompt-textarea");
    expect(findComposerRoot(document)?.tagName).toBe("FORM");
  });
});

describe("reading ChatGPT answers", () => {
  beforeEach(() => installMockChatGpt());

  it("reads exact code text without the in-<pre> header and rebuilds the repository", () => {
    const visible = readVisibleMessages(document);
    expect(visible).toHaveLength(2);
    expect(visible[1]!.domKey).toBe("data-message-id=a-2");
    const codeSegs = visible[1]!.segments.filter((s) => s.kind === "code");
    expect(codeSegs).toHaveLength(5);
    expect(codeSegs.every((s) => s.lang === "deepmind")).toBe(true);
    const allCode = codeSegs.map((s) => s.text).join("\n");
    expect(allCode).not.toMatch(/Copy code/);
    expect(codeSegs[0]!.text.startsWith("<<<DEEPMIND:TREE:START>>>")).toBe(true);

    const store = new MessageStore();
    store.ingest(visible);
    // The fixture is a minimal project without LICENSE / .gitignore: reported, but not blocking here.
    expect(buildRepository(parseConversation(store.list())).overall).toBe("warnings");
    const repo = buildRepository(parseConversation(store.list()), { requireGitHubBaseline: false });
    expect(repo.projectName).toBe("HelloTS");
    expect(repo.overall).toBe("complete");
    expect(repo.issues.some((i) => /Missing standard GitHub repository files: LICENSE, \.gitignore/.test(i))).toBe(true);
    expect(repo.files.map((f) => f.path)).toEqual(["package.json", "README.md", "src/main.ts"]);
    expect(repo.files.find((f) => f.path === "src/main.ts")!.content).toBe(
      'const greet = (name: string) => `Hello, ${name}!`;\nconsole.log(greet("World"));\n',
    );
    expect(repo.files.find((f) => f.path === "README.md")!.content).toBe("# HelloTS\n\n```bash\nnpm start\n```\n");
  });

  it("joins CodeMirror-style line elements with newlines", () => {
    const md = document.querySelectorAll('[data-message-author-role="assistant"] .markdown')[1]!;
    const pre = document.createElement("pre");
    pre.innerHTML = '<div>txt</div><div class="cm-content"><div class="cm-line">line one</div><div class="cm-line">  line two</div></div>';
    md.appendChild(pre);
    const segs = readVisibleMessages(document)[1]!.segments.filter((s) => s.kind === "code");
    expect(segs.at(-1)!.text).toBe("line one\n  line two");
  });
});

describe("ChatGPT composer", () => {
  it("inserts a command with a paste the editor handles", async () => {
    const mock = installMockChatGpt();
    const r = await insertIntoComposer(document, buildCommandText("debug"), "command");
    expect(r.method).toBe("paste");
    expect(mock.text()).toBe("/debug");
    await insertIntoComposer(document, buildCommandText("add-feature", "Dark mode toggle"), "command");
    expect(mock.text()).toBe("/add-feature Dark mode toggle");
  });

  it("keeps the line structure of multi-line text and keeps a user draft below a command", async () => {
    const mock = installMockChatGpt();
    await insertIntoComposer(document, "first line\n\nsecond line\nthird", "replace");
    expect(mock.text()).toBe("first line\n\nsecond line\nthird");
    await insertIntoComposer(document, "/troubleshoot", "command");
    expect(mock.text().split("\n").filter(Boolean)).toEqual(["/troubleshoot", "first line", "second line", "third"]);
  });

  it("falls back to a direct paragraph write when the editor ignores the paste", async () => {
    const mock = installMockChatGpt({ handlePaste: false });
    const r = await insertIntoComposer(document, "/tree", "command");
    expect(r.method).toBe("contenteditable");
    expect(mock.text()).toBe("/tree");
  });

  it("sends with Enter and confirms the editor was cleared", async () => {
    const mock = installMockChatGpt();
    await insertIntoComposer(document, "/audit", "command");
    expect(findSendButton(document)?.getAttribute("data-testid")).toBe("send-button");
    const r = await sendComposer(document, 3000);
    expect(r.method).toBe("enter-key");
    expect(mock.sent).toEqual(["/audit"]);
    expect(mock.text()).toBe("");
  });

  it("falls back to the send button when Enter is ignored", async () => {
    const mock = installMockChatGpt({ acceptEnter: false });
    await insertIntoComposer(document, "/explain", "command");
    const r = await sendComposer(document, 3000);
    expect(r.method).toBe("send-button");
    expect(mock.sent).toEqual(["/explain"]);
  });

  it("never clicks the stop button while an answer is being generated", async () => {
    const mock = installMockChatGpt();
    await insertIntoComposer(document, "/continue", "command");
    mock.setGenerating(true);
    expect(isGenerating(document)).toBe(true);
    expect(findSendButton(document)).toBeNull();
    await expect(sendComposer(document, 2000)).rejects.toMatchObject({ code: "SEND_NOT_CONFIRMED" });
    expect(mock.state.stopped).toBe(false);
    expect(mock.sent).toEqual([]);
    expect(mock.text()).toBe("/continue");
  });

  it("sends once generation has finished", async () => {
    const mock = installMockChatGpt();
    await insertIntoComposer(document, "/continue", "command");
    mock.setGenerating(true);
    setTimeout(() => mock.setGenerating(false), 600);
    const r = await sendComposer(document, 6000);
    expect(r.method).toBe("enter-key");
    expect(mock.sent).toEqual(["/continue"]);
    expect(mock.state.stopped).toBe(false);
  });
});

describe("GitHub Mode.md attachment on ChatGPT", () => {
  it("hands the file to the upload input and waits until the spinner is gone", async () => {
    const mock = installMockChatGpt({ uploadDelayMs: 1200 });
    const r = deepmindAttachInPage(...attachArgs(CHATGPT, "# GitHub Mode\n", "GitHub Mode.md", "file-input"));
    expect(r.dispatched).toBe(true);
    expect((mock.input.files as unknown as File[])[0]!.name).toBe("GitHub Mode.md");
    const started = Date.now();
    const v = await verifyAttachment(document, "GitHub Mode.md", 2000);
    expect(v.state).toBe("attached");
    expect(Date.now() - started).toBeGreaterThanOrEqual(1200);
    expect(new ChatSiteAdapter(document).attachmentPresent("GitHub Mode.md")).toBe(true);
  });

  it("accepts a pasted file", async () => {
    installMockChatGpt();
    const r = deepmindAttachInPage(...attachArgs(CHATGPT, "# GitHub Mode\n", "GitHub Mode.md", "paste"));
    expect(r.dispatched).toBe(true);
    expect((await verifyAttachment(document, "GitHub Mode.md", 2000)).state).toBe("attached");
  });

  it("reports a failed upload", async () => {
    installMockChatGpt({ uploadResult: "failed" });
    deepmindAttachInPage(...attachArgs(CHATGPT, "x", "GitHub Mode.md", "file-input"));
    const v = await verifyAttachment(document, "GitHub Mode.md", 2000);
    expect(v.state).toBe("failed");
    expect(v.detail).toMatch(/ChatGPT/);
  });

  it("does not mistake the earlier attachment in the conversation for a new one", () => {
    installMockChatGpt();
    expect(new ChatSiteAdapter(document).attachmentPresent("GitHub Mode.md")).toBe(false);
  });
});

describe("extraction on ChatGPT", () => {
  it("runs a full extraction through the content-script runner", async () => {
    installMockChatGpt();
    const adapter = new ChatSiteAdapter(document);
    const events: ExtractionEventMessage[] = [];
    const handler = createContentHandler(adapter, new ExtractionRunner(adapter, (m) => events.push(m)));
    const r = await handler({ target: "content", type: "cs/extraction-start", runId: "gpt-1", options: OPTIONS });
    expect(r.ok).toBe(true);
    const start = Date.now();
    while (!events.some((e) => e.event.kind === "done") && Date.now() - start < 8000) await new Promise((res) => setTimeout(res, 50));
    expect(events.find((e) => e.event.kind === "done")!.event).toMatchObject({ kind: "done", status: "completed", messagesExamined: 2 });
  });

  it("refuses to extract while ChatGPT is still generating", async () => {
    const mock = installMockChatGpt();
    mock.setGenerating(true);
    const adapter = new ChatSiteAdapter(document);
    await expect(new ExtractionRunner(adapter, () => {}).start("gpt-2", OPTIONS)).rejects.toMatchObject({ code: "GENERATING" });
  });
});

describe("layout changes: selector-free protocol-block fallback", () => {
  /** Simulates an unknown future layout: no role attributes, no .markdown class (ids optional). */
  function strip(ids = true) {
    for (const el of document.querySelectorAll("[data-message-author-role]")) el.removeAttribute("data-message-author-role");
    for (const el of document.querySelectorAll("[data-message-model-slug]")) el.removeAttribute("data-message-model-slug");
    for (const el of document.querySelectorAll(".markdown")) el.classList.remove("markdown");
    if (ids) for (const el of document.querySelectorAll("[data-message-id]")) el.removeAttribute("data-message-id");
  }

  it("finds answers by their message-id attributes when the role selectors fail", () => {
    installMockChatGpt();
    strip(false);
    const lookup = lookupAnswers(document);
    expect(lookup.method).toBe("message-ids");
    expect(lookup.elements.map((e) => e.getAttribute("data-message-id"))).toEqual(["a-1", "a-2"]);
    const store = new MessageStore();
    store.ingest(readVisibleMessages(document));
    const repo = buildRepository(parseConversation(store.list()), { requireGitHubBaseline: false });
    expect(repo.files.map((f) => f.path)).toEqual(["package.json", "README.md", "src/main.ts"]);
    expect(new ChatSiteAdapter(document).pageState().githubMode.acknowledged).toBe(true);
  });

  it("still finds the answers by their protocol blocks and rebuilds the repository", () => {
    installMockChatGpt();
    strip();
    expect(lookupAnswers(document).method).toBe("protocol-blocks");
    const adapter = new ChatSiteAdapter(document);
    const state = adapter.pageState();
    expect(state.assistantMessages).toBeGreaterThan(0);
    expect(state.githubMode.acknowledged).toBe(true);
    const visible = readVisibleMessages(document);
    // 5 protocol code blocks + the acknowledgement paragraph; keys unique.
    expect(visible).toHaveLength(6);
    // No id attributes left: the blocks have no DOM key and the store keys them by content.
    expect(visible.every((m) => m.domKey === undefined)).toBe(true);
    const store = new MessageStore();
    store.ingest(visible);
    const repo = buildRepository(parseConversation(store.list()), { requireGitHubBaseline: false });
    expect(repo.files.map((f) => f.path)).toEqual(["package.json", "README.md", "src/main.ts"]);
    expect(repo.overall).toBe("complete");
  });

  it("ignores example blocks of GitHub Mode.md shown in a user message", () => {
    installMockChatGpt();
    strip();
    const userTurn = document.querySelector('[data-testid="conversation-turn-1"] .whitespace-pre-wrap')!;
    const example = document.createElement("pre");
    example.textContent = "````deepmind\n<<<DEEPMIND:FILE:START>>>\nPATH: src/example.ts\nTYPE: TypeScript\n<<<DEEPMIND:CONTENT:START>>>\nx\n<<<DEEPMIND:CONTENT:END>>>\n<<<DEEPMIND:FILE:END>>>\n````";
    userTurn.appendChild(example);
    const table = document.createElement("p");
    table.innerHTML = "The marker line <code>&lt;&lt;&lt;DEEPMIND:MODE:ACTIVE&gt;&gt;&gt;</code> on its own line.";
    userTurn.appendChild(table);
    const store = new MessageStore();
    store.ingest(readVisibleMessages(document));
    const repo = buildRepository(parseConversation(store.list()), { requireGitHubBaseline: false });
    expect(repo.files.map((f) => f.path)).not.toContain("src/example.ts");
  });

  it("runs a full extraction with the fallback", async () => {
    installMockChatGpt();
    strip();
    const adapter = new ChatSiteAdapter(document);
    const events: ExtractionEventMessage[] = [];
    const handler = createContentHandler(adapter, new ExtractionRunner(adapter, (m) => events.push(m)));
    expect((await handler({ target: "content", type: "cs/extraction-start", runId: "fb-1", options: OPTIONS })).ok).toBe(true);
    const start = Date.now();
    while (!events.some((e) => e.event.kind === "done") && Date.now() - start < 8000) await new Promise((res) => setTimeout(res, 50));
    expect(events.find((e) => e.event.kind === "done")!.event).toMatchObject({ status: "completed" });
  });
});

describe("page structure report", () => {
  it("reports selector matches and structure without conversation text", async () => {
    installMockChatGpt();
    const handler = createContentHandler(new ChatSiteAdapter(document), new ExtractionRunner(new ChatSiteAdapter(document), () => {}));
    const r = await handler({ target: "content", type: "cs/diagnose" });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    const d = r.data as import("../../src/shared/types").PageDiagnostics;
    expect(d.site).toBe("chatgpt");
    expect(d.answerLookup).toBe("selectors");
    expect(d.selectorCounts.assistantMessage!['[data-message-author-role="assistant"] .markdown']).toBe(2);
    expect(d.protocolCodeBlocks).toBe(5);
    expect(d.firstCodeBlockAncestry[0]).toMatch(/^pre/);
    expect(d.firstCodeBlockAncestry.join(" ")).toContain("[data-message-author-role=assistant]");
    const json = JSON.stringify(d);
    expect(json).not.toMatch(/HelloTS|hello world|greet|chat-123|a-2|u-1/i);
  });
});
