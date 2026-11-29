/**
 * Central command configuration.
 *
 * Adding a command = adding one entry here (and describing it in
 * src/prompts/github-mode.md section 7). The dashboard renders buttons from
 * this list automatically; a unit test checks that every command here is
 * documented in the prompt.
 */

export type CommandInput = "none" | "optional" | "required";
export type CommandCategory = "analyse" | "change" | "output";

export interface CommandDefinition {
  id: string;
  /** Slash command sent to the chat. */
  command: string;
  label: string;
  description: string;
  input: CommandInput;
  placeholder?: string;
  category: CommandCategory;
}

export const COMMANDS: readonly CommandDefinition[] = [
  {
    id: "debug",
    command: "/debug",
    label: "Debug",
    description: "Find programming errors, logic mistakes and runtime failures — file, location, cause and fix.",
    input: "optional",
    placeholder: "Optional scope, e.g. src/api/",
    category: "analyse",
  },
  {
    id: "troubleshoot",
    command: "/troubleshoot",
    label: "Troubleshoot",
    description: "Trace a reported issue through the architecture and propose a systematic fix.",
    input: "required",
    placeholder: "Describe the issue, e.g. The application crashes when I open settings",
    category: "analyse",
  },
  {
    id: "remove-bugs",
    command: "/remove-bugs",
    label: "Remove bugs",
    description: "Fix identified bugs and output complete corrected files, preserving working functionality.",
    input: "optional",
    placeholder: "Optional scope",
    category: "change",
  },
  {
    id: "optimise",
    command: "/optimise",
    label: "Optimise",
    description: "Improve performance and resource use without changing the architecture unnecessarily.",
    input: "optional",
    placeholder: "Optional scope",
    category: "change",
  },
  {
    id: "refactor",
    command: "/refactor",
    label: "Refactor",
    description: "Improve organisation, readability and consistency without breaking behaviour.",
    input: "optional",
    placeholder: "Optional scope",
    category: "change",
  },
  {
    id: "audit",
    command: "/audit",
    label: "Audit",
    description: "Comprehensive audit: quality, security, dependencies, configuration — confirmed issues vs. potential risks.",
    input: "none",
    category: "analyse",
  },
  {
    id: "add-feature",
    command: "/add-feature",
    label: "Add feature",
    description: "Inspect the repository, then implement a new feature following existing conventions.",
    input: "required",
    placeholder: "Describe the feature, e.g. Create a user authentication system",
    category: "change",
  },
  {
    id: "explain",
    command: "/explain",
    label: "Explain",
    description: "Explain the repository structure and how its components interact.",
    input: "optional",
    placeholder: "Optional scope",
    category: "analyse",
  },
  {
    id: "tests",
    command: "/tests",
    label: "Tests",
    description: "Analyse test coverage and generate or improve tests.",
    input: "optional",
    placeholder: "Optional scope",
    category: "change",
  },
  {
    id: "tree",
    command: "/tree",
    label: "Tree",
    description: "Request a fresh, complete repository tree.",
    input: "none",
    category: "output",
  },
  {
    id: "continue",
    command: "/continue",
    label: "Continue",
    description: "Continue incomplete repository output from the exact next file.",
    input: "none",
    category: "output",
  },
  {
    id: "export-ready",
    command: "/export-ready",
    label: "Export ready",
    description: "Complete the repository for GitHub: output missing or outdated files, add README, LICENSE, .gitignore, tests, CI and the other baseline files, and produce a completeness report.",
    input: "none",
    category: "output",
  },
];
