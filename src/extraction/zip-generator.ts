/**
 * Packages a reconstructed repository into a ZIP archive (JSZip, bundled locally).
 *
 * Layout: <ProjectName>.zip contains a single top-level folder <ProjectName>/
 * holding the repository exactly as reconstructed. No extra files are added;
 * the extraction report is offered as a separate download.
 */
import JSZip from "jszip";
import type { RepositoryResult } from "../shared/types";
import { decodeBase64 } from "../shared/utilities";
import { validatePath } from "./file-validator";

export interface ZipOutput {
  data: Uint8Array;
  fileName: string;
  fileCount: number;
}

export function archiveFileName(projectName: string): string {
  return `${projectName}.zip`;
}

export async function generateZip(repo: RepositoryResult, opts: { rootFolder?: boolean } = {}): Promise<ZipOutput> {
  const rootFolder = opts.rootFolder ?? true;
  const zip = new JSZip();
  const base = rootFolder ? zip.folder(repo.projectName) : zip;
  if (!base) throw new Error("could not create the root folder in the archive");
  let fileCount = 0;
  for (const file of repo.files) {
    if (!file.includedInZip) continue;
    // Defence in depth: re-validate every path immediately before writing.
    const check = validatePath(file.path);
    if (!check.ok || check.path !== file.path) {
      throw new Error(`refusing to write unsafe path "${file.path}"`);
    }
    const data = file.encoding === "base64" ? decodeBase64(file.content) : file.content;
    base.file(check.path, data, { createFolders: true, binary: file.encoding === "base64" });
    fileCount++;
  }
  const data = await zip.generateAsync({
    type: "uint8array",
    compression: "DEFLATE",
    compressionOptions: { level: 6 },
    platform: "UNIX",
  });
  return { data, fileName: archiveFileName(repo.projectName), fileCount };
}
