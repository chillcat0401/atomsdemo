import { z } from "zod";
import { createSnapshot, deleteProject, getProject, getProjectWithDetails, projectHasSnapshot, updateIdleProject } from "@/lib/db";
import { filesSchema, parseRequestBody, projectIdSchema, requestError, themeSchema, titleSchema } from "@/lib/project-validation";

type ProjectRouteContext = { params: Promise<{ id: string }> };

const metadataSchema = z.strictObject({
  title: titleSchema.optional(),
  theme: themeSchema.optional(),
  current_snapshot_id: z.uuid().optional(),
}).refine((patch) => Object.keys(patch).length > 0, { message: "Provide at least one field to update." });

const snapshotSchema = z.strictObject({
  files: filesSchema,
  summary: z.string().trim(),
});

export async function GET(_request: Request, { params }: ProjectRouteContext) {
  const { id } = await params;
  if (!projectIdSchema.safeParse(id).success) return requestError("Invalid project ID.", 400);

  try {
    const details = await getProjectWithDetails(id);
    return details
      ? Response.json(details, { headers: { "Cache-Control": "no-store" } })
      : requestError("Project not found.", 404);
  } catch {
    return requestError("Unable to load the project.", 500);
  }
}

export async function PATCH(request: Request, { params }: ProjectRouteContext) {
  const { id } = await params;
  if (!projectIdSchema.safeParse(id).success) return requestError("Invalid project ID.", 400);

  const parsed = await parseRequestBody(request, z.union([snapshotSchema, metadataSchema]));
  if (!parsed.success) return requestError(z.prettifyError(parsed.error), 400);

  try {
    const current = await getProject(id);
    if (!current) return requestError("Project not found.", 404);
    if (current.status === "generating") return requestError("The project is generating.", 409);

    const patch = parsed.data;
    if ("files" in patch) {
      const snapshot = await createSnapshot({ project_id: id, ...patch });
      const project = await getProject(id);
      return Response.json({ project, snapshot });
    }

    if (patch.current_snapshot_id && !await projectHasSnapshot(id, patch.current_snapshot_id)) {
      return requestError("Snapshot not found in this project.", 404);
    }

    const project = await updateIdleProject(id, patch);
    if (!project) {
      return await getProject(id)
        ? requestError("The project is generating.", 409)
        : requestError("Project not found.", 404);
    }
    return Response.json({ project });
  } catch {
    return requestError("Unable to update the project.", 500);
  }
}

export async function DELETE(_request: Request, { params }: ProjectRouteContext) {
  const { id } = await params;
  if (!projectIdSchema.safeParse(id).success) return requestError("Invalid project ID.", 400);

  try {
    if (await deleteProject(id)) return Response.json({ deleted: true });
    const project = await getProject(id);
    if (!project) return requestError("Project not found.", 404);
    if (project.status === "generating") return requestError("The project is generating.", 409);
    if (project.is_demo) return requestError("Featured demos cannot be deleted.", 403);
    return requestError("The project changed. Please try again.", 409);
  } catch {
    return requestError("Unable to delete the project.", 500);
  }
}
