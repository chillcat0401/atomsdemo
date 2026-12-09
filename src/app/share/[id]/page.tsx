import Link from "next/link";
import { ArrowUpRight, Atom } from "lucide-react";
import { getProjectWithDetails } from "@/lib/db";
import { buildPreviewDocument } from "@/lib/preview-bundler";
import { projectIdSchema } from "@/lib/project-validation";

export const dynamic = "force-dynamic";

function ShareEmpty({ title }: { title: string }) {
  return (
    <main className="grid min-h-dvh place-items-center bg-workbench p-6">
      <div className="w-full max-w-sm rounded-2xl border border-workbench-border bg-surface px-6 py-8 text-center shadow-studio-rest">
        <Atom aria-hidden="true" className="mx-auto mb-3 size-7 text-clay" />
        <h1 className="font-editorial text-3xl text-ink">{title}</h1>
        <Link href="/" className="mt-5 inline-flex rounded-lg bg-ink px-3.5 py-2 text-sm font-medium text-workbench hover:bg-ink-hover">返回首页</Link>
      </div>
    </main>
  );
}

export default async function SharePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!projectIdSchema.safeParse(id).success) return <ShareEmpty title="找不到此项目" />;

  let details;
  try {
    details = await getProjectWithDetails(id);
  } catch {
    return <ShareEmpty title="暂时无法加载预览" />;
  }
  if (!details) return <ShareEmpty title="找不到此项目" />;

  const { project, snapshots, latestFiles } = details;
  const current = snapshots.find(({ id }) => id === project.current_snapshot_id) ?? snapshots[0];
  if (!current) return <ShareEmpty title="此项目尚无可运行版本" />;

  return (
    <main className="flex h-dvh min-h-0 flex-col bg-canvas">
      <header className="flex h-11 shrink-0 items-center justify-between gap-2 border-b border-workbench-border bg-workbench px-2.5 sm:px-4">
        <div className="flex min-w-0 items-center gap-2">
          <h1 className="truncate text-xs font-semibold text-ink sm:text-sm" title={project.title}>{project.title}</h1>
          <span className="shrink-0 rounded-full border border-workbench-border bg-surface px-2 py-0.5 font-mono text-[11px] text-clay-ink">v{current.version}</span>
        </div>
        <div className="flex shrink-0 items-center gap-2 sm:gap-3">
          <Link href="/" aria-label="Built with Atoms Studio" className="font-editorial text-base leading-none text-ink hover:text-clay-ink sm:text-lg">
            <span className="hidden sm:inline">Built with </span>Atoms Studio
          </Link>
          <Link href={`/project/${project.id}`} className="inline-flex items-center gap-1 rounded-md border border-workbench-border bg-surface px-2 py-1 text-[11px] font-medium text-ink hover:border-border-hover hover:bg-sand">
            在工作台打开 <ArrowUpRight aria-hidden="true" className="hidden size-3 sm:block" />
          </Link>
        </div>
      </header>
      <iframe
        title={`运行 ${project.title}`}
        srcDoc={buildPreviewDocument(latestFiles, { enableBridge: false })}
        sandbox="allow-scripts allow-forms allow-modals allow-popups"
        className="block min-h-0 w-full flex-1 border-0"
      />
    </main>
  );
}
