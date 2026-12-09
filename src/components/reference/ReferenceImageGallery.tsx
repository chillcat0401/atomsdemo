"use client";

import Image from "next/image";
import { Maximize2, X } from "lucide-react";
import { useRef, useState } from "react";
import type { ReferenceThumbnail } from "@/lib/image-utils";

export function ReferenceImageGallery({ images }: { images: ReferenceThumbnail[] }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [selected, setSelected] = useState<number | null>(null);
  const active = selected === null ? null : images[selected];
  const activeLabel = active?.name || (selected === null ? "参考图" : `参考图 ${selected + 1}`);

  return (
    <>
      <ul aria-label="消息参考图" className="mt-2.5 grid max-w-72 grid-cols-2 gap-2">
        {images.map(({ thumbnailUrl, name }, index) => {
          const label = name || `参考图 ${index + 1}`;
          return (
            <li key={index} className="min-w-0">
              <button
                type="button"
                aria-label={`放大参考图 ${label}`}
                title={label}
                onClick={() => {
                  setSelected(index);
                  dialog.current?.showModal();
                }}
                className="group relative block w-full overflow-hidden rounded-lg border border-workbench-border bg-surface hover:border-clay/50"
              >
                <Image src={thumbnailUrl} alt={label} width={128} height={96} unoptimized className="aspect-[4/3] w-full object-cover" />
                <Maximize2 aria-hidden="true" className="absolute right-1.5 bottom-1.5 size-5 rounded-md bg-surface p-1 text-ink shadow-sm" />
              </button>
            </li>
          );
        })}
      </ul>
      <dialog
        ref={dialog}
        aria-label="参考图预览"
        onClose={() => setSelected(null)}
        onClick={(event) => { if (event.target === event.currentTarget) dialog.current?.close(); }}
        className="fixed inset-0 m-auto max-h-[90dvh] w-[min(92vw,720px)] max-w-none overflow-auto rounded-2xl border border-workbench-border bg-surface p-0 text-ink shadow-studio-float backdrop:bg-ink/55"
      >
        <div className="p-3">
            <div className="flex items-center justify-between gap-3 px-1 pb-3">
              <span className="truncate text-sm font-semibold">{activeLabel}</span>
              <button type="button" aria-label="关闭参考图预览" onClick={() => dialog.current?.close()} className="grid size-8 shrink-0 place-items-center rounded-lg hover:bg-sand">
                <X aria-hidden="true" className="size-4" />
              </button>
            </div>
            {active && <Image
              src={active.thumbnailUrl}
              alt={activeLabel}
              width={640}
              height={480}
              unoptimized
              className="mx-auto max-h-[72dvh] w-full rounded-xl bg-workbench object-contain"
            />}
        </div>
      </dialog>
    </>
  );
}
