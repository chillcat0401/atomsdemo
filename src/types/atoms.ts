export type AgentRole = "mike" | "emma" | "bob" | "alex";

export type AgentTelemetry = {
  model: string;
  durationMs: number;
  promptTokens?: number;
  completionTokens?: number;
  totalTokens?: number;
  continued?: boolean;
  source?: "demo";
};

export type ThemePresetId =
  | "minimal-modern"
  | "cyber-dark"
  | "warm-editorial"
  | "playful-saas";

export type VirtualFile = {
  path: string;
  content: string;
  language: "html" | "css" | "javascript" | "json" | "markdown";
};

export type VirtualFileMap = Record<string, VirtualFile>;

export type ProjectRecord = {
  id: string;
  title: string;
  prompt: string;
  theme: ThemePresetId;
  status: "idle" | "generating" | "ready" | "error";
  current_snapshot_id: string | null;
  is_demo: boolean;
  created_at: string;
  updated_at: string;
};

export type MessageRecord = {
  id: string;
  project_id: string;
  role: "user" | "assistant" | "agent";
  agent_name: AgentRole | null;
  kind: "text" | "plan" | "architecture" | "code_summary" | "error";
  content: string;
  metadata: Record<string, unknown>;
  created_at: string;
};

export type SnapshotRecord = {
  id: string;
  project_id: string;
  version: number;
  summary: string;
  files: VirtualFileMap;
  created_at: string;
};

export type VisualElementContext = {
  selector: string;
  tagName: string;
  text: string;
  styles: Record<string, string>;
  outerHtmlSnippet: string;
};

export type ReferenceImage = {
  dataUrl: string;
  thumbnailUrl: string;
  name?: string;
};

export type AgentStreamEvent =
  | { type: "agent_start"; agent: AgentRole; title: string }
  | { type: "agent_delta"; agent: AgentRole; delta: string }
  | { type: "agent_done"; agent: AgentRole; content: string; metadata?: Record<string, unknown> }
  | { type: "file_write"; path: string; language: VirtualFile["language"]; content: string }
  | { type: "snapshot_saved"; snapshot: SnapshotRecord }
  | { type: "error"; message: string }
  | { type: "done"; projectId: string };

export type RaceCandidateId = "A" | "B";
export type RaceCandidateTelemetry = Omit<AgentTelemetry, "source">;

export type RaceCandidateDefinition = {
  id: RaceCandidateId;
  label: string;
  styleDirection: string;
  model: string;
};

export type RaceStreamEvent =
  | { type: "race_start"; prompt: string; candidates: RaceCandidateDefinition[] }
  | ({ type: "candidate_file"; candidate: RaceCandidateId } & VirtualFile)
  | { type: "candidate_done"; candidate: RaceCandidateId; files: VirtualFileMap; summary: string; telemetry: RaceCandidateTelemetry }
  | { type: "candidate_error"; candidate: RaceCandidateId; message: string }
  | { type: "error"; message: string }
  | { type: "done"; projectId: string };
