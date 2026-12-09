import "server-only";

import { getSupabaseAdmin } from "@/lib/supabase";
import type { MessageRecord, ProjectRecord, SnapshotRecord, ThemePresetId, VirtualFileMap } from "@/types/atoms";

export const STALE_GENERATION_MS = 75_000;

function staleGenerationCutoff() {
  return new Date(Date.now() - STALE_GENERATION_MS).toISOString();
}

async function recoverStaleProjects(projects: ProjectRecord[]): Promise<ProjectRecord[]> {
  const cutoff = staleGenerationCutoff();
  const staleIds = projects.filter((project) =>
    project.status === "generating" && Date.parse(project.updated_at) < Date.parse(cutoff)
  ).map(({ id }) => id);
  if (!staleIds.length) return projects;

  const db = getSupabaseAdmin();
  // Recheck the lease in the UPDATE so a concurrent claim or completion wins over a stale read.
  const { data: recovered, error } = await db.from("projects")
    .update({ status: "error" })
    .in("id", staleIds)
    .eq("status", "generating")
    .lt("updated_at", cutoff)
    .select("*");
  if (error) throw error;

  const latest = new Map(recovered.map((project) => [project.id, project]));
  const remaining = staleIds.filter((id) => !latest.has(id));
  if (remaining.length) {
    const { data, error } = await db.from("projects").select("*").in("id", remaining);
    if (error) throw error;
    for (const project of data) latest.set(project.id, project);
  }

  const stale = new Set(staleIds);
  return projects.flatMap((project) => {
    const current = latest.get(project.id);
    return current ? [current] : stale.has(project.id) ? [] : [project];
  });
}

export async function listProjects(limit = 50) {
  const { data, error } = await getSupabaseAdmin()
    .from("projects")
    .select("*")
    .order("is_demo", { ascending: false })
    .order("updated_at", { ascending: false })
    .order("id")
    .limit(limit);

  if (error) throw error;
  return recoverStaleProjects(data);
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
  const observed = await getProject(projectId);
  if (!observed) return null;
  const [project] = await recoverStaleProjects([observed]);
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
    .or(`status.neq.generating,and(status.eq.generating,updated_at.lt.${staleGenerationCutoff()})`)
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
