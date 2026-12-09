"use client";

import { useStudioEntrance } from "@/components/ui/studio-motion";
import { SegmentedGroup } from "@/components/ui/SegmentedGroup";

import { useMemo, useState } from "react";
import { FileCode, Swords, X } from "lucide-react";
import { buildPreviewDocument } from "@/lib/preview-bundler";
import type { RaceCandidateDefinition, RaceCandidateId, RaceCandidateTelemetry, VirtualFileMap } from "@/types/atoms";

export type RaceCandidate = RaceCandidateDefinition & {
  files: VirtualFileMap;
  writtenPaths: string[];
  result?: { summary: string; telemetry: RaceCandidateTelemetry };
  error?: string;
};

function CandidateCard({ candidate, hidden, canAdopt, saving, onAdopt }: {
  candidate: RaceCandidate;
  hidden: boolean;
  canAdopt: boolean;
  saving: boolean;
  onAdopt: () => void;
}) {
  const entry = useStudioEntrance<HTMLElement>();
  const { label, model, styleDirection, files, result, error, writtenPaths } = candidate;
  const srcDoc = useMemo(() => files["index.html"] && buildPreviewDocument(files, { enableBridge: false }), [files]);
  return (
    <article ref={entry} aria-label={label} className={`${hidden ? "hidden" : "flex"} min-h-0 min-w-0 flex-col overflow-hidden rounded-xl border border-workbench-border bg-surface shadow-sm`}>
      <header className="space-y-2 border-b border-workbench-border px-2.5 py-3 sm:px-4">
        <div className="flex flex-wrap items-center justify-between gap-1.5">
          <h3 className="font-editorial text-lg text-ink">{label}</h3>
          <span className="max-w-full break-all rounded-full bg-sand px-2 py-0.5 font-mono text-[10px] text-secondary">{model}</span>
        </div>
        <p className="text-xs font-medium text-secondary">{styleDirection}</p>
        <p className="flex items-center gap-1.5 text-xs text-secondary" role="status">
          {error ? <span className="text-danger">生成失败</span> : result ? (
            <span className="font-mono">
              {(result.telemetry.durationMs / 1000).toFixed(1)}s
              {result.telemetry.totalTokens !== undefined && ` · ${result.telemetry.totalTokens.toLocaleString("en-US")} tok`}
              {result.telemetry.continued && " · 自动续写"}
            </span>
          ) : <><span className="size-1.5 shrink-0 rounded-full bg-clay motion-safe:animate-pulse" />生成中 · {writtenPaths.length} 个文件</>}
        </p>
      </header>
      <div className="relative min-h-32 flex-1 bg-sand studio-dot-grid">
        {srcDoc && !error ? (
          <iframe title={`${label}预览`} srcDoc={srcDoc} sandbox="allow-scripts allow-forms allow-modals allow-popups" className="absolute inset-0 size-full border-0 bg-white" />
        ) : (
          <div className="absolute inset-0 grid place-items-center overflow-auto p-3 text-center text-xs leading-relaxed text-secondary">
            {error ? <p className="break-words text-danger">{error}</p> : (
              <div className="space-y-2">
                <FileCode aria-hidden="true" className="mx-auto size-5 text-clay-ink" />
                <p>正在组装预览</p>
                {writtenPaths.length > 0 && <p className="break-all font-mono">{writtenPaths.join(" · ")}</p>}
              </div>
            )}
          </div>
        )}
      </div>
      <footer className="flex flex-wrap items-center justify-between gap-2 border-t border-workbench-border px-2.5 py-2.5 sm:px-4">
        <p className="line-clamp-2 min-w-0 flex-1 basis-24 text-xs leading-relaxed text-secondary" title={result?.summary}>
          {result?.summary ?? (error ? "此方案不可采用" : "完成后可采用此方案")}
        </p>
        <button type="button" onClick={onAdopt} disabled={!result || !canAdopt} className="studio-press rounded-lg bg-ink px-2.5 py-2 text-xs font-semibold text-workbench hover:bg-ink-hover disabled:opacity-45">
          {saving ? "正在保存…" : `采用${label}`}
        </button>
      </footer>
    </article>
  );
}

export function RaceArena({ candidates, canAdopt, adopting, error, onAdopt, onDiscard }: {
  candidates: RaceCandidate[];
  canAdopt: boolean;
  adopting: RaceCandidateId | null;
  error?: string;
  onAdopt: (candidate: RaceCandidate) => void;
  onDiscard: () => void;
}) {
  const [view, setView] = useState<"both" | RaceCandidateId>("both");
  const views = [["both", "并排对比"], ["A", "仅看 A"], ["B", "仅看 B"]] as const;
  return (
    <section aria-label="Race Mode" className="flex size-full min-h-0 flex-col overflow-hidden rounded-2xl border border-workbench-border bg-sand">
      <header className="flex shrink-0 flex-wrap items-center gap-x-3 gap-y-2 border-b border-workbench-border bg-surface px-3 py-2.5">
        <h2 className="mr-auto flex items-center gap-2 font-editorial text-base text-ink">
          <Swords aria-hidden="true" className="size-4 text-clay-ink" /> Race Mode · 双方案并行对比
        </h2>
        <SegmentedGroup label="竞速视图">
          {views.map(([value, label]) => (
            <button type="button" key={value} aria-pressed={view === value} onClick={() => setView(value)} className="studio-press rounded-md px-2 py-1 text-xs text-secondary">{label}</button>
          ))}
        </SegmentedGroup>
        <button type="button" disabled={Boolean(adopting)} onClick={onDiscard} className="inline-flex items-center gap-1 rounded-md px-1.5 py-1 text-xs text-secondary hover:bg-sand disabled:opacity-45">
          <X aria-hidden="true" className="size-3.5" /> 放弃本次竞速
        </button>
      </header>
      {error && <p role="alert" className="border-b border-danger-border bg-danger-wash px-3 py-2 text-xs text-danger">{error}</p>}
      {candidates.length ? (
        <div className={`grid min-h-0 flex-1 gap-2 overflow-auto p-2 sm:gap-3 sm:p-3 studio-dot-grid ${view === "both" ? "grid-cols-2" : "grid-cols-1"}`}>
          {candidates.map((candidate) => <CandidateCard key={candidate.id} candidate={candidate} hidden={view !== "both" && view !== candidate.id} canAdopt={canAdopt} saving={adopting === candidate.id} onAdopt={() => onAdopt(candidate)} />)}
        </div>
      ) : !error && <p role="status" className="grid flex-1 place-items-center text-sm text-secondary">正在启动双方案…</p>}
    </section>
  );
}
