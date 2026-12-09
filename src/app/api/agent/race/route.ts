import { z } from "zod";
import { runRace } from "@/lib/agent/race";
import { appendMessage, claimProjectGeneration, getProject, updateProject } from "@/lib/db";
import { referenceThumbnails } from "@/lib/image-utils";
import { parseRequestBody, projectIdSchema, promptSchema, requestError } from "@/lib/project-validation";
import { referenceImagesSchema } from "@/lib/reference-validation";
import type { RaceStreamEvent } from "@/types/atoms";

export const runtime = "nodejs";
export const maxDuration = 60;

const runSchema = z.strictObject({
  projectId: projectIdSchema,
  prompt: promptSchema,
  referenceImages: referenceImagesSchema,
});

async function recordFailure(projectId: string, message: string) {
  const messageSaved = await appendMessage({
    project_id: projectId,
    role: "assistant",
    agent_name: null,
    kind: "error",
    content: message,
    metadata: { mode: "race" },
  }).then(() => true, () => false);
  const statusSaved = await updateProject(projectId, { status: "error" }).then(() => true, () => false);
  if (!messageSaved || !statusSaved) {
    console.error("[api/agent/race] Unable to persist generation failure.");
  }
}

export async function POST(request: Request) {
  const parsed = await parseRequestBody(request, runSchema);
  if (!parsed.success) return requestError(z.prettifyError(parsed.error), 400);

  const { projectId, prompt, referenceImages } = parsed.data;
  let claimed = false;
  try {
    if (!await getProject(projectId)) return requestError("Project not found.", 404);
    claimed = await claimProjectGeneration(projectId);
    if (!claimed) return requestError("The project is already generating.", 409);

    await appendMessage({
      project_id: projectId,
      role: "user",
      agent_name: null,
      kind: "text",
      content: prompt,
      metadata: {
        mode: "race",
        ...(referenceImages?.length && { referenceImages: referenceThumbnails(referenceImages) }),
      },
    });
  } catch {
    if (claimed) await recordFailure(projectId, "Unable to save the user instruction.");
    return requestError("Unable to start project generation.", 500);
  }

  const disconnect = new AbortController();
  // Leave time to persist a timeout before the hosting platform stops the request.
  const deadline = AbortSignal.timeout(55_000);
  const signal = AbortSignal.any([request.signal, disconnect.signal, deadline]);
  const encoder = new TextEncoder();
  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      const send = (event: RaceStreamEvent) => {
        if (disconnect.signal.aborted || request.signal.aborted) return;
        const chunk = encoder.encode(`data: ${JSON.stringify(event)}\n\n`);
        try {
          controller.enqueue(chunk);
        } catch {
          disconnect.abort();
        }
      };

      async function generate() {
        try {
          await runRace({ projectId, prompt, referenceImages, signal, emit: send });
          await updateProject(projectId, { status: "ready" });
          send({ type: "done", projectId });
        } catch {
          const message = "无法完成本次竞速，请重试。";
          await recordFailure(projectId, message);
          send({ type: "error", message });
        } finally {
          if (!disconnect.signal.aborted && !request.signal.aborted) controller.close();
        }
      }

      void generate();
    },
    cancel() {
      disconnect.abort();
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
    },
  });
}
