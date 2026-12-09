import type { ProjectRecord } from "@/types/atoms";

const statuses = {
  idle: { label: "待构建", dot: "bg-[#82796D]", text: "text-secondary" },
  generating: { label: "生成中", dot: "bg-clay motion-safe:animate-pulse", text: "text-clay-ink" },
  ready: { label: "就绪", dot: "bg-[#5F825A]", text: "text-[#3E604A]" },
  error: { label: "出错", dot: "bg-danger", text: "text-danger" },
} satisfies Record<ProjectRecord["status"], { label: string; dot: string; text: string }>;

export function ProjectStatus({ status, compact }: { status: ProjectRecord["status"]; compact?: boolean }) {
  const { label, dot, text } = statuses[status];
  return (
    <span className={`inline-flex shrink-0 items-center gap-1.5 text-xs ${compact ? "" : "rounded-full border border-workbench-border bg-workbench px-2.5 py-1"} ${text}`}>
      <span aria-hidden="true" className={`size-1.5 rounded-full ${dot}`} />
      {label}
    </span>
  );
}
