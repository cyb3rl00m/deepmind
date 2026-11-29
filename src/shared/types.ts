/** Shared domain types used across the background script, content script and dashboard. */

// ---------------------------------------------------------------------------
// Conversation capture
// ---------------------------------------------------------------------------

export type MessageRole = "assistant" | "user";

/**
 * A rendered message is captured as an ordered list of segments.
 * `code` segments come verbatim from <pre> elements (exact source text);
 * `text` segments are rendered prose (Markdown formatting already applied by the site).
 */
export interface Segment {
  kind: "text" | "code";
  text: string;
  /** Language label of a code block, if the site exposes one. */
  lang?: string;
}

/** A message as seen in the DOM at one moment (before de-duplication). */
export interface VisibleMessage {
  /** Stable identifier taken from the DOM (data-* attribute), when available. */
  domKey?: string;
  role: MessageRole;
  segments: Segment[];
}

/** A message stored by the collector, de-duplicated and ordered. */
export interface CollectedMessage {
  key: string;
  role: MessageRole;
  segments: Segment[];
  textLength: number;
}

// ---------------------------------------------------------------------------
// Parsing
// ---------------------------------------------------------------------------

export type FileSource = "protocol" | "legacy";

export interface ParsedFileBlock {
  /** Path exactly as written in the block (trimmed). */
  rawPath: string;
  type: string;
  encoding: "utf-8" | "base64";
  content: string;
  /** True only when CONTENT:START and CONTENT:END were both found in one contiguous region. */
  complete: boolean;
  /** Problems that make the block unreliable (missing markers, cut-off output…). */
  problems: string[];
  /** Informational remarks (e.g. TYPE guessed from the extension). */
  notes: string[];
  messageIndex: number;
  /** Global order of appearance across the conversation. */
  order: number;
  chunk?: { index: number; total: number };
  source: FileSource;
  /** Content was taken from rendered prose rather than a code block — formatting may have been altered by the site. */
  fromRenderedText: boolean;
}

export interface ParsedTree {
  messageIndex: number;
  order: number;
  text: string;
  complete: boolean;
}

export interface ParsedStatus {
  messageIndex: number;
  order: number;
  fields: Record<string, string>;
  complete: boolean;
}

export interface ParseIssue {
  messageIndex: number;
  severity: "warning" | "error";
  message: string;
}

export interface ParseResult {
  files: ParsedFileBlock[];
  trees: ParsedTree[];
  statuses: ParsedStatus[];
  issues: ParseIssue[];
  messagesParsed: number;
}

export interface TreeEntry {
  path: string;
  isDir: boolean;
}

export interface ParsedTreeStructure {
  projectName?: string;
  entries: TreeEntry[];
}

// ---------------------------------------------------------------------------
// Repository reconstruction
// ---------------------------------------------------------------------------

export type FileStatus = "extracted" | "incomplete" | "conflicting" | "unsupported" | "not-found";

export type DuplicateStrategy = "latest" | "earliest" | "keep-all";

export interface FileVersionInfo {
  messageIndex: number;
  complete: boolean;
  size: number;
  selected: boolean;
}

export interface RepositoryFile {
  /** Normalised safe path relative to the repository root (or the raw path for rejected entries). */
  path: string;
  status: FileStatus;
  type: string;
  encoding: "utf-8" | "base64";
  /** Selected content (text, or base64 data when encoding is base64). Empty for not-found entries. */
  content: string;
  size: number;
  includedInZip: boolean;
  source: FileSource;
  notes: string[];
  versions: FileVersionInfo[];
}

export interface RepositoryStats {
  messagesExamined: number;
  filesDiscovered: number;
  filesExtracted: number;
  duplicates: number;
  incomplete: number;
  conflicting: number;
  unsupported: number;
  notFound: number;
  rejectedPaths: number;
  includedInZip: number;
}

export type OverallState = "complete" | "warnings" | "empty";

export interface RepositoryResult {
  projectName: string;
  files: RepositoryFile[];
  treeEntries: TreeEntry[] | null;
  stats: RepositoryStats;
  issues: string[];
  overall: OverallState;
  generatorState?: string;
  /** GitHub repository baseline checklist (README, LICENSE, .gitignore, CI, …). */
  baseline: BaselineCheckItem[];
}

export interface BaselineCheckItem {
  id: string;
  label: string;
  required: boolean;
  present: boolean;
  matched?: string;
}

export interface BuildOptions {
  duplicateStrategy: DuplicateStrategy;
  includeIncomplete: boolean;
  includeUnsupported: boolean;
  legacyParsing: boolean;
  /** Missing README / LICENSE / .gitignore prevents a "complete" verdict. */
  requireGitHubBaseline: boolean;
}

// ---------------------------------------------------------------------------
// Integration / status
// ---------------------------------------------------------------------------

/** Supported chat websites. */
export type SiteId = "deepseek" | "chatgpt";

export interface SiteRef {
  id: SiteId;
  name: string;
}

export interface PageState {
  url: string;
  /** Chat website the page belongs to. */
  site: SiteRef;
  supported: boolean;
  composerFound: boolean;
  /** Composer missing shortly after load usually means the page is still loading. */
  loading: boolean;
  conversationId: string | null;
  assistantMessages: number;
  githubMode: {
    activationSent: boolean;
    acknowledged: boolean;
  };
}

/** Structure of one code block for the page report (no text). */
export interface CodeBlockProbe {
  attributes: string[];
  textLength: number;
  textNewlines: number;
  innerTextNewlines: number;
  containsProtocolMarker: boolean;
  outline: string[];
}

/** Structure-only report of the chat page (no conversation text). */
export interface PageDiagnostics {
  site: SiteId;
  path: string;
  readyState: string;
  composerFound: boolean;
  answerLookup: "selectors" | "message-ids" | "protocol-blocks" | "none";
  answersFound: number;
  preElements: number;
  codeElements: number;
  protocolCodeBlocks: number;
  selectorCounts: Record<string, Record<string, number>>;
  firstCodeBlockAncestry: string[];
  /** Text nodes containing "DEEPMIND:" anywhere on the page. */
  markerTextNodes: number;
  codeBlockWithMarker: CodeBlockProbe | null;
  codeBlockWithoutPre: CodeBlockProbe | null;
  dataAttributes: string[];
}

export interface StepResult {
  step: string;
  ok: boolean;
  detail: string;
}

export interface ActivationResult {
  ok: boolean;
  method: "attachment" | "inline" | "none";
  sent: boolean;
  steps: StepResult[];
  error?: IntegrationErrorInfo;
}

export interface IntegrationErrorInfo {
  code: string;
  message: string;
  recovery?: string;
}

export interface ChatTabInfo {
  id: number;
  site: SiteRef;
  windowId: number;
  title: string;
  url: string;
  active: boolean;
  preferred: boolean;
}

// ---------------------------------------------------------------------------
// Extraction run (content script -> dashboard)
// ---------------------------------------------------------------------------

export type ExtractionPhase = "starting" | "to-top" | "scanning" | "paused" | "finishing" | "done";

export interface ExtractionProgress {
  phase: ExtractionPhase;
  messagesExamined: number;
  scrollTop: number;
  scrollHeight: number;
  clientHeight: number;
  /** 0..1 when a meaningful estimate exists, otherwise null (indeterminate). */
  fraction: number | null;
  note: string;
}

export type ExtractionEndStatus = "completed" | "cancelled" | "timeout" | "error";

export interface ExtractionOptions {
  stepRatio: number;
  delayMs: number;
  timeoutMs: number;
  restoreScroll: boolean;
}
