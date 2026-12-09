"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { VirtualFileMap } from "@/types/atoms";
import { buildPreviewDocument } from "@/lib/preview-bundler";

const width = 1000;
const height = 625;

export function GalleryPreview({ files, title }: { files?: VirtualFileMap; title: string }) {
  const container = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(0);
  const [loadedDocument, setLoadedDocument] = useState<string>();
  const document = useMemo(() => files && buildPreviewDocument(files, { enableBridge: false }), [files]);

  useEffect(() => {
    const target = container.current;
    if (!target || !document) return;
    const observer = new ResizeObserver(([entry]) => setScale(entry.contentRect.width / width));
    observer.observe(target);
    return () => observer.disconnect();
  }, [document]);

  return (
    <div ref={container} className="relative aspect-[16/10] overflow-hidden rounded-[inherit] bg-canvas">
      {(!document || loadedDocument !== document || !scale) && (
        <div aria-hidden="true" className="studio-dot-grid grid size-full place-items-center p-6">
          <div className="grid w-3/5 gap-2 rounded-lg border border-workbench-border bg-surface p-3 shadow-studio-rest">
            <div className="h-1.5 w-1/2 rounded-full bg-clay/20" />
            <div className="h-1.5 w-full rounded-full bg-sand" />
            <div className="grid grid-cols-3 gap-1">
              <div className="h-5 rounded-sm bg-sand" /><div className="h-5 rounded-sm bg-sand" /><div className="h-5 rounded-sm bg-sand" />
            </div>
          </div>
        </div>
      )}
      {document && (
        <div className="studio-gallery-thumb absolute inset-0" style={{ opacity: loadedDocument === document && scale ? 1 : 0 }}>
          <iframe aria-hidden="true" title={`${title} · 作品预览`} tabIndex={-1}
            sandbox="allow-scripts" srcDoc={document} loading="lazy" onLoad={() => setLoadedDocument(document)}
            className="pointer-events-none absolute top-0 left-0 origin-top-left border-0 bg-white"
            style={{ width, height, transform: `scale(${scale})` }} />
        </div>
      )}
    </div>
  );
}
