import { z } from "zod";
import { createAgentSseResponse } from "@/lib/agent/sse-response";
import { PipelineError, runMultiAgentPipeline } from "@/lib/agent/orchestrator";
import { appendMessage, claimProjectGeneration, getProject, updateProject } from "@/lib/db";
import { referenceThumbnails } from "@/lib/image-utils";
import { parseRequestBody, projectIdSchema, promptSchema, requestError } from "@/lib/project-validation";
import { referenceImagesSchema } from "@/lib/reference-validation";
import type { AgentStreamEvent } from "@/types/atoms";

export const runtime = "nodejs";
export const maxDuration = 60;

const runSchema = z.strictObject({
  projectId: projectIdSchema,
  prompt: promptSchema,
  mode: z.enum(["initial", "iterate", "fix"]).optional(),
  visualContext: z.strictObject({
    selector: z.string().trim().min(1),
    tagName: z.string().trim().min(1),
    text: z.string(),
    styles: z.record(z.string(), z.string()),
    outerHtmlSnippet: z.string(),
  }).optional(),
  errorMessage: z.string().trim().min(1).optional(),
  referenceImages: referenceImagesSchema,
}).refine((input) => input.mode !== "fix" || input.errorMessage !== undefined, {
  path: ["errorMessage"],
  message: "A runtime error message is required in fix mode.",
});

async function recordFailure(projectId: string, message: string) {
  const messageSaved = await appendMessage({
    project_id: projectId,
    role: "assistant",
    agent_name: null,
    kind: "error",
    content: message,
    metadata: {},
  }).then(() => true, () => false);
  const statusSaved = await updateProject(projectId, { status: "error" }).then(() => true, () => false);
  if (!messageSaved || !statusSaved) {
    console.error("[api/agent/run] Unable to persist generation failure.");
  }
}

export async function POST(request: Request) {
  const parsed = await parseRequestBody(request, runSchema);
  if (!parsed.success) return requestError(z.prettifyError(parsed.error), 400);

  const { projectId, prompt, mode, visualContext, errorMessage, referenceImages } = parsed.data;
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
        ...(mode && { mode }),
        ...(visualContext && { visualContext }),
        ...(errorMessage && { errorMessage }),
        ...(referenceImages?.length && { referenceImages: referenceThumbnails(referenceImages) }),
      },
    });
  } catch {
    if (claimed) await recordFailure(projectId, "Unable to save the user instruction.");
    return requestError("Unable to start project generation.", 500);
  }

  return createAgentSseResponse<AgentStreamEvent>(request.signal, async (send, signal, deadline) => {
    try {
      await runMultiAgentPipeline({
        projectId,
        prompt,
        mode,
        visualContext,
        errorMessage,
        referenceImages,
        signal,
        emit: (event) => {
          if (event.type !== "done") send(event);
        },
      });
      await updateProject(projectId, { status: "ready" });
      send({ type: "done", projectId });
    } catch (cause) {
      const message = deadline.aborted
        ? "Project generation timed out. Please try again."
        : signal.aborted
          ? "Project generation was canceled."
          : cause instanceof PipelineError
            ? cause.message
            : "Project generation failed. Please try again.";
      await recordFailure(projectId, message);
      send({ type: "error", message });
    }
  });
}
