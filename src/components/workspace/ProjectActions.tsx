"use client";

import { useEffect, useRef, useState } from "react";
import { ArrowUpRight, ChevronDown, Copy, Download, GitCommitHorizontal, History, Share2 } from "lucide-react";
import type { SnapshotRecord } from "@/types/atoms";

const panel = "studio-popover absolute top-full right-0 z-30 mt-2 w-[min(23rem,calc(100vw-1.5rem))] rounded-2xl border border-workbench-border bg-surface p-3 shadow-studio-float";
const action = "studio-press inline-flex min-h-8 items-center gap-1.5 rounded-lg border border-workbench-border bg-surface px-2.5 py-1.5 text-xs font-medium text-ink hover:border-border-hover hover:bg-sand disabled:cursor-not-allowed disabled:opacity-45";
const date = new Intl.DateTimeFormat("zh-CN", { dateStyle: "medium", timeStyle: "short" });

export function ProjectActions({
  projectId, title, snapshots, current, locked, dirty, onSwitch,
}: {
  projectId: string;
  title: string;
  snapshots: SnapshotRecord[];
  current: SnapshotRecord | undefined;
  locked: boolean;
  dirty: boolean;
  onSwitch: (snapshot: SnapshotRecord, saveDraft: boolean) => Promise<void>;
}) {
  const popup = useRef<HTMLElement>(null);
  const historyButton = useRef<HTMLButtonElement>(null);
  const shareButton = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState<"history" | "share" | null>(null);
  const [selected, setSelected] = useState<SnapshotRecord | null>(null);
  const [switching, setSwitching] = useState(false);
  const [switchError, setSwitchError] = useState("");
  const [shareUrl, setShareUrl] = useState("");
  const [copyStatus, setCopyStatus] = useState("");
  const [exporting, setExporting] = useState(false);
  const [exportError, setExportError] = useState("");

  useEffect(() => {
    if (!open) return;
    const closeOutside = (event: PointerEvent) => {
      const trigger = open === "history" ? historyButton.current : shareButton.current;
      if (event.target instanceof Node && !popup.current?.contains(event.target) && !trigger?.contains(event.target)) {
        setOpen(null);
      }
    };
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      setOpen(null);
      (open === "history" ? historyButton : shareButton).current?.focus();
    };
    document.addEventListener("pointerdown", closeOutside);
    document.addEventListener("keydown", closeOnEscape);
    return () => {
      document.removeEventListener("pointerdown", closeOutside);
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, [open]);

  async function switchTo(snapshot: SnapshotRecord, saveDraft: boolean) {
    if (locked || switching || snapshot.id === current?.id) return;
    setSwitching(true);
    setSwitchError("");
    try {
      await onSwitch(snapshot, saveDraft);
      setSelected(null);
    } catch (cause) {
      setSwitchError(cause instanceof Error ? cause.message : "无法切换版本，请重试。");
    } finally {
      setSwitching(false);
    }
  }

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopyStatus("已复制");
    } catch {
      setCopyStatus("无法自动复制，请选中链接手动复制。");
    }
  }

  async function downloadZip() {
    if (!current || exporting) return;
    setExporting(true);
    setExportError("");
    try {
      const { exportProjectZip } = await import("@/lib/export-zip");
      await exportProjectZip(title, current.version, current.files);
    } catch (cause) {
      setExportError(cause instanceof Error ? cause.message : "无法导出 ZIP，请重试。");
    } finally {
      setExporting(false);
    }
  }

  const sharePath = `/share/${projectId}`;

  return (
    <div className="relative flex flex-wrap items-center gap-1.5 sm:gap-2">
      <button
        ref={historyButton}
        type="button"
        aria-label={current ? `当前版本 v${current.version}` : "尚无版本"}
        title="版本历史"
        aria-expanded={open === "history"}
        aria-haspopup="dialog"
        disabled={!current}
        onClick={() => {
          setOpen((value) => value === "history" ? null : "history");
          setSelected(null);
          setSwitchError("");
        }}
        className={`${action} rounded-full bg-sand font-mono`}
      >
        <GitCommitHorizontal aria-hidden="true" className="size-4 text-clay-ink" />
        {current ? `v${current.version}` : "未生成"}
        {current && <ChevronDown aria-hidden="true" className="size-3" />}
      </button>
      <button
        ref={shareButton}
        type="button"
        aria-label="分享"
        aria-expanded={open === "share"}
        aria-haspopup="dialog"
        disabled={!current}
        onClick={() => {
          setShareUrl(new URL(sharePath, window.location.origin).href);
          setCopyStatus("");
          setOpen((value) => value === "share" ? null : "share");
        }}
        className={action}
      >
        <Share2 aria-hidden="true" className="size-3.5" /> <span className="hidden xl:inline">分享</span>
      </button>
      <button type="button" disabled={!current || exporting} onClick={() => void downloadZip()} aria-label="导出 ZIP" title="导出 ZIP" className={action}>
        <Download aria-hidden="true" className="size-3.5" /> <span className="hidden xl:inline">{exporting ? "正在导出…" : "导出 ZIP"}</span>
      </button>
      {exportError && <p role="alert" className="absolute top-full right-0 z-20 mt-2 rounded-lg border border-danger-border bg-danger-wash p-2.5 text-xs text-danger">{exportError}</p>}

      <section ref={open === "history" ? popup : undefined} data-open={open === "history"} inert={open !== "history"} role="dialog" aria-label="版本历史" className={panel}>
          <div className="mb-2 flex items-center gap-2 px-1">
            <History aria-hidden="true" className="size-4 text-clay" />
            <h2 className="font-editorial text-xl text-ink">版本历史</h2>
          </div>
          <ul className="max-h-[min(46vh,20rem)] space-y-1 overflow-y-auto overscroll-contain px-0.5">
            {[...snapshots].sort((a, b) => b.version - a.version).map((snapshot) => {
              const active = snapshot.id === current?.id;
              return (
                <li key={snapshot.id}>
                  <button
                    type="button"
                    aria-current={active ? "true" : undefined}
                    disabled={active || locked || switching}
                    onClick={() => {
                      if (dirty) {
                        setSelected(snapshot);
                        setSwitchError("");
                      } else void switchTo(snapshot, false);
                    }}
                    className={`flex w-full items-start gap-2.5 rounded-lg border p-2.5 text-left ${active ? "border-clay/25 bg-clay-wash" : "border-transparent hover:border-workbench-border hover:bg-workbench disabled:opacity-60"}`}
                  >
                    <span className="shrink-0 rounded bg-sand px-1.5 py-0.5 font-mono text-xs text-ink">v{snapshot.version}</span>
                    <span className="min-w-0 flex-1">
                      <span className="line-clamp-2 block text-xs font-semibold leading-relaxed text-ink">{snapshot.summary || "未填写摘要"}</span>
                      <time dateTime={snapshot.created_at} className="mt-0.5 block text-[11px] text-secondary">{date.format(new Date(snapshot.created_at))}</time>
                    </span>
                    {active && <span className="shrink-0 rounded-full border border-clay/25 px-1.5 py-0.5 text-[10px] font-semibold text-clay-ink">当前</span>}
                  </button>
                </li>
              );
            })}
          </ul>
          {selected && (
            <div className="mt-2 rounded-lg border border-clay/30 bg-workbench p-2.5">
              <p className="text-xs leading-relaxed text-secondary">代码草稿尚未保存。切换到 v{selected.version} 前，请保存或放弃草稿。</p>
              <div className="mt-2 flex flex-wrap gap-1.5">
                <button type="button" disabled={locked || switching} onClick={() => void switchTo(selected, true)} className="rounded-lg bg-ink px-2.5 py-1.5 text-xs font-medium text-workbench hover:bg-ink-hover disabled:opacity-50">保存并切换</button>
                <button type="button" disabled={locked || switching} onClick={() => void switchTo(selected, false)} className={action}>放弃并切换</button>
                <button type="button" disabled={switching} onClick={() => setSelected(null)} className={action}>取消</button>
              </div>
            </div>
          )}
          {switchError && <p role="alert" className="mt-2 rounded-lg bg-danger-wash p-2 text-xs text-danger">{switchError}</p>}
        </section>

        <section ref={open === "share" ? popup : undefined} data-open={open === "share"} inert={open !== "share"} role="dialog" aria-label="分享项目" className={panel}>
          <h2 className="font-editorial text-xl text-ink">分享项目</h2>
          <p className="mt-1 text-xs leading-relaxed text-secondary">获得链接的人可以运行项目当前激活的版本。</p>
          <input aria-label="公开分享链接" value={shareUrl} readOnly onFocus={(event) => event.currentTarget.select()} className="mt-3 w-full rounded-lg border border-workbench-border bg-workbench px-2.5 py-2 font-mono text-xs text-ink" />
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <button type="button" onClick={() => void copyLink()} className="inline-flex min-h-8 items-center gap-1.5 rounded-lg bg-ink px-2.5 py-1.5 text-xs font-medium text-workbench hover:bg-ink-hover">
              <Copy aria-hidden="true" className="size-3.5" /> {copyStatus === "已复制" ? "已复制" : "复制链接"}
            </button>
            <a href={sharePath} target="_blank" rel="noopener noreferrer" className={action}>
              新窗口打开 <ArrowUpRight aria-hidden="true" className="size-3.5" />
            </a>
          </div>
          <p role="status" className={copyStatus === "已复制" ? "sr-only" : "mt-2 text-xs text-secondary"}>{copyStatus}</p>
        </section>
    </div>
  );
}
