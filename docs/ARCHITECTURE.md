# Architecture

DeepMind is a Firefox Manifest V3 WebExtension written in strict TypeScript and bundled with esbuild into three classic scripts (Firefox content scripts cannot be ES modules).

```text
 ┌──────────────────────────┐  runtime.sendMessage   ┌──────────────────────────┐  tabs.sendMessage   ┌──────────────────────────────┐
 │ Dashboard window         │ ─────────────────────▶ │ Background (event page)  │ ──────────────────▶ │ Content script (chat tab)    │
 │ src/dashboard            │ ◀───────────────────── │ src/background           │ ◀────────────────── │ src/content                  │
 │ UI, parsing, validation, │   Result<T> envelopes  │ window, tab registry,    │   Result<T>         │ ChatSiteAdapter              │
 │ ZIP, downloads           │                        │ activation, routing      │                     │  └ src/integrations/chat     │
 └──────────────────────────┘                        └──────────────────────────┘                     └──────────────────────────────┘
            ▲                                         scripting.executeScript (MAIN world)                            │
            │                                         for the file hand-over only                                     │
            └──────────────── runtime.sendMessage: extraction events (progress / messages / done) ───────────────────┘
```

## Components

### Background — `src/background/`
- `background.ts` — opens or focuses the dashboard as a standalone `popup`-type window (size/position remembered); routes every dashboard request; serves diagnostics.
- `tab-registry.ts` — lists DeepSeek and ChatGPT tabs (`tabs.query` with every supported match pattern, each tab labelled with its site), remembers the most recently activated chat tab as the default target, **verifies the target tab is still on a supported site before every operation** (and returns that site's profile), injects the content script into tabs opened before installation.
- `activation.ts` — the GitHub Mode activation flow (see below).

The background never touches the page DOM itself. The only code that runs in the page's own JavaScript world is `deepmindAttachInPage`, which hands `GitHub Mode.md` to the site's upload handler, using the selectors of that tab's site profile.

### Content script — `src/content/`
- `content.ts` — registers the message listener (guarded against double injection).
- `message-handler.ts` — maps `cs/*` requests to adapter calls and wraps results/errors.
- `extraction-runner.ts` — preconditions (messages present, no "stop generating" control, last message stable), runs the collection engine, batches and streams events to the dashboard so collected content survives cancellation or errors.

### Site profiles — `src/integrations/sites/`
Everything that is specific to one website — and may change when that website changes — is a **site profile**:

| File | Content |
|---|---|
| `site-profile.ts` | The `SiteProfile` type: hosts, home URL, **ordered selector candidates** (composer, composer root, file input, assistant messages, reasoning, code-block banner, line numbers, send button, buttons that must never be clicked as send, upload spinners), message-key attributes, upload-state text patterns, conversation-id rule. |
| `deepseek.ts` | `chat.deepseek.com`: textarea composer, `.ds-markdown` answers, `.ds-think-content` reasoning, `md-code-block` banners outside the `<pre>`, `/a/chat/s/<id>` URLs. |
| `chatgpt.ts` | `chatgpt.com`, `chat.openai.com`. Current renderer (Nov 2026): turns with `data-conversation-role`, answers `[data-dil-response]` with `data-dil-message-id`, code blocks `div[data-code-block]` with `[data-code-block-controls]` (excluded) and either a `<pre>` or a line-per-element viewer (`[data-code-block-source]`, lines rebuilt); previous renderer: ProseMirror `#prompt-textarea` inside the composer `<form>`, `[data-message-author-role="assistant"] .markdown` answers with `data-message-id`, code-block header **inside** the `<pre>` (only the `<code>` element is read), `[data-testid="send-button"]` vs. `[data-testid="stop-button"]`, `/c/<id>` URLs. |
| `registry.ts` | `SITES`, `URL_PATTERNS` (must equal the manifest's host permissions — enforced by a test and `npm run verify`), `siteForUrl`, `siteForDocument` (picks the profile from the page hostname), `conversationIdFromUrl`. |

Adding a site: write a profile, add it to `SITES`, add its hosts to `public/manifest.json` and `scripts/verify-manifest.mjs`, add a fixture and an integration test.

### Chat integration — `src/integrations/chat/`
The DOM code shared by every site. It reads selectors only from the page's profile; nothing else in the extension touches the site's DOM.

| Module | Responsibility |
|---|---|
| `dom-utils.ts` | Selector fallback helpers, visibility, layout-independent text rendering. |
| `composer.ts` | Find the message box (first visible profile candidate); write text — textareas: `execCommand("insertText")` → native setter + `input` event; contenteditable editors (ProseMirror): paste event with `text/plain` → `execCommand` → one `<p>` per line + `input` event; always read back (textarea exactly, editors line by line); send (Enter key → send button, never a "stop"/voice button, never while the site is generating, success only when the site clears the box); locate the input area (profile composer root, else nearest ancestor with the upload input). |
| `attachment.ts` | Hand the file to the page (upload input → paste → drop), detect and verify the attachment chip in the input area (upload progress by text or spinner element, rejection). |
| `message-reader.ts` | Find assistant answers (outermost only, reasoning excluded) — by the profile's selectors, or, when none match, by the selector-free fallback that reads every code block containing a protocol marker outside user messages, the composer and reasoning (example fences from `GitHub Mode.md` are skipped); convert each into segments — code verbatim (the single `<code>` inside a `<pre>` when present, CodeMirror lines joined with newlines, without headers, buttons and line-number gutters), prose as rendered text; derive stable DOM keys. |
| `conversation-scroller.ts` | Find the element that really scrolls the conversation (nearest scrollable ancestor of the messages, preferring the one containing the most messages) and expose it as a `ConversationPort`, including a MutationObserver hook. |
| `page-diagnostics.ts` | Structure-only page report (selector match counts, element counts, ancestry of the first code block, data-attribute names; no conversation text, ids anonymised). |
| `chat-adapter.ts` | `ChatSiteAdapter`, the facade used by the content script; page state incl. the site, GitHub Mode detection (activation signature in the conversation, acknowledgement marker in answers). |

### GitHub Mode — `src/github-mode/`, `src/prompts/github-mode.md`
- `github-mode.md` is the actual prompt file (copied to `dist/prompts/`), attached as **`GitHub Mode.md`**. It defines repository awareness, the DEEPMIND-PROTOCOL/1 output format, multi-message generation (`STATE: CONTINUE`, `FILES_REMAINING`, `CHUNK: n/total`), the commands and the acknowledgement.
- `commands/definitions.ts` — the central command registry (id, slash command, label, description, input requirement, category). The dashboard renders buttons from it; a test checks each command is documented in the prompt.
- `github-mode.ts` — loads and validates the bundled prompt, builds the short activation message (for the attachment) and the inline fallback message.

### Extraction — `src/extraction/` (pure, DOM-free, fully unit-tested)
| Module | Responsibility |
|---|---|
| `extraction-engine.ts` | Scroll driver: reach the top until scroll position **and** content height are stable (lazy loading), then scan downward in steps of 35–85 % of the viewport so consecutive snapshots overlap; pause while the tab is hidden; detect the end (stable at bottom), stuck scrolling, timeout, cancellation and conversation switches; optionally restore the scroll position. |
| `message-store.ts` | De-duplication and ordering of messages across snapshots (DOM key or content hash; insertion relative to known neighbours). `MessageMirror` rebuilds the list on the dashboard side. |
| `file-parser.ts` | Line-based state machine per message for TREE / FILE / STATUS blocks; content rules; incomplete detection; live counters. |
| `legacy-parser.ts` | Secondary heuristic: filename label + code block, or a filename comment on the first line. |
| `tree-parser.ts` | Box-drawing / ASCII / indentation trees → paths; renders trees for previews and reports. |
| `file-validator.ts` | Safe path normalisation and rejection rules. |
| `repository-builder.ts` | Chunk assembly, conflict resolution, status per file, tree consistency, collisions, overall verdict. |
| `zip-generator.ts` | JSZip archive `<Project>.zip` → `<Project>/…`; re-validates each path immediately before writing. |
| `pasted-answer.ts` | "Import a copied answer": the chat's Copy-button Markdown becomes one raw segment (exact bytes between the markers, immune to broken fences); text without markers is split at its fences for legacy detection. |
| `github-baseline.ts` | GitHub repository checklist (README, LICENSE, .gitignore required; CHANGELOG, CONTRIBUTING, SECURITY, .editorconfig, .gitattributes, CI workflow, issue and PR templates recommended). Kept in sync with section 8.1 of the prompt by a test. |
| `report.ts` | Markdown extraction report, including the GitHub checklist. |

### Dashboard — `src/dashboard/`
Framework-free TypeScript UI built with a tiny `h()` helper (no `innerHTML` anywhere, so generated content is never interpreted as markup). A single store (`state.ts`) drives the header (connection pill, tab selector) and five views: Dashboard, GitHub Mode, Command Centre, Repository Extraction (progress, results, file browser) and Settings. Downloads go through `downloads.download` and are only reported once Firefox marks them complete.

### Shared — `src/shared/`
`types.ts`, `messages.ts` (typed request/response maps and the `Result<T>` envelope), `errors.ts` (every error code with explanation and recovery action), `constants.ts` (protocol markers, storage keys), `logger.ts` (opt-in, redacting ring buffer), `utilities.ts`.

## Key flows

### GitHub Mode activation
1. Dashboard → `github/activate {tabId}`.
2. Background verifies the tab URL, ensures the content script, pings the page (message box present?), loads `prompts/github-mode.md`.
3. If attachment is enabled: skip if a `GitHub Mode.md` chip is already in the input area; otherwise for each strategy (`file-input`, `paste`, `drop`) run `deepmindAttachInPage` in the MAIN world (isolated-world fallback), then `cs/attachment-verify` waits for the chip and for processing to finish. A rejection stops further attempts.
4. Attached → insert the short activation message. Not attached → inline fallback (if enabled), clearly reported; otherwise error `ATTACHMENT_UNAVAILABLE`.
5. If auto-send is enabled → `cs/send` (retries while the site is still processing the upload or generating) and confirms the box was cleared.
6. Activation record saved in `storage.session`; every step is returned to the dashboard.

### Command insertion
`command/insert {tabId, commandId, context, submit}` → `buildCommandText` (validates required context) → tab verification → `cs/insert` in *command mode* (replaces an earlier command, keeps a user draft below the command) → optional `cs/send`.

### Extraction
1. Dashboard creates a run id → `extraction/start` → background verifies the tab → content `cs/extraction-start` checks preconditions and starts the run asynchronously.
2. The runner streams `progress`, `messages` (batched every 250 ms with the full key order) and `done` events. The dashboard mirrors the messages and re-parses them (throttled) for live counters.
3. On `done` (or on cancel / tab closed / 25 s without events) the dashboard parses all collected messages, builds and validates the repository, and renders the summary and file browser.
4. Download builds the ZIP in the dashboard and saves it through the downloads API.

## Conflict-resolution strategy

For each path, versions are ordered by their position in the conversation:

- identical complete versions → **duplicates** (counted, not a conflict);
- different complete versions → **conflicting**; default **latest complete version wins** (`earliest` and `keep-all` are settings; `keep-all` saves the others as `name.conflict-N.ext`); the conflict is always reported;
- incomplete versions never replace a complete one; a path with only incomplete versions is **incomplete** and excluded from the ZIP unless enabled;
- protocol blocks always win over legacy detections of the same path;
- a path used both as a file and as a directory keeps the directory; the file becomes **unsupported**;
- paths listed in the latest tree but never output → **not found**.

The overall verdict is *complete* only if there are no incomplete, conflicting, unsupported, rejected or missing files, no parse errors, no files read from rendered prose, and the AI's last status is not `CONTINUE`.

## Security model

- Host permissions limited to `https://chat.deepseek.com/*`, `https://chatgpt.com/*`, `https://chat.openai.com/*`; permissions `storage`, `scripting`, `downloads`; no remote code; CSP `script-src 'self'`.
- All AI output is untrusted: paths validated twice (builder and ZIP writer); content is only ever placed in text nodes; nothing is executed.
- The page is only read on explicit user actions. No cookies, storage, network or credentials are accessed. Logs are redacted and contain no conversation text.
- JSZip is bundled from source with a safe `setImmediate` shim instead of its `new Function`-based polyfill (`web-ext lint` reports no warnings).
