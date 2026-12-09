import "server-only";

import { appendMessage, createSnapshot, getProjectWithDetails } from "@/lib/db";
import { getDeepSeekClient, getDeepSeekModel, getDeepSeekVisionModel } from "@/lib/deepseek";
import type { AgentRole, AgentStreamEvent, MessageRecord, ReferenceImage, VisualElementContext } from "@/types/atoms";
import { ALEX_TOKEN_LIMIT, PipelineError, streamCompletion } from "./completion";
import { StreamingFileParser } from "./file-parser";
import { buildAlexPrompt, buildBobPrompt, buildEmmaPrompt, buildMikePrompt, type PipelineMode, type PromptContext } from "./prompts";

type PipelineParams = {
  projectId: string;
  prompt: string;
  mode?: PipelineMode;
  visualContext?: VisualElementContext;
  errorMessage?: string;
  referenceImages?: ReferenceImage[];
  emit: (event: AgentStreamEvent) => void;
  signal?: AbortSignal;
};

const stages = {
  mike: { title: "Mike · Team Leader", kind: "plan", buildPrompt: buildMikePrompt, maxTokens: 768 },
  emma: { title: "Emma · Product Manager", kind: "plan", buildPrompt: buildEmmaPrompt, maxTokens: 1_280 },
  bob: { title: "Bob · Architect", kind: "architecture", buildPrompt: buildBobPrompt, maxTokens: 1_536 },
  alex: { title: "Alex · Engineer", kind: "code_summary", buildPrompt: buildAlexPrompt, maxTokens: ALEX_TOKEN_LIMIT },
} satisfies Record<AgentRole, { title: string; kind: MessageRecord["kind"]; buildPrompt: (context: PromptContext) => { system: string; user: string }; maxTokens: number }>;

const sequences: Record<PipelineMode, AgentRole[]> = {
  initial: ["mike", "emma", "bob", "alex"],
  iterate: ["mike", "bob", "alex"],
  fix: ["mike", "alex"],
};

export { PipelineError } from "./completion";

export async function runMultiAgentPipeline(params: PipelineParams) {
  const { projectId, prompt, visualContext, errorMessage, referenceImages, emit, signal } = params;
  signal?.throwIfAborted();
  const details = await getProjectWithDetails(projectId);
  if (!details) throw new PipelineError("Project not found.");

  const mode = params.mode ?? (details.snapshots.length ? "iterate" : "initial");
  const context: PromptContext = {
    prompt,
    theme: details.project.theme,
    mode,
    files: mode === "initial" ? {} : details.latestFiles,
    outputs: {},
    visualContext,
    errorMessage: mode === "fix" ? errorMessage : undefined,
    referenceImages,
  };
  const client = getDeepSeekClient();
  const parser = new StreamingFileParser();

  for (const agent of sequences[mode]) {
    const stage = stages[agent];
    const { system, user } = stage.buildPrompt(context);
    const images = agent === "mike" ? undefined : referenceImages;
    const model = images?.length ? getDeepSeekVisionModel() : getDeepSeekModel();
    signal?.throwIfAborted();
    emit({ type: "agent_start", agent, title: stage.title });

    const { content, output, telemetry, truncatedPlan } = await streamCompletion({
      client, model, title: stage.title, maxTokens: stage.maxTokens, system, user, images, signal, mode,
      parser: agent === "alex" ? parser : undefined,
      onDelta: (delta) => emit({ type: "agent_delta", agent, delta }),
      onFile: (file) => emit({ type: "file_write", ...file }),
    });
    const metadata = {
      ...(output && { files: output.files.map(({ path }) => path) }),
      ...(truncatedPlan && { truncated: true }),
      telemetry,
    };
    await appendMessage({
      project_id: projectId,
      role: "agent",
      agent_name: agent,
      kind: stage.kind,
      content,
      metadata,
    });
    context.outputs[agent] = content;
    emit({ type: "agent_done", agent, content, metadata });
  }

  const { files, summary } = parser.finish();
  signal?.throwIfAborted();
  const snapshot = await createSnapshot({
    project_id: projectId,
    summary: summary || context.outputs.alex || "",
    files: { ...details.latestFiles, ...Object.fromEntries(files.map((file) => [file.path, file])) },
  });
  emit({ type: "snapshot_saved", snapshot });
  emit({ type: "done", projectId });
}
