import "server-only";

import { appendMessage, getProjectWithDetails } from "@/lib/db";
import { getDeepSeekClient, getDeepSeekModel, getDeepSeekVisionModel } from "@/lib/deepseek";
import type { RaceCandidateDefinition, RaceStreamEvent, ReferenceImage } from "@/types/atoms";
import { ALEX_TOKEN_LIMIT, PipelineError, streamCompletion } from "./completion";
import { StreamingFileParser } from "./file-parser";
import { buildAlexPrompt } from "./prompts";

export async function runRace({ projectId, prompt, referenceImages, emit, signal }: {
  projectId: string;
  prompt: string;
  referenceImages?: ReferenceImage[];
  emit: (event: RaceStreamEvent) => void;
  signal: AbortSignal;
}) {
  signal.throwIfAborted();
  const visionModel = getDeepSeekVisionModel();
  const candidates: RaceCandidateDefinition[] = [
    { id: "A", label: "方案 A", styleDirection: "极简清晰 · 结构克制", model: referenceImages?.length ? visionModel : getDeepSeekModel() },
    { id: "B", label: "方案 B", styleDirection: "视觉张力 · 丰富交互", model: visionModel },
  ];
  emit({ type: "race_start", prompt, candidates });

  const details = await getProjectWithDetails(projectId);
  signal.throwIfAborted();
  if (!details) throw new PipelineError("Project not found.");
  const mode = details.snapshots.length ? "iterate" : "initial";
  const baseFiles = details.latestFiles;
  const { system, user } = buildAlexPrompt({
    prompt, theme: details.project.theme, mode, files: baseFiles, outputs: {}, referenceImages,
  });
  const client = getDeepSeekClient();

  const results = await Promise.allSettled(candidates.map(async ({ id, label, model, styleDirection }) => {
    const direction = id === "A"
      ? "强调留白、清晰信息层级和直觉交互。"
      : "强调精致卡片层次、微动效反馈和丰富的状态可视化。";
    try {
      const { content: summary, output, telemetry } = await streamCompletion({
        client, model, title: label, maxTokens: ALEX_TOKEN_LIMIT,
        system: `${system}\n本方案的设计取向为「${styleDirection}」。${direction}`,
        user, images: referenceImages, signal, mode, parser: new StreamingFileParser(),
        onFile: (file) => emit({ type: "candidate_file", candidate: id, ...file }),
      });
      if (!output) throw new PipelineError("方案没有返回可用文件。");
      const files = { ...baseFiles, ...Object.fromEntries(output.files.map((file) => [file.path, file])) };
      emit({ type: "candidate_done", candidate: id, files, summary, telemetry });
      return { id, model, summary, telemetry };
    } catch (cause) {
      const message = signal.aborted
        ? "方案生成已停止或超时。"
        : cause instanceof PipelineError ? cause.message : "方案生成失败，请重试。";
      emit({ type: "candidate_error", candidate: id, message });
      throw new PipelineError(message);
    }
  }));

  const report = results.map((result, index) => result.status === "fulfilled"
    ? result.value
    : { id: candidates[index].id, model: candidates[index].model, error: (result.reason as Error).message });
  const content = report.map((candidate) => {
    if ("error" in candidate) return `**方案 ${candidate.id}** · ${candidate.model} · ${candidate.error}`;
    const { durationMs, totalTokens } = candidate.telemetry;
    const tokens = totalTokens === undefined ? "" : ` · ${totalTokens.toLocaleString("en-US")} tok`;
    return `**方案 ${candidate.id}** · ${candidate.model} · ${(durationMs / 1000).toFixed(1)}s${tokens}\n${candidate.summary}`;
  }).join("\n\n");
  await appendMessage({
    project_id: projectId, role: "agent", agent_name: "mike", kind: "plan",
    content: `## Race Mode 竞速汇总\n\n${content}`,
    metadata: { mode: "race", candidates: report },
  });
}
