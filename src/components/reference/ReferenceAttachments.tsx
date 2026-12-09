"use client";

import Image from "next/image";
import { ImagePlus, LoaderCircle, X } from "lucide-react";
import { useRef, useState, type ClipboardEvent, type DragEvent } from "react";
import { MAX_REFERENCE_IMAGES, prepareReferenceImage, REFERENCE_IMAGE_ACCEPT } from "@/lib/image-utils";
import type { ReferenceImage } from "@/types/atoms";

export function useReferenceAttachments(disabled: boolean) {
  const [images, setImages] = useState<ReferenceImage[]>([]);
  const [processing, setProcessing] = useState(false);
  const [error, setError] = useState("");
  const processingLock = useRef(false);

  async function addFiles(files: File[]) {
    if (!files.length || disabled || processingLock.current) return;
    const available = MAX_REFERENCE_IMAGES - images.length;
    if (!available) {
      setError("最多添加 2 张参考图。");
      return;
    }

    processingLock.current = true;
    setProcessing(true);
    setError("");
    try {
      const prepared = await Promise.allSettled(files.slice(0, available).map(prepareReferenceImage));
      const accepted = prepared.flatMap((result) => result.status === "fulfilled" ? [result.value] : []);
      setImages((current) => [...current, ...accepted].slice(0, MAX_REFERENCE_IMAGES));

      const failed = prepared.find((result) => result.status === "rejected");
      if (failed) setError(failed.reason instanceof Error ? failed.reason.message : "无法处理参考图。");
      else if (files.length > available) setError("最多添加 2 张参考图。");
    } finally {
      processingLock.current = false;
      setProcessing(false);
    }
  }

  function onPaste(event: ClipboardEvent<HTMLTextAreaElement>) {
    const items = Array.from(event.clipboardData.items)
      .filter((item) => item.kind === "file" && item.type.startsWith("image/"))
      .flatMap((item) => {
        const file = item.getAsFile();
        return file ? [file] : [];
      });
    const files = items.length ? items : Array.from(event.clipboardData.files).filter((file) => file.type.startsWith("image/"));
    if (!files.length) return;
    event.preventDefault();
    void addFiles(files);
  }

  const dropZone = {
    onDragOver(event: DragEvent<HTMLElement>) {
      if (!event.dataTransfer.types.includes("Files")) return;
      event.preventDefault();
      event.dataTransfer.dropEffect = disabled || processing || images.length >= MAX_REFERENCE_IMAGES ? "none" : "copy";
    },
    onDrop(event: DragEvent<HTMLElement>) {
      if (!event.dataTransfer.files.length) return;
      event.preventDefault();
      void addFiles(Array.from(event.dataTransfer.files));
    },
  };

  return {
    images, processing, error, addFiles, onPaste, dropZone,
    remove(index: number) {
      setImages((current) => current.filter((_, position) => position !== index));
      setError("");
    },
    clear() {
      setImages([]);
      setError("");
    },
  };
}

type Attachments = ReturnType<typeof useReferenceAttachments>;

export function ReferenceImageButton({ attachments, disabled }: { attachments: Attachments; disabled: boolean }) {
  const input = useRef<HTMLInputElement>(null);
  const unavailable = disabled || attachments.processing || attachments.images.length >= MAX_REFERENCE_IMAGES;
  return (
    <>
      <input
        ref={input}
        type="file"
        aria-label="选择参考图"
        accept={REFERENCE_IMAGE_ACCEPT}
        multiple
        hidden
        disabled={unavailable}
        onChange={(event) => {
          void attachments.addFiles(Array.from(event.currentTarget.files ?? []));
          event.currentTarget.value = "";
        }}
      />
      <button
        type="button"
        disabled={unavailable}
        title="添加参考图，也可粘贴或拖拽图片"
        aria-label="添加参考图"
        onClick={() => input.current?.click()}
        className="studio-press inline-flex min-h-8 shrink-0 items-center gap-1.5 rounded-lg px-2 text-xs font-medium text-secondary hover:bg-sand hover:text-clay-ink disabled:opacity-45"
      >
        {attachments.processing
          ? <LoaderCircle aria-hidden="true" className="size-4 motion-safe:animate-spin" />
          : <ImagePlus aria-hidden="true" className="size-4" />}
        <span className="hidden sm:inline">{attachments.processing ? "处理图片…" : "参考图"}</span>
        {attachments.images.length > 0 && <span aria-hidden="true" className="font-mono">{attachments.images.length}/2</span>}
      </button>
    </>
  );
}

export function ReferenceImageDrafts({ attachments, disabled }: { attachments: Attachments; disabled: boolean }) {
  const { images, processing, error, remove } = attachments;
  if (!images.length && !processing && !error) return null;

  return (
    <div className="space-y-1.5 px-3 pt-2.5">
      {images.length > 0 && (
        <ul aria-label="已附参考图" className="flex flex-wrap gap-2">
          {images.map(({ thumbnailUrl, name }, index) => {
            const label = name || `参考图 ${index + 1}`;
            return (
              <li key={index} title={label} className="relative flex min-w-0 max-w-44 items-center gap-2 rounded-lg border border-workbench-border bg-workbench p-1 pr-1.5 text-xs text-secondary">
                <Image src={thumbnailUrl} alt="" width={40} height={36} unoptimized className="h-9 w-10 shrink-0 rounded bg-surface object-cover" />
                <span className="truncate">{label}</span>
                <button
                  type="button"
                  disabled={disabled}
                  onClick={() => remove(index)}
                  aria-label={`移除参考图 ${label}`}
                  className="grid size-6 shrink-0 place-items-center rounded-md hover:bg-sand hover:text-ink disabled:opacity-40"
                >
                  <X aria-hidden="true" className="size-3.5" />
                </button>
              </li>
            );
          })}
        </ul>
      )}
      {processing && <p role="status" className="text-xs text-secondary">正在压缩参考图…</p>}
      {error && <p role="alert" className="text-xs text-danger">{error}</p>}
    </div>
  );
}
