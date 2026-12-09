import "server-only";

import OpenAI from "openai";
import type { ChatCompletionMessageParam } from "openai/resources/chat/completions";
import type { AgentTelemetry, ReferenceImage, VirtualFile } from "@/types/atoms";
import type { StreamingFileParser } from "./file-parser";
import type { PipelineMode } from "./prompts";

export const ALEX_TOKEN_LIMIT = 8_192;

export class PipelineError extends Error {}

type TokenUsage = Partial<Record<"prompt_tokens" | "completion_tokens" | "total_tokens", number>>;

function sumTokens(attempts: (TokenUsage | undefined)[], field: keyof TokenUsage): number | undefined {
  let total = 0;
  for (const attempt of attempts) {
    const count = attempt?.[field];
    // An incomplete set of usage reports should not masquerade as a stage total.
    if (typeof count !== "number" || !Number.isSafeInteger(count) || count < 0) return undefined;
    total += count;
  }
  return total;
}

function alexFileError(parser: StreamingFileParser, mode: PipelineMode): string | undefined {
  const { files } = parser.finish();
  if (!files.length) {
    return "Alex did not produce any complete file blocks. The previous snapshot was preserved.";
  }
  if (mode === "initial") {
    const required = { "index.html": "html", "styles.css": "css", "app.js": "javascript" };
    const missing = Object.entries(required).filter(([path, language]) =>
      !files.some((file) => file.path === path && file.language === language && file.content.trim())
    );
    if (missing.length) return `Alex did not complete the initial files: ${missing.join(", ")}.`;
  }
  if (parser.hasUnclosedFile) {
    return "Alex left a file block unfinished. The previous snapshot was preserved.";
  }
}

export async function streamCompletion({
  client, model, title, maxTokens, system, user, images, signal, parser, mode, onDelta, onFile,
}: {
  client: OpenAI;
  model: string;
  title: string;
  maxTokens: number;
  system: string;
  user: string;
  images?: ReferenceImage[];
  signal?: AbortSignal;
  parser?: StreamingFileParser;
  mode: PipelineMode;
  onDelta?: (delta: string) => void;
  onFile?: (file: VirtualFile) => void;
}) {
  let rawContent = "";
  let durationMs = 0;
  let continued = false;
  const attempts: (TokenUsage | undefined)[] = [];
  const messages: ChatCompletionMessageParam[] = [
    { role: "system", content: system },
    {
      role: "user",
      content: images?.length
        ? [
          { type: "text", text: user },
          ...images.map(({ dataUrl }) => ({ type: "image_url" as const, image_url: { url: dataUrl } })),
        ]
        : user,
    },
  ];

  async function consume(requestMessages: ChatCompletionMessageParam[]) {
    let reason: string | null = null;
    let usage: TokenUsage | undefined;
    signal?.throwIfAborted();
    const started = performance.now();
    try {
      const completion = {
        model,
        stream: true as const,
        stream_options: { include_usage: true },
        max_tokens: maxTokens,
        thinking: { type: "disabled" },
        messages: requestMessages,
      };
      const stream = await client.chat.completions.create(completion, { signal, maxRetries: 0 });

      for await (const chunk of stream) {
        signal?.throwIfAborted();
        if (chunk.usage) usage = chunk.usage;
        const choice = chunk.choices[0];
        const delta = choice?.delta?.content;
        if (choice?.finish_reason) reason = choice.finish_reason;
        if (!delta) continue;

        rawContent += delta;
        onDelta?.(delta);
        if (parser) {
          for (const file of parser.push(delta)) onFile?.(file);
        }
      }
    } catch (cause) {
      signal?.throwIfAborted();
      if (cause instanceof OpenAI.APIError && cause.status) {
        throw new PipelineError(`${title}: DeepSeek returned HTTP ${cause.status}.`);
      }
      throw new PipelineError(`${title}: DeepSeek streaming request failed.`);
    }
    signal?.throwIfAborted();
    durationMs += performance.now() - started;
    attempts.push(usage);
    return reason;
  }

  let stopReason = await consume(messages);
  if (parser && stopReason === "length" && alexFileError(parser, mode)) {
    continued = true;
    stopReason = await consume([
      ...messages,
      { role: "assistant", content: rawContent },
      {
        role: "user",
        content: "你的上一条输出因长度被截断，请严格从刚才中断的字符位置紧接着继续输出剩余代码，直到完成所有 </file> 和 </summary> 标签。严禁重复前面已输出的内容，也不要添加任何解释。",
      },
    ]);
  }

  const truncatedPlan = !parser && stopReason === "length" && Boolean(rawContent.trim());
  const alexReachedLimit = parser && stopReason === "length";
  if (stopReason !== "stop" && !truncatedPlan && !alexReachedLimit) {
    throw new PipelineError(`${title}: DeepSeek ended before completing the response${stopReason ? ` (${stopReason})` : ""}.`);
  }
  if (!rawContent.trim()) throw new PipelineError(`${title} returned an empty response.`);

  if (parser) {
    const fileError = alexFileError(parser, mode);
    if (fileError) throw new PipelineError(fileError);
  }

  const output = parser ? parser.finish() : null;
  const content = output
    ? output.summary || `Updated ${output.files.map(({ path }) => path).join(", ")}.`
    : rawContent.trim();
  const telemetry: AgentTelemetry = {
    model,
    durationMs: Math.round(durationMs),
    promptTokens: sumTokens(attempts, "prompt_tokens"),
    completionTokens: sumTokens(attempts, "completion_tokens"),
    totalTokens: sumTokens(attempts, "total_tokens"),
    ...(continued && { continued: true }),
  };
  return { content, output, telemetry, truncatedPlan };
}
