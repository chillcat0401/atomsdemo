import "server-only";

import { getSupabaseAdmin } from "@/lib/supabase";
import type { MessageRecord, ProjectRecord, SnapshotRecord, ThemePresetId, VirtualFileMap } from "@/types/atoms";

export async function listProjects(limit = 50) {
  const { data, error } = await getSupabaseAdmin()
    .from("projects")
    .select("*")
    .order("is_demo", { ascending: false })
    .order("updated_at", { ascending: false })
    .order("id")
    .limit(limit);

  if (error) throw error;
  return data;
}

export async function getProject(projectId: string) {
  const { data, error } = await getSupabaseAdmin().from("projects")
    .select("*")
    .eq("id", projectId)
    .maybeSingle();

  if (error) throw error;
  return data;
}

async function listProjectSnapshots(db: ReturnType<typeof getSupabaseAdmin>, projectId: string) {
  const snapshots: SnapshotRecord[] = [];
  const pageSize = 200;
  let beforeVersion: number | undefined;

  for (;;) {
    let query = db.from("snapshots").select("*").eq("project_id", projectId)
      .order("version", { ascending: false }).limit(pageSize);
    if (beforeVersion !== undefined) query = query.lt("version", beforeVersion);

    const { data, error } = await query;
    if (error) throw error;
    snapshots.push(...data);
    if (data.length < pageSize) return snapshots;
    beforeVersion = data[data.length - 1].version;
  }
}

export async function getProjectWithDetails(projectId: string) {
  const project = await getProject(projectId);
  if (!project) return null;

  const db = getSupabaseAdmin();
  const [messages, snapshots] = await Promise.all([
    db.from("messages").select("*").eq("project_id", projectId).order("created_at").order("id"),
    listProjectSnapshots(db, projectId),
  ]);

  if (messages.error) throw messages.error;
  const projectMessages = project.is_demo
    ? await (await import("@/lib/demo-seeds")).backfillDemoTelemetry(db, projectId, messages.data)
    : messages.data;
  const currentSnapshot = snapshots.find(({ id }) => id === project.current_snapshot_id);
  return {
    project,
    messages: projectMessages,
    snapshots,
    latestFiles: currentSnapshot?.files ?? snapshots[0]?.files ?? {},
  };
}

export async function createProject(input: {
  title: string;
  prompt: string;
  theme: ThemePresetId;
  isDemo?: boolean;
}) {
  const { data, error } = await getSupabaseAdmin().from("projects")
    .insert({ title: input.title, prompt: input.prompt, theme: input.theme, is_demo: input.isDemo ?? false })
    .select()
    .single();

  if (error) throw error;
  return data;
}

export async function updateProject(
  projectId: string,
  patch: Partial<Pick<ProjectRecord, "title" | "theme" | "status" | "current_snapshot_id">>,
) {
  const { data, error } = await getSupabaseAdmin().from("projects")
    .update(patch)
    .eq("id", projectId)
    .select()
    .single();

  if (error) throw error;
  return data;
}

export async function updateIdleProject(
  projectId: string,
  patch: Partial<Pick<ProjectRecord, "title" | "theme" | "current_snapshot_id">>,
) {
  const { data, error } = await getSupabaseAdmin().from("projects")
    .update(patch)
    .eq("id", projectId)
    .neq("status", "generating")
    .select()
    .maybeSingle();

  if (error) throw error;
  return data;
}

export async function deleteProject(projectId: string) {
  const { data, error } = await getSupabaseAdmin().from("projects")
    .delete()
    .eq("id", projectId)
    .eq("is_demo", false)
    .neq("status", "generating")
    .select("id")
    .maybeSingle();

  if (error) throw error;
  return data !== null;
}

export async function appendMessage(input: Omit<MessageRecord, "id" | "created_at">) {
  const { data, error } = await getSupabaseAdmin().from("messages")
    .insert(input)
    .select()
    .single();

  if (error) throw error;
  return data;
}

export async function claimProjectGeneration(projectId: string) {
  const { data, error } = await getSupabaseAdmin().from("projects")
    .update({ status: "generating" })
    .eq("id", projectId)
    .neq("status", "generating")
    .select("id")
    .maybeSingle();

  if (error) throw error;
  return data !== null;
}

export async function projectHasSnapshot(projectId: string, snapshotId: string) {
  const { data, error } = await getSupabaseAdmin().from("snapshots")
    .select("id")
    .eq("project_id", projectId)
    .eq("id", snapshotId)
    .maybeSingle();

  if (error) throw error;
  return data !== null;
}

export async function createSnapshot(input: {
  project_id: string;
  summary: string;
  files: VirtualFileMap;
}) {
  const { data, error } = await getSupabaseAdmin().rpc("create_project_snapshot", {
    p_project_id: input.project_id,
    p_summary: input.summary,
    p_files: input.files,
  }).single();

  if (error) throw error;
  return data;
}
