/** Human-readable extraction report (Markdown), downloadable separately from the ZIP. */
import { APP_VERSION } from "../shared/constants";
import type { FileStatus, RepositoryResult } from "../shared/types";
import { formatBytes } from "../shared/utilities";
import { renderTree } from "./tree-parser";

export const STATUS_LABELS: Record<FileStatus, string> = {
  extracted: "Successfully extracted",
  incomplete: "Incomplete",
  conflicting: "Conflicting (resolved)",
  unsupported: "Unsupported",
  "not-found": "Not found",
};

export function overallHeadline(repo: RepositoryResult): string {
  if (repo.overall === "complete") return "EXTRACTION COMPLETED";
  if (repo.overall === "empty") return "NO FILES FOUND";
  return "EXTRACTION COMPLETED WITH WARNINGS";
}

export function buildReport(repo: RepositoryResult, now = new Date()): string {
  const s = repo.stats;
  const lines: string[] = [];
  lines.push(`# DeepMind extraction report — ${repo.projectName}`, "");
  lines.push(`Generated ${now.toISOString()} by DeepMind ${APP_VERSION}.`, "");
  lines.push(`## ${overallHeadline(repo)}`, "");
  if (repo.overall === "warnings") {
    lines.push("The repository ZIP may be incomplete. Review this report before uploading to GitHub.", "");
  }
  lines.push(
    "| Metric | Count |",
    "|---|---|",
    `| Messages examined | ${s.messagesExamined} |`,
    `| Files discovered | ${s.filesDiscovered} |`,
    `| Files extracted | ${s.filesExtracted} |`,
    `| Files in ZIP | ${s.includedInZip} |`,
    `| Identical duplicates ignored | ${s.duplicates} |`,
    `| Incomplete files | ${s.incomplete} |`,
    `| Conflicting files | ${s.conflicting} |`,
    `| Unsupported files | ${s.unsupported} |`,
    `| Rejected unsafe paths | ${s.rejectedPaths} |`,
    `| Listed in tree but not found | ${s.notFound} |`,
    "",
  );
  if (repo.generatorState) lines.push(`The AI's last reported state: \`${repo.generatorState}\``, "");
  if (repo.issues.length) {
    lines.push("## Warnings", "");
    for (const i of repo.issues) lines.push(`- ${i}`);
    lines.push("");
  }
  if (repo.baseline.length) {
    lines.push("## GitHub repository checklist", "", "| Item | Required | Present |", "|---|---|---|");
    for (const b of repo.baseline) lines.push(`| ${b.label} | ${b.required ? "yes" : "recommended"} | ${b.present ? `yes (\`${b.matched}\`)` : "**no**"} |`);
    lines.push("");
  }
  const zipped = repo.files.filter((f) => f.includedInZip).map((f) => f.path);
  lines.push("## Files in the ZIP", "", "```text", renderTree(zipped, repo.projectName) || "(none)", "```", "");
  lines.push("## All files", "", "| Path | Status | Size | In ZIP | Notes |", "|---|---|---|---|---|");
  for (const f of repo.files) {
    const notes = f.notes.join(" ").replace(/\|/g, "\\|");
    lines.push(`| \`${f.path.replace(/\|/g, "\\|")}\` | ${STATUS_LABELS[f.status]} | ${formatBytes(f.size)} | ${f.includedInZip ? "yes" : "no"} | ${notes} |`);
  }
  lines.push("");
  return lines.join("\n");
}
