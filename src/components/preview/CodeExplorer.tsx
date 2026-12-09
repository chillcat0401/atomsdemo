"use client";

import { SegmentedGroup } from "@/components/ui/SegmentedGroup";

import { useEffect, useId, useMemo, useRef, useState, type ChangeEvent } from "react";
import { Braces, CodeXml, Copy, FileText, FolderOpen, Paintbrush, Terminal } from "lucide-react";
import { computeLineDiff, type LineDiff } from "@/lib/line-diff";
import type { VirtualFile, VirtualFileMap } from "@/types/atoms";

const pinnedFiles = ["index.html", "styles.css", "app.js"];
const languageIcons = {
  html: CodeXml,
  css: Paintbrush,
  javascript: Terminal,
  json: Braces,
  markdown: FileText,
};

type CodeExplorerProps = {
  files: VirtualFileMap;
  previousFiles?: VirtualFileMap;
  diffBaseLabel?: string;
  onChangeFile?: (path: string, content: string) => void;
  readOnly?: boolean;
};

type CodeView = "source" | "diff";

const DIFF_PAGE_SIZE = 300;
const diffColors = {
  equal: "text-code-text",
  add: "bg-diff-add text-diff-add-text",
  remove: "bg-diff-remove text-diff-remove-text",
};

function DiffCode({ diff, changed }: { diff?: LineDiff; changed: boolean }) {
  const [page, setPage] = useState<number>();
  const viewportRef = useRef<HTMLDivElement>(null);
  const firstChange = useMemo(() => diff?.lines.findIndex((line) => line.type !== "equal") ?? -1, [diff]);

  useEffect(() => {
    const viewport = viewportRef.current;
    if (!viewport || page !== undefined || firstChange === -1) return;
    const row = viewport.querySelector('[data-diff-type="add"], [data-diff-type="remove"]');
    if (!row) return;
    viewport.scrollTop = Math.max(0, viewport.scrollTop
      + row.getBoundingClientRect().top - viewport.getBoundingClientRect().top - 96);
  }, [diff, firstChange, page]);

  if (!diff || (!diff.additions && !diff.deletions)) {
    return (
      <div className="grid min-h-0 flex-1 place-items-center bg-code px-4 text-center text-sm text-code-muted">
        {changed ? "文件存在状态已变更，内容为空。" : "相对基准版本无变更"}
      </div>
    );
  }

  const lastPage = Math.floor((diff.lines.length - 1) / DIFF_PAGE_SIZE);
  const currentPage = Math.min(page ?? Math.floor(Math.max(firstChange, 0) / DIFF_PAGE_SIZE), lastPage);
  const first = currentPage * DIFF_PAGE_SIZE;

  return (
    <div className="flex min-h-0 flex-1 flex-col bg-code font-mono text-xs leading-6">
      <div ref={viewportRef} role="region" aria-label="代码 Diff" tabIndex={0} className="min-h-0 flex-1 overflow-auto overscroll-contain focus-visible:outline-1 focus-visible:outline-inset focus-visible:outline-clay">
        <table className="w-max min-w-full border-separate border-spacing-0 text-left">
          <thead className="sticky top-0 z-1 bg-code-rail text-code-muted">
            <tr>
              <th scope="col" className="w-12 px-2 text-right font-normal">旧</th>
              <th scope="col" className="w-12 px-2 text-right font-normal">新</th>
              <th scope="col" className="px-2 font-normal">代码</th>
            </tr>
          </thead>
          <tbody>
            {diff.lines.slice(first, first + DIFF_PAGE_SIZE).map((line, index) => (
              <tr key={first + index} data-diff-type={line.type} className={diffColors[line.type]}>
                <td className="border-r border-white/10 px-2 text-right tabular-nums opacity-75">{line.oldLine}</td>
                <td className="border-r border-white/10 px-2 text-right tabular-nums opacity-75">{line.newLine}</td>
                <td className="whitespace-pre px-2">
                  <span aria-hidden="true" className="inline-block w-4">{line.type === "add" ? "+" : line.type === "remove" ? "-" : ""}</span>
                  <code>{line.text}</code>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {lastPage > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-1 border-t border-white/10 bg-code-rail px-2.5 py-1.5 text-code-muted">
          <span aria-live="polite">第 {currentPage + 1} / {lastPage + 1} 页</span>
          <div className="flex items-center gap-1.5">
            <button type="button" disabled={currentPage === 0} onClick={() => setPage(currentPage - 1)} className="rounded px-2 hover:bg-white/10 disabled:opacity-40">上一页</button>
            <button type="button" disabled={currentPage === lastPage} onClick={() => setPage(currentPage + 1)} className="rounded px-2 hover:bg-white/10 disabled:opacity-40">下一页</button>
          </div>
        </div>
      )}
    </div>
  );
}

function FileEditor({
  file,
  onChangeFile,
  readOnly,
  removed,
  view,
  onViewChange,
  diffAvailable,
  diffBaseLabel,
  diff,
  changed,
}: {
  file: VirtualFile;
  onChangeFile?: CodeExplorerProps["onChangeFile"];
  readOnly: boolean;
  removed: boolean;
  view: CodeView;
  onViewChange: (view: CodeView) => void;
  diffAvailable: boolean;
  diffBaseLabel?: string;
  diff?: LineDiff;
  changed: boolean;
}) {
  const [draft, setDraft] = useState<string | null>(null);
  const [copyStatus, setCopyStatus] = useState("");
  const pending = useRef<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const lineNumbers = useRef<HTMLDivElement>(null);
  const content = draft ?? file.content;

  useEffect(() => () => clearTimeout(timer.current), []);

  function commit() {
    clearTimeout(timer.current);
    if (pending.current === null) return;

    const value = pending.current;
    pending.current = null;
    onChangeFile?.(file.path, value);
    setDraft(null);
  }

  function edit(event: ChangeEvent<HTMLTextAreaElement>) {
    const value = event.target.value;
    setDraft(value);
    pending.current = value;
    setCopyStatus("");
    clearTimeout(timer.current);
    timer.current = setTimeout(commit, 300);
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(content);
      setCopyStatus("Copied");
    } catch {
      setCopyStatus("Copy failed");
    }
  }

  return (
    <section className="flex min-h-0 min-w-0 flex-1 flex-col">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-workbench-border px-3 py-2 text-xs">
        <div className="min-w-0">
          <p className="truncate font-mono text-secondary" title={file.path}>{file.path}</p>
          {removed && <p className="text-[11px] text-secondary">当前版本已删除 · 基准源码</p>}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {diffAvailable && (
            <SegmentedGroup label="代码视图">
              {(["source", "diff"] as const).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  aria-pressed={view === mode}
                  onClick={() => onViewChange(mode)}
                  className="studio-press rounded-full px-2.5 py-1 text-secondary hover:bg-sand"
                >
                  {mode === "source" ? "Source" : "Diff"}
                </button>
              ))}
            </SegmentedGroup>
          )}
          {view === "source" && (
            <>
              <span role="status" className="text-secondary">{copyStatus}</span>
              <button type="button" onClick={copy} className="inline-flex items-center gap-1.5 rounded px-2 py-1 text-secondary hover:bg-sand">
                <Copy aria-hidden="true" className="size-3.5" /> Copy
              </button>
            </>
          )}
        </div>
        {diffAvailable && (
          <div aria-label="文件变更统计" className="flex w-full items-center gap-2 font-mono text-[11px] text-secondary">
            <span>{diffBaseLabel ?? "对比基准版本"}</span>
            <span className="text-diff-add-ink">+{diff?.additions ?? 0}</span>
            <span className="text-diff-remove-ink">-{diff?.deletions ?? 0}</span>
          </div>
        )}
      </div>
      {view === "diff" ? <DiffCode diff={diff} changed={changed} /> : (
        <div className="flex min-h-0 flex-1 bg-code font-mono text-[13px] leading-6">
          <div ref={lineNumbers} aria-hidden="true" className="shrink-0 select-none overflow-hidden border-r border-[#3D352E] bg-code-rail px-2 py-3 text-right text-code-muted sm:px-3">
            {content.split("\n").map((_, index) => <div key={index}>{index + 1}</div>)}
          </div>
          <textarea
            aria-label={`Code for ${file.path}`}
            value={content}
            readOnly={readOnly}
            onChange={edit}
            onBlur={commit}
            onScroll={(event) => {
              if (lineNumbers.current) lineNumbers.current.scrollTop = event.currentTarget.scrollTop;
            }}
            wrap="off"
            spellCheck={false}
            autoCapitalize="off"
            autoComplete="off"
            className="min-h-0 min-w-0 flex-1 resize-none whitespace-pre bg-transparent px-3 py-3 text-code-text outline-none focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-clay/80"
          />
        </div>
      )}
    </section>
  );
}

export function CodeExplorer({
  files, previousFiles, diffBaseLabel, onChangeFile, readOnly = false,
}: CodeExplorerProps) {
  const entries = useMemo(() => {
    const orderedPaths = new Map(pinnedFiles.map((path, index) => [path, index]));
    const rank = (path: string) => orderedPaths.get(path) ?? pinnedFiles.length;
    const current = new Map(Object.values(files).map((file) => [file.path, file]));
    const previous = new Map(Object.values(previousFiles ?? {}).map((file) => [file.path, file]));

    return [...new Set([...current.keys(), ...previous.keys()])]
      .sort((a, b) => rank(a) - rank(b) || a.localeCompare(b, "en"))
      .map((path) => {
        const next = current.get(path);
        const base = previous.get(path);
        const diff = previousFiles && base?.content !== next?.content
          ? computeLineDiff(base?.content ?? "", next?.content ?? "")
          : undefined;

        return {
          file: (next ?? base)!,
          removed: !next,
          changed: Boolean(previousFiles && (!next || !base || diff?.additions || diff?.deletions)),
          diff,
        };
      });
  }, [files, previousFiles]);
  const [selectedPath, setSelectedPath] = useState<string>();
  const [view, setView] = useState<CodeView>("source");
  const fileListId = useId();
  const selected = entries.find(({ file }) => file.path === selectedPath) ?? entries[0];

  return (
    <div className="flex h-full min-h-0 bg-surface">
      <aside aria-label="Virtual files" className="w-32 shrink-0 overflow-auto border-r border-workbench-border p-2 sm:w-52 sm:p-3">
        <div className="mb-2 flex items-center gap-2 px-1 text-xs text-secondary">
          <FolderOpen aria-hidden="true" className="size-4" />
          <span>Files</span>
          <span className="ml-auto tabular-nums">{entries.length}</span>
        </div>
        <ul className="space-y-1">
          {entries.map(({ file, removed, changed, diff }, index) => {
            const Icon = languageIcons[file.language];
            const active = selected?.file.path === file.path;
            return (
              <li key={file.path}>
                <button
                  type="button"
                  title={file.path}
                  aria-label={file.path}
                  aria-describedby={changed ? `${fileListId}-${index}` : undefined}
                  aria-current={active ? "true" : undefined}
                  onClick={() => setSelectedPath(file.path)}
                  className={`flex w-full items-start gap-2 rounded-md px-2 py-1.5 text-left font-mono text-xs hover:bg-sand ${active ? "bg-clay-wash text-clay-ink" : "text-secondary"}`}
                >
                  <Icon aria-hidden="true" className="mt-px size-3.5 shrink-0" />
                  <span className="min-w-0 flex-1">
                    <span className={`block truncate ${removed ? "line-through" : ""}`}>{file.path}</span>
                    {changed && (
                      <span id={`${fileListId}-${index}`} className="mt-0.5 flex flex-wrap items-center gap-x-1.5 text-[10px]">
                        <span aria-hidden="true" className="size-1.5 shrink-0 rounded-full bg-clay" />
                        <span className="text-diff-add-ink">+{diff?.additions ?? 0}</span>
                        <span className="text-diff-remove-ink">-{diff?.deletions ?? 0}</span>
                      </span>
                    )}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      </aside>
      {selected ? (
        <FileEditor
          key={selected.file.path}
          {...selected}
          onChangeFile={onChangeFile}
          readOnly={readOnly || !onChangeFile || selected.removed}
          view={previousFiles ? view : "source"}
          onViewChange={setView}
          diffAvailable={Boolean(previousFiles)}
          diffBaseLabel={diffBaseLabel}
        />
      ) : (
        <p className="m-auto px-3 text-sm text-secondary">No files to display.</p>
      )}
    </div>
  );
}
