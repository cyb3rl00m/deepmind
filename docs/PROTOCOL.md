# DEEPMIND-PROTOCOL/1

The file-output protocol the AI (DeepSeek or ChatGPT) follows in GitHub Mode. The authoritative instructions for the model are in [`src/prompts/github-mode.md`](../src/prompts/github-mode.md); this page describes how the extension interprets them.

## Why code blocks

DeepSeek and ChatGPT render Markdown. Prose loses indentation, `*`, `_`, `#` and HTML-like text, but the text inside a fenced code block reaches the DOM verbatim in a `<pre>` element. Therefore every protocol block is a fenced code block with the info string `deepmind`, opened with **four backticks** (longer when the file itself contains four or more), so ordinary triple-backtick fences inside Markdown files do not end the block.

## Markers

Each marker must be alone on its line (surrounding whitespace is ignored).

```text
<<<DEEPMIND:TREE:START>>>     <<<DEEPMIND:TREE:END>>>
<<<DEEPMIND:FILE:START>>>     <<<DEEPMIND:FILE:END>>>
<<<DEEPMIND:CONTENT:START>>>  <<<DEEPMIND:CONTENT:END>>>
<<<DEEPMIND:STATUS:START>>>   <<<DEEPMIND:STATUS:END>>>
<<<DEEPMIND:MODE:ACTIVE>>>    (acknowledgement only)
```

A marker appearing inside a line (e.g. in a string literal) is not a marker. Unknown `<<<DEEPMIND:…>>>` lines are reported and ignored.

## File block

```text
<<<DEEPMIND:FILE:START>>>
PATH: src/main.ts          required, relative, forward slashes
TYPE: TypeScript           required (guessed from the extension if missing, with a note)
ENCODING: base64           optional, binary files only
CHUNK: 2/3                 optional, for files split across blocks
<<<DEEPMIND:CONTENT:START>>>
…content…
<<<DEEPMIND:CONTENT:END>>>
<<<DEEPMIND:FILE:END>>>
```

**Content** = the lines strictly between `CONTENT:START` and `CONTENT:END`, joined with `\n`, plus one final `\n` when there is at least one line. No lines → empty file.

**Complete** only when both content markers are found within one contiguous region:
- if `CONTENT:START` is inside a code block, `CONTENT:END` must be in the same code block — if the block ends first (output cut off, or the fence was broken by the content), the file is **incomplete**;
- if the markers are in prose and exactly one code block sits between them, that code block is used verbatim;
- content taken from prose is accepted but flagged (rendering may have changed it) and prevents a "complete" verdict;
- a new `FILE:START`, a `FILE:END` before `CONTENT:END`, or the end of the message also make the file incomplete;
- a missing `FILE:END` after a complete content region is only a note.

## Chunks

`CHUNK: n/total` blocks with the same `PATH` are joined in order with nothing inserted between chunks. Missing, out-of-order or incomplete chunks make that version incomplete.

## Tree block

Box-drawing (`├──`, `└──`, `│`), ASCII (`|--`, `` `-- ``) or plain indentation. The first line `Name/` with all other lines indented is the project root (project name). Hierarchy comes from the prefix width, so any consistent indentation works. Trailing annotations (`# …`, `// …`, `<- …`) are ignored.

## Status block

`KEY: value` lines. Used keys: `PROJECT` (archive name), `STATE` (`CONTINUE` → warning), `FILES_REMAINING` (shown in the warning). Others (`MESSAGE`, `FILES_IN_THIS_MESSAGE`, `FILES_COMPLETED_TOTAL`, `NOTES`) are kept for the model's own bookkeeping.

## Paths

Accepted after normalisation (trim, strip quotes/backticks, drop leading `./`, collapse `//`, drop `.` segments). Rejected: empty, control characters, backslashes, drive letters, leading `/` or `~`, trailing `/`, any `..` segment, `< > : " | ? *`, components ending in a dot or space, Windows device names, components over 255 characters, paths over 1024 characters. If every path starts with the project folder name, that prefix is removed.

## Legacy compatibility

Answers without protocol blocks are scanned for a code block preceded by a line that is only a path (`### src/app.ts`, `**package.json**`, `File: lib/x.py`, `src/a.ts (updated)`), or a code block whose first line is a path comment (`// src/app.ts`, `# app/main.py`). Bare names need a well-known extension; product names like `Node.js` are excluded. Legacy files are used only for paths without protocol blocks and are labelled in the preview.
