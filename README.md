# DeepMind

**DeepMind** is a Firefox extension that turns the **DeepSeek** (`https://chat.deepseek.com/`) and **ChatGPT** (`https://chatgpt.com/`) web chats into a structured software-development and GitHub-repository assistant — and turns a long coding conversation back into a real, downloadable repository.

- **DeepSeek or ChatGPT** provides the AI and writes the code.
- **DeepMind** tells the AI how to behave (the GitHub Mode instructions), sends commands to the chat for you, collects every generated file from the conversation, rebuilds the directory structure, validates it and packages it as a ZIP that is ready for `git init` and GitHub.

DeepMind automates the website you already use. It is not a separate chatbot, uses no unofficial API, needs no extra subscription, and never sends your code anywhere.

---

## Features

| Feature | What it does |
|---|---|
| **GitHub Mode** | Attaches `GitHub Mode.md` to the DeepSeek or ChatGPT conversation (real file upload, verified), or — if the site does not accept the file — inserts its full text as an inline fallback and tells you so. The prompt makes the AI work on one consistent repository, deliver it as a **complete GitHub repository** (README, LICENSE, .gitignore, tests, CI workflow, CHANGELOG, CONTRIBUTING, SECURITY, issue/PR templates, Pages deployment for browser apps — even for single-file programs), and output every file through the machine-readable **DEEPMIND-PROTOCOL/1**. The acknowledgement is detected, so the dashboard shows "GitHub Mode active (confirmed by DeepSeek / ChatGPT)". |
| **Command Centre** | One button per command — `/debug`, `/troubleshoot`, `/remove-bugs`, `/optimise`, `/refactor`, `/audit`, `/add-feature`, `/explain`, `/tests`, `/tree`, `/continue`, `/export-ready` — written straight into the chat message box, with an optional context field. By default you review and press Enter; automatic submission is a setting. Commands live in one central registry. |
| **Repository Extraction** | One click on **EXTRACT REPOSITORY** scrolls the conversation from its first to its last message (handling nested scroll containers, lazy loading and virtualised lists), collects every assistant answer, parses protocol blocks across messages (including chunked files), and shows live progress with cancellation. |
| **GitHub checklist** | Every extraction shows which standard repository files are present. Without `README.md`, `LICENSE` and `.gitignore` the result is "completed with warnings", not "complete" (Settings → Extraction can turn this off). `/export-ready` asks the AI to add whatever is missing. |
| **Import a copied answer** | Paste an answer copied with the chat's own Copy button into Repository Extraction → *Import a copied answer (exact)*. The copied text is the original Markdown, so files come out byte-exact even when the AI broke its code fences (which turns files into formatted text on the page). |
| **Layout-change fallback** | If a site changes its page layout so the answers cannot be found by their containers, DeepMind finds them through any `*message-id` attribute around protocol text, and as a last resort through the protocol code blocks themselves. Settings → Diagnostics → **Create and copy report** produces a structure-only page report (no conversation text) for fixing selectors. |
| **Validation** | Rejects absolute paths, `..` traversal and non-portable names; detects incomplete files, missing markers, conflicting versions, identical duplicates, file/directory collisions and files listed in the tree but never output. Incomplete repositories are never reported as complete. |
| **Preview & ZIP** | Inspect the reconstructed tree and every file (status, versions, notes, content) before downloading `<Project>.zip`, which contains `<Project>/` with the repository exactly as reconstructed. A Markdown extraction report can be downloaded separately. |
| **Two sites, one feature set** | Every feature works the same on DeepSeek and ChatGPT. The header lists all open DeepSeek and ChatGPT tabs (labelled by site); DeepMind controls the one you pick. |
| **Settings & diagnostics** | Appearance, connection detection, window state, activation behaviour, command submission, scroll speed/delay, timeout, duplicate strategy, incomplete/unsupported handling, legacy parsing, privacy-safe diagnostic log, permission check, data reset. |

## Supported browsers

- **Firefox 140 or newer** (desktop), including Firefox ESR 140.
- Firefox-based browsers with the same WebExtension APIs: **LibreWolf, Floorp, Waterfox, Zen Browser** (version 140+ base).
- Chrome is **not** a target (Firefox MV3 event-page background, `browser.*` APIs).

## Quick start

```bash
git clone <your fork> deepmind && cd deepmind
npm install
npm run release        # typecheck + tests + build + manifest check + package
```

Then in Firefox open `about:debugging#/runtime/this-firefox` → **Load Temporary Add-on…** → select `dist/manifest.json`.

Permanent installation, updating and every command are described in [docs/INSTALLATION.md](docs/INSTALLATION.md).

## Usage

1. Open `https://chat.deepseek.com/` or `https://chatgpt.com/`, sign in, open a new chat.
2. Click the **DeepMind** toolbar icon — the DeepMind window opens. The header shows *DeepSeek connected* or *ChatGPT connected* and which tab is controlled.
3. **Activate GitHub Mode.** Watch the activation steps; the AI replies with its acknowledgement.
4. Describe your project in the chat. Use the **Command Centre** for `/continue` when the AI stops between files, and `/export-ready` at the end.
5. Open **Repository Extraction** → **EXTRACT REPOSITORY**. Keep the chat tab visible while it scrolls.
6. Review the summary and preview, then **Download `<Project>.zip`**. Extract it, `npm install` / `pip install …` as the README says, run it, push it to GitHub.

## Building

| Command | Purpose |
|---|---|
| `npm run typecheck` | TypeScript strict type check |
| `npm test` | Unit + integration tests (Vitest, jsdom mocks of the DeepSeek and ChatGPT pages) |
| `npm run build` | Production build into `dist/` |
| `npm run build:dev` | Build with inline source maps |
| `npm run verify` | Checks the generated manifest, permissions and every referenced file |
| `npm run lint:ext` | Mozilla `web-ext lint` on `dist/` |
| `npm run package` | Creates `artifacts/deepmind-<version>.xpi`, `.zip` and `-source.zip` |
| `npm run release` | All of the above except lint, in order |
| `npm run start:firefox` | Launches a temporary Firefox profile with the extension (needs Firefox installed) |

## Privacy

- Runs entirely in your browser. No server, analytics or telemetry. Manifest declares `data_collection_permissions: none`.
- Permissions: `storage`, `scripting`, `downloads`, and host access to `https://chat.deepseek.com/*`, `https://chatgpt.com/*` and `https://chat.openai.com/*` only.
- The chat page is only read when you start an activation, a command or an extraction. Cookies, tokens, passwords and history are never accessed. Diagnostic logs are off by default, redact credential-like strings and never contain conversation text.
- Extracted code is treated as untrusted: it is never executed, and no install or build scripts are run.

## Limitations

- **Live website integration is not covered by automated tests.** All DeepSeek and ChatGPT interaction is tested against representative mock pages; the real DOM can differ or change. Each site's selectors are isolated in one file (`src/integrations/sites/deepseek.ts`, `src/integrations/sites/chatgpt.ts`) with structural fallbacks. See [docs/TROUBLESHOOTING.md](docs/TROUBLESHOOTING.md).
- **File attachment depends on the site.** DeepMind hands the file to the site's own upload input (then paste, then drag-and-drop) and only reports success when the attachment appears and has finished uploading. If the site rejects `.md` files or programmatic uploads (for example ChatGPT when you are signed out or out of upload quota), the inline fallback is used (and reported), or you can download `GitHub Mode.md` from the GitHub Mode page and attach it manually.
- **Extraction quality depends on the AI following the protocol.** Files outside protocol blocks are recovered only via the legacy "filename + code block" heuristic. Very long answers that are cut off are reported as incomplete — send `/continue` and extract again.
- The extension does not delete files that the AI reports as removed; they are listed in its `NOTES`.
- Binary files are only reconstructed when the AI outputs them as base64 (`ENCODING: base64`).
- **Site terms.** Check DeepSeek's and OpenAI's terms of use before publishing; OpenAI's terms restrict automatically extracting data or output. DeepMind only acts on a button you click, in your own signed-in tab.
- Name: "DeepMind" is also the name of Google DeepMind. Consider renaming before publishing on addons.mozilla.org.

## Project layout

```text
src/
├── background/          event page: window, tab tracking, routing, activation flow
├── content/             content script, message handler, extraction runner
├── integrations/sites/  one profile per site (hosts, selectors, URL rules): deepseek.ts, chatgpt.ts, registry.ts
├── integrations/chat/   shared DOM integration driven by the profile (composer, attachment, reader, scroller, adapter)
├── github-mode/         prompt loading, activation messages, command registry
├── extraction/          parser, tree parser, validator, builder, engine, ZIP, report
├── dashboard/           extension window UI (no framework, no innerHTML)
├── prompts/github-mode.md   the GitHub Mode instructions (DEEPMIND-PROTOCOL/1)
├── settings/            persistent settings
└── shared/              types, messages, errors, constants, logger, utilities
tests/                   unit + integration tests and the DeepSeek and ChatGPT DOM fixtures
docs/                    installation, architecture, protocol, troubleshooting
```

## License

MIT — see [LICENSE](LICENSE).
