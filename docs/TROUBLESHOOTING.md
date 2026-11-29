# Troubleshooting

Every error in DeepMind shows an explanation and a recovery action. Turn on **Settings → Diagnostics → Show integration errors** to also see the error code, and **Enable diagnostic logging** + **View log** for details (logs never contain conversation text or credentials).

## Site detection (DeepSeek and ChatGPT)

| Symptom | Cause and fix |
|---|---|
| Header: **DeepSeek or ChatGPT not detected** | No tab with `https://chat.deepseek.com/` or `https://chatgpt.com/` is open. Open one and press the refresh icon in the header. |
| Header: **No access to the chat sites** | A host permission was removed. Settings → Diagnostics → **Grant site access**, or `about:addons` → DeepMind → Permissions → enable access for chat.deepseek.com, chatgpt.com and chat.openai.com. |
| Header: **DeepSeek loading** / **ChatGPT loading** | The page has no message box yet (still loading, signed out, or on a settings page). Sign in and open a chat. |
| Header: **… page not reachable** | The content script is not answering — usually after reloading the extension. Reload the chat tab (F5). In private windows, allow DeepMind in private windows (`about:addons` → DeepMind → *Run in Private Windows*). |
| Wrong tab controlled | Pick the right tab in the header's tab selector; each entry starts with its site (`DeepSeek ·` / `ChatGPT ·`). DeepMind defaults to the chat tab you activated most recently. |
| A site moved to a new domain | Add the host to `hosts` in its profile (`src/integrations/sites/deepseek.ts` or `chatgpt.ts`), to `content_scripts.matches` and `host_permissions` in `public/manifest.json`, and to `allowedHosts` in `scripts/verify-manifest.mjs`, then rebuild. |

## GitHub Mode activation

| Symptom | Cause and fix |
|---|---|
| "Inline fallback used" | The site did not show `GitHub Mode.md` as an attachment. Activation still works: the full instructions were sent as text. To attach the real file, use **Download GitHub Mode.md** on the GitHub Mode page and attach it yourself with the site's paperclip / **+** button, then send any message. |
| "DeepSeek rejected the file" | DeepSeek showed an error for the upload (file type, size, or uploads disabled while *Search* is on). Turn off *Search* in DeepSeek, or rely on the inline fallback. |
| "ChatGPT rejected the file" / upload never finishes | ChatGPT allows file uploads only when signed in and within your plan's upload limits; some modes (e.g. voice, image generation) disable uploads. Sign in, start a normal chat, or rely on the inline fallback. |
| "Activation message prepared but not sent" | **Automatically send the activation message** is off, or the site did not accept the send (for example ChatGPT is still answering). Review the message in the chat and press Enter. |
| Status stays "active" but never "confirmed" | The AI did not reply with `<<<DEEPMIND:MODE:ACTIVE>>>`. Ask it: *"Confirm GitHub Mode with the acknowledgement from section 10."* |
| Activation takes long | Upload processing can take up to a minute; sending waits up to 45 s for the site to allow sending. |

## File attachment

DeepMind gives the file to the site's own upload input (as if you chose it in the file picker), then tries paste and drag-and-drop. Success is only reported when an attachment chip with the file name appears in the input area and finishes processing (no upload text such as "Uploading 35%" and no spinner / progress bar). If a site changes how uploads work, attachment may stop working while the inline fallback keeps working. Selectors: `fileInput`, `composer`, `composerRoot`, `uploadingIndicator` in the site's profile; chip text: `uploadingPattern` / `uploadFailedPattern`.

## Command insertion

| Symptom | Cause and fix |
|---|---|
| "needs context" | `/troubleshoot` and `/add-feature` require a description in the Context field. |
| Command inserted, nothing sent | By design: review and press Enter. Enable *Send immediately* (or Settings → Automatic command submission) to send automatically. |
| Existing text in the message box | A draft is kept below the command; an earlier DeepMind command is replaced. |
| "Text could not be written into the chat message box" | Click into the message box once and retry. If the site replaced its editor, update the `composer` selectors in the site's profile. ChatGPT's editor is written with a paste event; if ChatGPT stops accepting it, DeepMind falls back to `execCommand` and a direct paragraph write. |
| "the chat did not accept the message" | The site ignored Enter and the send button — usually because it is still answering. DeepMind never presses ChatGPT's *Stop* button. The text stays in the box — send it manually. |

## Automatic scrolling

| Symptom | Cause and fix |
|---|---|
| "Paused — the chat tab is hidden" | Firefox throttles hidden tabs. Keep the chat tab visible (the DeepMind window is separate, so both can stay open side by side). |
| "The conversation stopped scrolling before its end" | The page did not move for several steps. Increase **Delay between scroll operations** (e.g. 900 ms) and choose **Slow** speed. Collected content is kept. |
| "No assistant messages were found" | Wrong conversation open, the page needs a reload (F5), or the site changed its layout so neither the answer containers nor any protocol code block could be found. Settings → Diagnostics → **Create and copy report** on that tab: the report shows which selectors match (`selectorCounts`), how the first code block is nested (`firstCodeBlockAncestry`) and whether the fallback was used (`answerLookup`). Update `assistantMessage` / `codeBlockElement` in the site's profile accordingly. |
| "The AI is still generating a response" | Wait for the answer to finish (or stop it), then extract. |
| "The chat tab switched to another conversation" | Do not change chats while extracting. |
| Extraction times out | Raise **Extraction timeout** in Settings for very long conversations. |

## File extraction

| Symptom | Cause and fix |
|---|---|
| "content came from formatted text, not a code block" | The AI did not close its code blocks correctly (e.g. ChatGPT opening a fence it never closes), so the page shows those files as formatted Markdown — headings, lists and inner code fences are lost. Click the **Copy** button under the answer in the chat, open Repository Extraction → **Import a copied answer (exact)**, paste, and press **Rebuild from pasted text**. The copied text is the original Markdown, so every file is exact. |
| "Missing standard GitHub repository files" | The AI did not output `README.md`, `LICENSE` or `.gitignore`. Send `/export-ready` — GitHub Mode section 8.1 makes the AI add every missing baseline file — then extract again. The checklist under the statistics shows every baseline item. |
| **No files found** | GitHub Mode was not active when the code was generated and the legacy heuristic found no "filename + code block" pairs. Activate GitHub Mode and send `/export-ready`, then extract again. |
| **Incomplete** files | The answer was cut off inside a file (or a code fence broke). Send `/continue` — the AI re-outputs the file — then extract again. The complete later version replaces the incomplete one. |
| **Conflicting** files | The file was output in different versions (e.g. after `/remove-bugs`). The latest complete version is used by default; see each file's versions in the preview. Change **Duplicate-file resolution** and press **Re-validate with current settings**. |
| **Not found** files | Listed in the tree but never output. Send `/export-ready` or `/continue`. |
| **Unsupported** files | Unsafe path (never included), binary type without base64, or a path used as both file and folder. |
| "STATE: CONTINUE" warning | The AI said more files are coming. Send `/continue` until it reports `STATE: COMPLETE`. |
| Files "not listed in the repository tree" | Ask for `/tree`, or ignore if intentional. |
| Content looks reformatted | The file was not inside a protocol code block, so it came from rendered text. Ask the AI to re-output that file using the protocol. |

## ZIP generation and download

| Symptom | Cause and fix |
|---|---|
| "The ZIP archive could not be generated" | Retry; check the diagnostic log. Very large repositories need enough free memory. |
| "Firefox blocked or cancelled the download" | Check Firefox Settings → General → Files and Applications → Downloads, available disk space, and that downloads are not blocked by policy. |
| Save dialog appears every time | DeepMind always asks where to save (`saveAs`). |
| Download ZIP is disabled | No file is eligible for the ZIP (all incomplete/unsupported). Enable **Include incomplete files** if you want them anyway. |

## Firefox permissions

DeepMind requests only: `storage` (settings), `scripting` (inject the content script into tabs opened before installation and hand the prompt file to the site's upload input), `downloads` (save the ZIP), and host access to `https://chat.deepseek.com/*`, `https://chatgpt.com/*` and `https://chat.openai.com/*`. If Firefox shows it as an *unverified* or *temporary* add-on, see [INSTALLATION.md](INSTALLATION.md) for permanent installation.
