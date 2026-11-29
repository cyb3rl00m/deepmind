/**
 * Checks whether a reconstructed repository contains the files a GitHub
 * repository is expected to have. README, LICENSE and .gitignore are
 * required: a repository without them is never reported as complete (unless
 * the user turns the requirement off). The rest are recommended and shown as
 * a checklist.
 *
 * Must stay in sync with section 8 ("GitHub repository baseline") of
 * src/prompts/github-mode.md.
 */

import type { BaselineCheckItem } from "../shared/types";

/** One checklist entry; `matched` is the path that satisfied it. */
export type BaselineItem = BaselineCheckItem;

interface BaselineRule {
  id: string;
  label: string;
  required: boolean;
  test: (path: string) => boolean;
}

const root = (re: RegExp) => (p: string) => !p.includes("/") && re.test(p);

const RULES: BaselineRule[] = [
  { id: "readme", label: "README.md", required: true, test: root(/^readme(\.(md|markdown|rst|txt|adoc))?$/i) },
  { id: "license", label: "LICENSE", required: true, test: root(/^(licen[sc]e|copying)(\.(md|txt))?$/i) },
  { id: "gitignore", label: ".gitignore", required: true, test: (p) => p === ".gitignore" },
  { id: "changelog", label: "CHANGELOG.md", required: false, test: root(/^(changelog|changes|history)(\.(md|txt))?$/i) },
  {
    id: "contributing",
    label: "CONTRIBUTING.md",
    required: false,
    test: (p) => /^(\.github\/|docs\/)?contributing(\.md)?$/i.test(p),
  },
  { id: "security", label: "SECURITY.md", required: false, test: (p) => /^(\.github\/|docs\/)?security(\.md)?$/i.test(p) },
  { id: "editorconfig", label: ".editorconfig", required: false, test: (p) => p === ".editorconfig" },
  { id: "gitattributes", label: ".gitattributes", required: false, test: (p) => p === ".gitattributes" },
  { id: "ci", label: "CI workflow (.github/workflows/*.yml)", required: false, test: (p) => /^\.github\/workflows\/[^/]+\.ya?ml$/i.test(p) },
  {
    id: "issue-templates",
    label: "Issue templates (.github/ISSUE_TEMPLATE/)",
    required: false,
    test: (p) => /^\.github\/ISSUE_TEMPLATE\/[^/]+$/i.test(p),
  },
  {
    id: "pr-template",
    label: "Pull request template",
    required: false,
    test: (p) => /^(\.github\/|docs\/)?pull_request_template\.md$/i.test(p) || /^\.github\/PULL_REQUEST_TEMPLATE\/[^/]+\.md$/i.test(p),
  },
];

export function checkGitHubBaseline(paths: readonly string[]): BaselineItem[] {
  return RULES.map((r) => {
    const matched = paths.find((p) => r.test(p));
    return { id: r.id, label: r.label, required: r.required, present: !!matched, matched };
  });
}

export function missingRequired(items: readonly BaselineItem[]): BaselineItem[] {
  return items.filter((i) => i.required && !i.present);
}
