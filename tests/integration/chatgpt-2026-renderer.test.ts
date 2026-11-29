// @vitest-environment jsdom
/**
 * ChatGPT's message renderer as seen in a live page-structure report
 * (Nov 2026): no data-message-author-role / .markdown; turns carry
 * data-conversation-role, the answer body is [data-dil-response]
 * with data-dil-message-id, code blocks are div[data-code-block] with a
 * [data-code-block-controls] bar. Some blocks render a <pre>, others
 * ([data-code-block-source]) render one element per line without newline
 * characters. Markers that end up in prose are turned into autolinks.
 */
import { beforeAll, describe, expect, it } from "vitest";
import { ChatSiteAdapter } from "../../src/integrations/chat/chat-adapter";
import { lookupAnswers, readVisibleMessages } from "../../src/integrations/chat/message-reader";
import { collectPageDiagnostics } from "../../src/integrations/chat/page-diagnostics";
import { parseConversation } from "../../src/extraction/file-parser";
import { buildRepository } from "../../src/extraction/repository-builder";
import { MessageStore } from "../../src/extraction/message-store";

declare const jsdom: { reconfigure(o: { url: string }): void };

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

const preBlock = (lang: string, code: string) => `
<div data-client-defined-widget=""><div data-chatgpt-copy-code="">
  <div class="relative w-full contain-inline-size" data-code-block="" data-markdown-copy="" data-theme="dark" data-search-result-target="">
    <div data-code-block-controls=""><span>${lang}</span><button aria-label="Copy">Copy</button></div>
    <div class="relative"><div class="w-full overflow-x-hidden"><div class="relative flex max-w-full"><div class="chatgpt-code-scrollport flex w-full">
      <pre class="cursor-text font-mono text-size-code"><code class="language-${lang}">${esc(code)}</code></pre>
    </div></div></div></div>
  </div>
</div></div>`;

/** Line-per-element viewer: no newline characters in textContent. */
const lineBlock = (lang: string, code: string) => `
<div data-client-defined-widget=""><div data-chatgpt-copy-code="">
  <div class="relative w-full contain-inline-size" data-code-block="" data-code-block-source="" data-markdown-copy="" data-theme="dark">
    <div data-code-block-controls=""><span>${lang}</span><button aria-label="Copy">Copy</button></div>
    <div class="code-lines">${code
      .split("\n")
      .map((l) => `<div class="line"><span>${esc(l)}</span></div>`)
      .join("")}</div>
  </div>
</div></div>`;

const turn = (role: "user" | "assistant", id: string, body: string) => `
<div data-conversation-role="${role}">
  <div class="group flex flex-col" data-chatgpt-selection-conversation-id="conv" data-chatgpt-selection-message-id="${id}">
    <div data-selected-text-overlay-target="" data-markdown-text-style="">
      <div data-dil-source-message-id="${id}" data-chatgpt-copy-reference="" data-markdown-copy="">
        <div><div class="relative" data-theme="dark">
          <div data-dil-response="" data-d-direction="ltr" data-dil-message-id="${id}">${body}</div>
        </div></div>
      </div>
    </div>
  </div>
</div>`;

const TREE = "<<<DEEPMIND:TREE:START>>>\nNeon-Dodge/\n├── index.html\n├── LICENSE\n└── package.json\n<<<DEEPMIND:TREE:END>>>";
const HTML_FILE =
  '<<<DEEPMIND:FILE:START>>>\nPATH: index.html\nTYPE: HTML\n<<<DEEPMIND:CONTENT:START>>>\n<!DOCTYPE html>\n<html lang="en">\n  <body>\n    <canvas id="gameCanvas"></canvas>\n  </body>\n</html>\n<<<DEEPMIND:CONTENT:END>>>\n<<<DEEPMIND:FILE:END>>>';
const PKG_FILE =
  '<<<DEEPMIND:FILE:START>>>\nPATH: package.json\nTYPE: JSON\n<<<DEEPMIND:CONTENT:START>>>\n{\n  "name": "neon-dodge",\n  "version": "1.0.0"\n}\n<<<DEEPMIND:CONTENT:END>>>\n<<<DEEPMIND:FILE:END>>>';
const STATUS = "<<<DEEPMIND:STATUS:START>>>\nPROJECT: Neon-Dodge\nSTATE: COMPLETE\nFILES_REMAINING: none\n<<<DEEPMIND:STATUS:END>>>";

/** A marker in prose: "<DEEPMIND:…>" became an autolink, leaving "<<" + link + ">>". */
const proseMarker = (m: string) => `<p>&lt;&lt;<a href="DEEPMIND:${m}">DEEPMIND:${m}</a>&gt;&gt;</p>`;

function install() {
  document.body.innerHTML = `
  <main><div class="thread">
    ${turn("user", "u1", "<p>[DEEPMIND GITHUB MODE ACTIVATION]</p><p>Read the attached file.</p>")}
    ${turn("assistant", "a1", "<p><code>&lt;&lt;&lt;DEEPMIND:MODE:ACTIVE&gt;&gt;&gt;</code></p><p>GitHub Mode is active.</p>")}
    ${turn("user", "u2", "<p>Build Neon Dodge</p>")}
    ${turn(
      "assistant",
      "a2",
      `<p>Here is the repository.</p>
       ${preBlock("deepmind", TREE)}
       ${preBlock("deepmind", HTML_FILE)}
       ${lineBlock("deepmind", PKG_FILE)}
       ${proseMarker("FILE:START")}<p>PATH: LICENSE</p><p>TYPE: Text</p>${proseMarker("CONTENT:START")}
       <p>MIT License</p>
       ${proseMarker("CONTENT:END")}${proseMarker("FILE:END")}
       ${preBlock("deepmind", STATUS)}`,
    )}
  </div></main>
  <form><div class="ProseMirror" contenteditable="true"><p><br></p></div><input type="file" style="display:none"></form>`;
}

beforeAll(() => jsdom.reconfigure({ url: "https://chatgpt.com/c/conv-1" }));

describe("ChatGPT 2026 renderer", () => {
  it("finds the assistant answers with the profile selectors", () => {
    install();
    const lookup = lookupAnswers(document);
    expect(lookup.method).toBe("selectors");
    expect(lookup.elements.map((e) => e.getAttribute("data-dil-message-id"))).toEqual(["a1", "a2"]);
    const state = new ChatSiteAdapter(document).pageState();
    expect(state.assistantMessages).toBe(2);
    expect(state.githubMode).toEqual({ activationSent: true, acknowledged: true });
  });

  it("reads <pre> blocks and line-per-element blocks exactly, without the controls bar", () => {
    install();
    const msg = readVisibleMessages(document)[1]!;
    expect(msg.domKey).toBe("data-dil-message-id=a2");
    const code = msg.segments.filter((s) => s.kind === "code");
    expect(code.map((c) => c.text)).toEqual([TREE, HTML_FILE, PKG_FILE, STATUS]);
    expect(code.every((c) => c.lang === "deepmind")).toBe(true);
  });

  it("rebuilds the repository, including a file whose markers were rendered as prose", () => {
    install();
    const store = new MessageStore();
    store.ingest(readVisibleMessages(document));
    const repo = buildRepository(parseConversation(store.list()), { requireGitHubBaseline: false });
    expect(repo.projectName).toBe("Neon-Dodge");
    expect(repo.files.map((f) => f.path).sort()).toEqual(["LICENSE", "index.html", "package.json"]);
    expect(repo.files.find((f) => f.path === "index.html")!.content).toBe(
      '<!DOCTYPE html>\n<html lang="en">\n  <body>\n    <canvas id="gameCanvas"></canvas>\n  </body>\n</html>\n',
    );
    expect(repo.files.find((f) => f.path === "package.json")!.content).toBe('{\n  "name": "neon-dodge",\n  "version": "1.0.0"\n}\n');
    expect(repo.files.find((f) => f.path === "LICENSE")!.content.trim()).toBe("MIT License");
  });

  it("finds the answers through message-id attributes if the role attribute disappears", () => {
    install();
    for (const el of document.querySelectorAll("[data-conversation-role]")) el.removeAttribute("data-conversation-role");
    for (const el of document.querySelectorAll("[data-dil-response]")) el.removeAttribute("data-dil-response");
    // Without role attributes the user turns cannot be told apart by attribute; the
    // activation message is still ignored by the parser (it carries the activation signature).
    const lookup = lookupAnswers(document);
    expect(lookup.method).toBe("message-ids");
    const store = new MessageStore();
    store.ingest(readVisibleMessages(document));
    const repo = buildRepository(parseConversation(store.list()), { requireGitHubBaseline: false });
    expect(repo.files.map((f) => f.path).sort()).toEqual(["LICENSE", "index.html", "package.json"]);
  });

  it("keeps code read earlier when a block is unmounted later (lazy rendering)", () => {
    install();
    readVisibleMessages(document); // first pass: blocks mounted
    const block = document.querySelectorAll("[data-code-block-source]")[0]!;
    block.querySelector(".code-lines")!.replaceChildren(); // content unmounted while scrolled away
    const code = readVisibleMessages(document)[1]!.segments.filter((s) => s.kind === "code");
    expect(code[2]!.text).toBe(PKG_FILE);
  });

  it("describes code-block internals in the page report without text", () => {
    install();
    const d = collectPageDiagnostics(document);
    expect(d.answerLookup).toBe("selectors");
    expect(d.markerTextNodes).toBeGreaterThan(5);
    expect(d.codeBlockWithoutPre?.attributes).toContain("data-code-block-source (value: 0 chars, 1 lines)");
    expect(d.codeBlockWithoutPre?.outline[0]).toMatch(/^div\.relative\.w-full/);
    expect(JSON.stringify(d)).not.toMatch(/neon-dodge|gameCanvas|MIT License/i);
  });
});
