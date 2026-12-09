import type { AgentStreamEvent, RaceStreamEvent, ReferenceImage, VisualElementContext } from "@/types/atoms";

export type AgentRunPayload = {
  projectId: string;
  prompt: string;
  mode?: "initial" | "iterate" | "fix";
  visualContext?: VisualElementContext;
  errorMessage?: string;
  referenceImages?: ReferenceImage[];
};

export async function getResponseError(response: Response): Promise<string> {
  const body: { error?: unknown } | null = await response.json().catch(() => null);
  return typeof body?.error === "string" ? body.error : `请求失败（HTTP ${response.status}）`;
}

function dispatchFrame<Event extends AgentStreamEvent | RaceStreamEvent>(frame: string, onEvent: (event: Event) => void) {
  // Only data fields form an event. SSE comments (including heartbeats) carry no payload.
  const data = frame.split(/\r?\n/)
    .filter((line) => line.startsWith("data:"))
    .map((line) => line.slice(5).replace(/^ /, ""))
    .join("\n");
  if (!data) return;

  let event: Event;
  try {
    event = JSON.parse(data);
  } catch {
    throw new Error("无法解析生成事件，请重新加载项目。");
  }
  if (!event || typeof event.type !== "string") {
    throw new Error("收到无效的生成事件，请重新加载项目。");
  }
  onEvent(event);
}

export class SseConnectionError extends Error {
  constructor(cause: unknown) {
    super("网络连接中断。", { cause });
  }
}

async function streamRun<Event extends AgentStreamEvent | RaceStreamEvent>(
  url: string,
  payload: AgentRunPayload,
  { onEvent }: { onEvent: (event: Event) => void },
  signal?: AbortSignal,
): Promise<void> {
  const response = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "text/event-stream" },
    body: JSON.stringify(payload),
    signal,
  }).catch((cause) => {
    signal?.throwIfAborted();
    throw new SseConnectionError(cause);
  });
  if (!response.ok) throw new Error(await getResponseError(response));
  if (!response.body) throw new Error("生成服务未返回事件流。");

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  try {
    for (;;) {
      const { value, done } = await reader.read().catch((cause) => {
        signal?.throwIfAborted();
        throw new SseConnectionError(cause);
      });
      buffer += decoder.decode(value, { stream: !done });
      let separator: RegExpExecArray | null;
      while ((separator = /\r?\n\r?\n/.exec(buffer))) {
        const frame = buffer.slice(0, separator.index);
        buffer = buffer.slice(separator.index + separator[0].length);
        dispatchFrame(frame, onEvent);
      }
      if (done) break;
    }
    if (buffer.trim()) dispatchFrame(buffer, onEvent);
  } finally {
    // Also stop the request if parsing or the event callback throws.
    await reader.cancel().catch(() => undefined);
    reader.releaseLock();
  }
}


export type RaceRunPayload = Pick<AgentRunPayload, "projectId" | "prompt" | "referenceImages">;

export function streamAgentRun(payload: AgentRunPayload, handlers: { onEvent: (event: AgentStreamEvent) => void }, signal?: AbortSignal) {
  return streamRun("/api/agent/run", payload, handlers, signal);
}

export function streamRaceRun(payload: RaceRunPayload, handlers: { onEvent: (event: RaceStreamEvent) => void }, signal?: AbortSignal) {
  return streamRun("/api/agent/race", payload, handlers, signal);
}
