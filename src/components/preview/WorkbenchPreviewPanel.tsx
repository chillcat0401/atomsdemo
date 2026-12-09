"use client";

import { SegmentedGroup } from "@/components/ui/SegmentedGroup";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { CodeXml, Eye, Monitor, MousePointerClick, RotateCw, Smartphone, Tablet } from "lucide-react";
import { CodeExplorer } from "./CodeExplorer";
import { PreviewPane, type PreviewViewport } from "./PreviewPane";
import { VisualInspector, type VisualSaveResult, type VisualSelection } from "./VisualInspector";
import { isVisualSelector, visualStyleProperties, type VisualEdit } from "@/lib/visual-patch";
import type { VirtualFileMap, VisualElementContext } from "@/types/atoms";

const viewports = [
  { id: "desktop", label: "Desktop", icon: Monitor },
  { id: "tablet", label: "Tablet", icon: Tablet },
  { id: "mobile", label: "Mobile", icon: Smartphone },
] as const;

const modes = [
  { id: "preview", label: "Preview", icon: Eye },
  { id: "code", label: "Code", icon: CodeXml },
] as const;

type WorkbenchPreviewPanelProps = Omit<
  React.ComponentProps<typeof PreviewPane>,
  "viewport" | "reloadKey" | "files"
> & {
  files: VirtualFileMap;
  previousFiles?: VirtualFileMap;
  diffBaseLabel?: string;
  previewFiles?: VirtualFileMap;
  onChangeFile?: (path: string, content: string) => void;
  readOnly?: boolean;
  toolbarExtra?: ReactNode;
  previewPlaceholder?: ReactNode;
  visualEditor?: {
    disabled?: boolean;
    onSave: (edit: VisualEdit, context: VisualElementContext) => Promise<VisualSaveResult>;
    onAddToChat: (context: VisualElementContext) => void;
  };
};

function readSelection(value: unknown): VisualSelection | null {
  if (typeof value !== "object" || value === null) return null;
  const { selector, tagName, text, styles, outerHtmlSnippet, textEditable } = value as Record<string, unknown>;
  if (typeof selector !== "string" || !isVisualSelector(selector)
    || typeof tagName !== "string" || !/^[a-z][a-z0-9-]{0,63}$/.test(tagName)
    || typeof text !== "string" || typeof outerHtmlSnippet !== "string"
    || typeof styles !== "object" || styles === null) return null;

  const values = styles as Record<string, unknown>;
  const computedStyles = Object.fromEntries(
    Object.keys(visualStyleProperties).flatMap((key) => {
      const value = values[key];
      return typeof value === "string" ? [[key, value.slice(0, 128)]] : [];
    }),
  );
  return {
    textEditable: textEditable === true && text.length <= 2000,
    context: {
      selector,
      tagName,
      text: text.slice(0, 2000),
      styles: computedStyles,
      outerHtmlSnippet: outerHtmlSnippet.slice(0, 600),
    },
  };
}

const buttonClass = "studio-press inline-flex min-h-8 items-center gap-1.5 rounded-full px-2.5 py-1.5 text-xs font-medium motion-safe:transition hover:bg-sand";

export function WorkbenchPreviewPanel({
  files,
  previousFiles,
  diffBaseLabel,
  previewFiles = files,
  onChangeFile,
  readOnly,
  toolbarExtra,
  previewPlaceholder,
  visualEditor,
  iframeRef,
  extraBridgeHandler,
  ...previewProps
}: WorkbenchPreviewPanelProps) {
  const [mode, setMode] = useState<"preview" | "code">("preview");
  const [viewport, setViewport] = useState<PreviewViewport>("desktop");
  const [reloadKey, setReloadKey] = useState(0);
  const [inspection, setInspection] = useState<{
    files: VirtualFileMap;
    selection: VisualSelection | null;
    selectionCount: number;
    active: boolean;
  } | null>(null);
  const [visualNotice, setVisualNotice] = useState("");
  const internalFrame = useRef<HTMLIFrameElement>(null);
  const frameRef = iframeRef ?? internalFrame;
  const visualDisabled = !visualEditor || visualEditor.disabled || Boolean(previewPlaceholder);
  const inspecting = !visualDisabled && mode === "preview" && inspection?.active === true && inspection.files === previewFiles;
  const selection = inspection?.selection;

  useEffect(() => {
    if (!inspecting) return;
    const target = frameRef.current?.contentWindow;
    target?.postMessage({ type: "ATOMS_SET_INSPECT_MODE", enabled: true }, "*");
    return () => target?.postMessage({ type: "ATOMS_SET_INSPECT_MODE", enabled: false }, "*");
  }, [frameRef, inspecting]);

  function closeInspection() {
    frameRef.current?.contentWindow?.postMessage({ type: "ATOMS_SET_INSPECT_MODE", enabled: false }, "*");
    setInspection((current) => current && { ...current, active: false });
  }

  function handleBridge(event: MessageEvent) {
    if (inspecting && event.data.type === "ATOMS_PREVIEW_READY") {
      frameRef.current?.contentWindow?.postMessage({ type: "ATOMS_SET_INSPECT_MODE", enabled: true }, "*");
    }
    if (inspecting && event.data.type === "ATOMS_ELEMENT_SELECTED") {
      const next = readSelection(event.data.payload);
      if (next) setInspection((current) => current && {
        ...current,
        selection: next,
        selectionCount: current.selectionCount + 1,
      });
    }
    extraBridgeHandler?.(event);
  }

  return (
    <section aria-label="Preview workbench" className="flex h-full min-h-0 flex-col overflow-hidden bg-surface">
      <div className="flex flex-wrap items-center gap-1.5 border-b border-workbench-border/75 bg-surface px-2 py-1.5 text-secondary sm:px-3">
        <SegmentedGroup label="Workbench view">
          {modes.map(({ id, label, icon: Icon }) => (
            <button key={id} type="button" aria-pressed={mode === id} className={buttonClass} onClick={() => {
              if (id !== "preview") closeInspection();
              setMode(id);
            }}>
              <Icon aria-hidden="true" className="size-4" /> {label}
            </button>
          ))}
        </SegmentedGroup>
        {mode === "preview" && (
          <>
            <SegmentedGroup label="Preview viewport">
              {viewports.map(({ id, label, icon: Icon }) => (
                <button key={id} type="button" aria-label={label} title={label} aria-pressed={viewport === id} className={buttonClass} onClick={() => setViewport(id)}>
                  <Icon aria-hidden="true" className="size-4" />
                </button>
              ))}
            </SegmentedGroup>
            <button type="button" aria-label="Reload preview" title="Reload preview" className={buttonClass} onClick={() => {
              closeInspection();
              setReloadKey((key) => key + 1);
            }}>
              <RotateCw aria-hidden="true" className="size-4" />
            </button>
            {visualEditor && (
              <button
                type="button"
                aria-pressed={inspecting}
                disabled={visualDisabled}
                title={visualDisabled ? "项目生成或修改保存结束后可点选编辑" : "点击预览区任意元素进行编辑"}
                onClick={() => {
                  setVisualNotice("");
                  if (inspecting) closeInspection();
                  else setInspection({ files: previewFiles, selection: null, selectionCount: 0, active: true });
                }}
                className={`${buttonClass} border border-transparent aria-pressed:border-clay/60 aria-pressed:shadow-studio-rest disabled:cursor-not-allowed disabled:opacity-40`}
              >
                <MousePointerClick aria-hidden="true" className="size-4" /> Visual Edit
              </button>
            )}
          </>
        )}
        {toolbarExtra && <div className="ml-auto flex items-center gap-2">{toolbarExtra}</div>}
      </div>
      {inspecting && (
        <p className="border-b border-clay/20 bg-clay-wash px-4 py-1.5 text-xs text-clay-ink">
          点击预览区任意元素进行编辑
        </p>
      )}
      {visualNotice && (
        <p role="status" className="border-b border-workbench-border px-4 py-1.5 text-xs text-warm-amber">
          {visualNotice}
        </p>
      )}
      <div className="relative min-h-0 flex-1" hidden={mode !== "preview"}>
        {previewPlaceholder ?? (
          <PreviewPane
            files={previewFiles}
            viewport={viewport}
            reloadKey={reloadKey}
            iframeRef={frameRef}
            extraBridgeHandler={handleBridge}
            {...previewProps}
          />
        )}
        {visualEditor && selection && (
          <div data-open={inspecting} inert={!inspecting} className="studio-popover absolute inset-x-3 bottom-3 z-10 flex max-h-[62%] flex-col sm:left-auto sm:w-80 [--studio-popover-origin:bottom_right]">
            <VisualInspector
              key={inspection?.selectionCount}
              selection={selection}
              onClose={closeInspection}
              onLiveEdit={({ selector, text, styles }) =>
                frameRef.current?.contentWindow?.postMessage({
                  type: "ATOMS_APPLY_LIVE_STYLE", selector, text, styles,
                }, "*")
              }
              onAddToChat={() => {
                visualEditor.onAddToChat(selection.context);
                closeInspection();
              }}
              onSave={async (edit) => {
                const result = await visualEditor.onSave(edit, selection.context);
                if (result.saved) {
                  closeInspection();
                  setVisualNotice(edit.text !== undefined && !result.textPersisted
                    ? "样式已保存。文案无法从静态 HTML 安全写回，可用 Add to Chat 修改。"
                    : "可视化修改已保存。");
                }
                return result;
              }}
            />
          </div>
        )}
      </div>
      <div className="min-h-0 flex-1" hidden={mode !== "code"}>
        <CodeExplorer
          files={files}
          previousFiles={mode === "code" ? previousFiles : undefined}
          diffBaseLabel={diffBaseLabel}
          onChangeFile={onChangeFile}
          readOnly={readOnly}
        />
      </div>
    </section>
  );
}
