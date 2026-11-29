import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  buildAttachmentActivationMessage,
  buildInlineActivationMessage,
  isAcknowledgement,
  isActivationText,
  loadGitHubModePrompt,
  validatePrompt,
} from "../../src/github-mode/github-mode";
import { buildCommandText, getCommand, getCommands, startsWithKnownCommand } from "../../src/github-mode/command-registry";
import { composeCommandValue } from "../../src/integrations/chat/composer";
import { MARKERS } from "../../src/shared/constants";
import { DEFAULT_SETTINGS, extractionOptionsFrom, normalizeSettings } from "../../src/settings/settings";
import { redact } from "../../src/shared/logger";
import { toErrorInfo } from "../../src/shared/errors";

const PROMPT = readFileSync(path.join(__dirname, "../../src/prompts/github-mode.md"), "utf8");

describe("GitHub Mode prompt", () => {
  it("loads the bundled Markdown prompt", async () => {
    const text = await loadGitHubModePrompt(
      (p) => `moz-extension://test/${p}`,
      async (url) => {
        expect(url).toBe("moz-extension://test/prompts/github-mode.md");
        return { ok: true, status: 200, text: async () => PROMPT };
      },
    );
    expect(text).toBe(PROMPT);
  });

  it("fails clearly when the prompt cannot be loaded", async () => {
    await expect(loadGitHubModePrompt((p) => p, async () => ({ ok: false, status: 404, text: async () => "" }))).rejects.toMatchObject({ code: "PROMPT_LOAD_FAILED" });
    expect(() => validatePrompt("just text")).toThrow(/protocol/);
  });

  it("documents every protocol marker and every command", () => {
    for (const m of Object.values(MARKERS)) expect(PROMPT).toContain(m);
    for (const c of getCommands()) expect(PROMPT).toContain(`### \`${c.command}`);
    for (const phrase of ["Rest of the code remains unchanged", "/continue", "STATE: COMPLETE", "CHUNK:", "four backticks"]) {
      expect(PROMPT).toContain(phrase);
    }
  });

  it("builds the activation messages", () => {
    const short = buildAttachmentActivationMessage();
    expect(isActivationText(short)).toBe(true);
    expect(short).toContain('"GitHub Mode.md"');
    expect(short.length).toBeLessThan(1000);
    expect(short).toContain("complete GitHub repository");
    expect(buildInlineActivationMessage(PROMPT)).toContain("complete GitHub repository");
    const inline = buildInlineActivationMessage(PROMPT);
    expect(isActivationText(inline)).toBe(true);
    expect(inline).toContain("===== BEGIN GitHub Mode.md =====");
    expect(inline).toContain(PROMPT.trim());
    expect(inline.trimEnd().endsWith("===== END GitHub Mode.md =====")).toBe(true);
    expect(isAcknowledgement("<<<DEEPMIND:MODE:ACTIVE>>>\nGitHub Mode is active.")).toBe(true);
    expect(isAcknowledgement("hello")).toBe(false);
  });
});

describe("GitHub repository baseline in the prompt", () => {
  it("requires every file the extractor checks for, including single-file projects", async () => {
    const { checkGitHubBaseline } = await import("../../src/extraction/github-baseline");
    const section = PROMPT.slice(PROMPT.indexOf("### 8.1"), PROMPT.indexOf("### 8.2"));
    expect(section.length).toBeGreaterThan(1000);
    for (const item of checkGitHubBaseline([])) {
      const name = item.label.split(" ")[0]!.replace(/\(.*$/, "");
      expect(section, item.label).toContain(item.id === "ci" ? ".github/workflows/ci.yml" : item.id === "issue-templates" ? ".github/ISSUE_TEMPLATE/" : item.id === "pr-template" ? "pull_request_template.md" : name);
    }
    expect(PROMPT).toMatch(/single-file game is still a repository/);
  });
});

describe("command registry", () => {
  it("defines all required commands", () => {
    expect(getCommands().map((c) => c.command)).toEqual([
      "/debug", "/troubleshoot", "/remove-bugs", "/optimise", "/refactor", "/audit",
      "/add-feature", "/explain", "/tests", "/tree", "/continue", "/export-ready",
    ]);
    expect(new Set(getCommands().map((c) => c.id)).size).toBe(getCommands().length);
  });

  it("produces the correct command text", () => {
    expect(buildCommandText("debug")).toBe("/debug");
    expect(buildCommandText("debug", "  src/api  ")).toBe("/debug src/api");
    expect(buildCommandText("add-feature", "Create a user authentication system")).toBe("/add-feature Create a user authentication system");
    expect(buildCommandText("troubleshoot", "The app crashes\nwhen I open settings")).toBe("/troubleshoot\nThe app crashes\nwhen I open settings");
    expect(buildCommandText("tree", "ignored context")).toBe("/tree");
    expect(() => buildCommandText("add-feature", "  ")).toThrow(/needs/);
    expect(() => buildCommandText("nope")).toThrow();
    expect(getCommand("continue")?.input).toBe("none");
  });

  it("combines commands with an existing draft", () => {
    expect(startsWithKnownCommand("/debug something")).toBe(true);
    expect(startsWithKnownCommand("/unknown")).toBe(false);
    expect(composeCommandValue("", "/debug")).toBe("/debug");
    expect(composeCommandValue("/audit", "/debug")).toBe("/debug");
    expect(composeCommandValue("my notes", "/debug")).toBe("/debug\n\nmy notes");
  });
});

describe("settings, logging and errors", () => {
  it("normalises corrupted settings to safe values", () => {
    expect(normalizeSettings(undefined)).toEqual(DEFAULT_SETTINGS);
    const s = normalizeSettings({ extraction: { scrollDelayMs: -5, timeoutSeconds: 1e9, duplicateStrategy: "bogus", scrollSpeed: "fast" }, general: { appearance: "light" } });
    expect(s.extraction.scrollDelayMs).toBe(100);
    expect(s.extraction.timeoutSeconds).toBe(3600);
    expect(s.extraction.duplicateStrategy).toBe("latest");
    expect(s.general.appearance).toBe("light");
    expect(extractionOptionsFrom(s)).toMatchObject({ stepRatio: 0.85, timeoutMs: 3_600_000 });
  });

  it("redacts credentials and truncates long values in logs", () => {
    expect(redact("cookie=abc123 token: xyz")).not.toMatch(/abc123|xyz/);
    expect(redact("x".repeat(500)).length).toBeLessThan(260);
  });

  it("maps browser errors to specific, actionable errors", () => {
    expect(toErrorInfo(new Error("Could not establish connection. Receiving end does not exist.")).code).toBe("CONTENT_SCRIPT_UNAVAILABLE");
    expect(toErrorInfo(new Error("Invalid tab ID: 5")).code).toBe("TAB_CLOSED");
    const generic = toErrorInfo(new Error("boom"), "ZIP_FAILED");
    expect(generic.code).toBe("ZIP_FAILED");
    expect(generic.recovery).toBeTruthy();
    expect(generic.message).not.toMatch(/something went wrong/i);
  });
});
