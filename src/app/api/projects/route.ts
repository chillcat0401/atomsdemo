import type { SnapshotRecord } from "@/types/atoms";
import { z } from "zod";
import { createProject, listProjects } from "@/lib/db";
import { getSupabaseAdmin } from "@/lib/supabase";
import { ensureDemoProjects } from "@/lib/demo-seeds";
import { parseRequestBody, promptSchema, requestError, themeSchema, titleSchema } from "@/lib/project-validation";

const createSchema = z.strictObject({
  prompt: promptSchema,
  theme: themeSchema.default("minimal-modern"),
  title: titleSchema.optional(),
});

export async function GET(request: Request) {
  try {
    await ensureDemoProjects();
    const projects = await listProjects();
    const includePreviews = new URL(request.url).searchParams.get("previews") === "1";
    const ids = includePreviews ? projects.slice(0, 12).flatMap((project) =>
      project.current_snapshot_id ? [project.current_snapshot_id] : []) : [];
    const previews = new Map<string, Pick<SnapshotRecord, "id" | "project_id" | "files">>();
    if (ids.length) {
      const { data } = await getSupabaseAdmin().from("snapshots").select("id, project_id, files").in("id", ids);
      for (const snapshot of data ?? []) previews.set(snapshot.id, snapshot);
    }
    return Response.json({ projects: includePreviews ? projects.map((project, index) => {
      const snapshot = index < 12 && project.current_snapshot_id ? previews.get(project.current_snapshot_id) : undefined;
      return snapshot?.project_id === project.id ? { ...project, previewFiles: snapshot.files } : project;
    }) : projects }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return requestError("Unable to list projects.", 500);
  }
}

export async function POST(request: Request) {
  const parsed = await parseRequestBody(request, createSchema);
  if (!parsed.success) return requestError(z.prettifyError(parsed.error), 400);

  const { prompt, theme, title } = parsed.data;
  const fallbackTitle = Array.from(prompt.replace(/\s+/g, " ")).slice(0, 32).join("").trimEnd();

  try {
    const project = await createProject({ prompt, theme, title: title ?? fallbackTitle });
    return Response.json({ project }, { status: 201 });
  } catch {
    return requestError("Unable to create the project.", 500);
  }
}
