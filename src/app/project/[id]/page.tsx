import Link from "next/link";
import { notFound } from "next/navigation";
import { ProjectWorkspace } from "@/components/workspace/ProjectWorkspace";
import { getProjectWithDetails } from "@/lib/db";
import { projectIdSchema } from "@/lib/project-validation";

export const dynamic = "force-dynamic";

export default async function ProjectPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ autostart?: string | string[]; race?: string | string[] }>;
}) {
  const [{ id }, query] = await Promise.all([params, searchParams]);
  if (!projectIdSchema.safeParse(id).success) notFound();

  let details;
  try {
    details = await getProjectWithDetails(id);
  } catch {
    return (
      <main lang="zh-CN" className="mx-auto max-w-lg space-y-4 px-6 py-16">
        <h1 className="font-editorial text-3xl">暂时无法读取项目</h1>
        <p className="text-sm text-secondary">请刷新页面后重试。</p>
        <Link href="/" className="inline-block text-sm text-clay-ink hover:text-ink">返回首页</Link>
      </main>
    );
  }
  if (!details) notFound();

  return <ProjectWorkspace key={id} initialDetails={details} autostart={query.autostart === "1"} raceAutostart={query.race === "1"} />;
}
