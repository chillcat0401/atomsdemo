"use client";

import { useEffect, useEffectEvent, useMemo, useRef, useState, type RefObject } from "react";
import { CircleAlert, X } from "lucide-react";
import { buildPreviewDocument } from "@/lib/preview-bundler";
import type { VirtualFileMap } from "@/types/atoms";

const viewportWidths = {
  desktop: "w-full",
  tablet: "w-[770px]",
  mobile: "w-[392px]",
};

export type PreviewViewport = keyof typeof viewportWidths;

type PreviewPaneProps = {
  files: VirtualFileMap;
  viewport: PreviewViewport;
  reloadKey?: number;
  onRuntimeError?: (error: string | null) => void;
  onFixError?: (error: string) => void;
  extraBridgeHandler?: (event: MessageEvent) => void;
  iframeRef?: RefObject<HTMLIFrameElement | null>;
};

export function PreviewPane({
  files,
  viewport,
  reloadKey = 0,
  onRuntimeError,
  onFixError,
  extraBridgeHandler,
  iframeRef,
}: PreviewPaneProps) {
  const internalRef = useRef<HTMLIFrameElement>(null);
  const frameRef = iframeRef ?? internalRef;
  const srcDoc = useMemo(() => buildPreviewDocument(files), [files]);
  const [runtimeError, setRuntimeError] = useState<string | null>(null);

  const reportFromBridge = useEffectEvent((error: string | null) => {
    setRuntimeError(error);
    onRuntimeError?.(error);
  });

  const handleMessage = useEffectEvent((event: MessageEvent) => {
    const { data } = event;
    if (!data || typeof data.type !== "string") return;

    if (data.type === "ATOMS_RUNTIME_ERROR" && typeof data.payload?.message === "string") {
      const message = data.payload.message.slice(0, 2_000) || "Unknown preview error";
      reportFromBridge(message);
    }
    extraBridgeHandler?.(event);
  });

  useEffect(() => {
    const frame = frameRef.current;
    if (!frame) return;

    const receive = (event: MessageEvent) => {
      if (event.source === frame.contentWindow && event.origin === "null") handleMessage(event);
    };

    window.addEventListener("message", receive);
    // Attach the listener before starting the document so early script errors are captured.
    reportFromBridge(null);
    frame.srcdoc = srcDoc;
    return () => window.removeEventListener("message", receive);
  }, [frameRef, reloadKey, srcDoc]);

  return (
    <div className="studio-dot-grid relative flex h-full min-h-0 flex-col">
      <div className="min-h-0 flex-1 overflow-auto overscroll-contain p-3 sm:p-5">
        <div className={`mx-auto flex h-full flex-col overflow-hidden rounded-xl border border-transparent bg-surface shadow-studio-frame ring-1 ring-workbench-border ${viewportWidths[viewport]}`}>
          <div className="relative flex h-7 shrink-0 items-center justify-center border-b border-workbench-border/85 bg-linear-to-b from-surface to-workbench px-3">
            <span aria-hidden="true" className="absolute left-3 flex gap-1">
              <span className="size-1.5 rounded-full bg-border-hover" />
              <span className="size-1.5 rounded-full bg-border-hover" />
              <span className="size-1.5 rounded-full bg-border-hover" />
            </span>
            <span className="font-mono text-[10px] tracking-wide text-secondary">preview://live</span>
          </div>
          <iframe
            key={reloadKey}
            ref={frameRef}
            title="Application preview"
            sandbox="allow-scripts allow-forms allow-modals allow-popups"
            className="block min-h-0 w-full flex-1 border-0"
          />
        </div>
      </div>
      {runtimeError && (
        <div
          role="alert"
          className="absolute inset-x-3 bottom-3 flex flex-wrap items-center gap-3 rounded-xl border border-danger-border bg-danger-wash px-3.5 py-2.5 text-sm text-danger shadow-studio-float sm:inset-x-5"
        >
          <CircleAlert aria-hidden="true" className="size-4 shrink-0" />
          <span className="min-w-0 flex-1 break-words">{runtimeError}</span>
          {onFixError && (
            <button type="button" onClick={() => onFixError(runtimeError)} className="studio-press rounded-[9px] border border-danger-border bg-surface px-2.5 py-1.5 text-xs font-semibold hover:border-danger">
              让 Alex 自动修复
            </button>
          )}
          <button
            type="button"
            aria-label="Dismiss preview error"
            className="rounded-md p-1.5 hover:bg-danger/10"
            onClick={() => {
              setRuntimeError(null);
              onRuntimeError?.(null);
            }}
          >
            <X aria-hidden="true" className="size-4" />
          </button>
        </div>
      )}
    </div>
  );
}
