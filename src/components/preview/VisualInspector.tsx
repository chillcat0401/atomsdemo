"use client";

import { useState } from "react";
import { LoaderCircle, MessageSquarePlus, Save, X } from "lucide-react";
import type { VisualElementContext } from "@/types/atoms";
import { normalizeVisualStyles, type VisualEdit, type VisualStyles } from "@/lib/visual-patch";

export type VisualSelection = { context: VisualElementContext; textEditable: boolean };
export type VisualSaveResult = { saved: boolean; textPersisted: boolean };

type VisualInspectorProps = {
  selection: VisualSelection;
  onLiveEdit: (edit: VisualEdit) => void;
  onSave: (edit: VisualEdit) => Promise<VisualSaveResult>;
  onAddToChat: () => void;
  onClose: () => void;
};

const fieldClass = "min-h-9 min-w-0 rounded-lg border border-workbench-border bg-workbench px-2.5 py-1.5 text-xs text-ink focus-visible:outline-1 focus-visible:outline-clay disabled:opacity-60";

function colorAsHex(value: string): string {
  if (/^#[\da-f]{6}(?:[\da-f]{2})?$/i.test(value)) return value;
  const match = /^rgba?\(([\d., /]+)\)$/i.exec(value);
  if (!match) return value;

  const [red, green, blue, alpha] = match[1].split(/[, /]+/).map(Number);
  const toHex = (channel: number) => Math.max(0, Math.min(255, Math.round(channel))).toString(16).padStart(2, "0");
  return "#" + toHex(red) + toHex(green) + toHex(blue)
    + (alpha === undefined || alpha === 1 ? "" : toHex(alpha * 255));
}

export function VisualInspector({
  selection: { context, textEditable },
  onLiveEdit,
  onSave,
  onAddToChat,
  onClose,
}: VisualInspectorProps) {
  const [draft, setDraft] = useState<{ text?: string; styles: VisualStyles }>({ styles: {} });
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState("");
  const validStyles = normalizeVisualStyles(draft.styles);
  const invalid = Object.keys(validStyles).length < Object.keys(draft.styles).length;
  const hasEdits = draft.text !== undefined || Object.keys(draft.styles).length > 0;

  function update(next: typeof draft) {
    setDraft(next);
    setNotice("");
    onLiveEdit({
      selector: context.selector,
      originalText: context.text,
      text: next.text,
      styles: normalizeVisualStyles(next.styles),
    });
  }

  function changeStyle(key: keyof VisualStyles, value: string, original: string) {
    const styles = { ...draft.styles };
    if (value.trim().toLowerCase() === original.trim().toLowerCase()) delete styles[key];
    else styles[key] = value;
    update({ ...draft, styles });
  }

  async function save() {
    if (saving || !hasEdits || invalid) return;
    setSaving(true);
    setNotice("");
    try {
      const result = await onSave({
        selector: context.selector,
        originalText: context.text,
        text: draft.text,
        styles: validStyles,
      });
      if (!result.saved) {
        setNotice("此文案无法从静态 HTML 安全写回。可用 Add to Chat 修改对应的脚本或结构。");
      }
    } catch (cause) {
      setNotice(cause instanceof Error ? cause.message : "保存失败，请重试。");
    } finally {
      setSaving(false);
    }
  }

  const colorFields = [
    { key: "color", label: "文字颜色" },
    { key: "backgroundColor", label: "背景颜色" },
  ] as const;
  const sizeFields = [
    { key: "fontSize", label: "字号" },
    { key: "borderRadius", label: "圆角" },
  ] as const;

  return (
    <aside aria-label="元素属性检查器" className="flex min-h-0 flex-col overflow-auto overscroll-contain rounded-2xl border border-clay/40 bg-surface shadow-studio-float">
      <div className="flex items-center gap-2 border-b border-workbench-border/90 bg-workbench/75 px-3.5 py-3">
        <span className="shrink-0 rounded bg-clay-wash px-1.5 py-0.5 font-mono text-xs text-clay-ink">{`<${context.tagName}>`}</span>
        <span title={context.selector} className="min-w-0 flex-1 truncate font-mono text-xs text-secondary" dir="ltr">{context.selector}</span>
        <button type="button" aria-label="关闭属性检查器" disabled={saving} onClick={onClose} className="rounded p-1 text-secondary hover:bg-sand hover:text-ink">
          <X aria-hidden="true" className="size-4" />
        </button>
      </div>

      <form onSubmit={(event) => { event.preventDefault(); void save(); }} className="space-y-3.5 p-3.5">
        {textEditable ? (
          <label className="grid gap-1.5 text-xs text-secondary">
            文本内容
            <textarea
              aria-label="文本内容"
              value={draft.text ?? context.text}
              rows={2}
              maxLength={2000}
              disabled={saving}
              onChange={(event) => update({
                ...draft,
                text: event.target.value === context.text ? undefined : event.target.value,
              })}
              className={`${fieldClass} max-h-28 resize-y`}
            />
          </label>
        ) : (
          <p className="text-xs text-secondary">元素含标记或控件。可用 Add to Chat 修改文案或结构。</p>
        )}
        <div className="grid grid-cols-2 gap-2.5">
          {colorFields.map(({ key, label }) => {
            const original = colorAsHex(context.styles[key] ?? "");
            const value = draft.styles[key] ?? original;
            const pickerValue = /^#[\da-f]{6}(?:[\da-f]{2})?$/i.test(value) ? value.slice(0, 7) : "#000000";
            return (
              <div key={key} className="min-w-0 space-y-1.5">
                <label htmlFor={`visual-${key}`} className="text-xs text-secondary">{label}</label>
                <div className="flex items-center gap-1.5">
                  <input
                    type="color"
                    aria-label={`${label}选择器`}
                    value={pickerValue}
                    disabled={saving}
                    onChange={(event) => changeStyle(key, event.target.value, original)}
                    className="size-9 shrink-0 cursor-pointer rounded-lg border border-workbench-border bg-workbench p-1 disabled:cursor-default"
                  />
                  <input
                    id={`visual-${key}`}
                    type="text"
                    spellCheck={false}
                    value={value}
                    maxLength={48}
                    aria-invalid={draft.styles[key] !== undefined && validStyles[key] === undefined}
                    disabled={saving}
                    onChange={(event) => changeStyle(key, event.target.value, original)}
                    className={`${fieldClass} w-full font-mono aria-invalid:border-danger`}
                  />
                </div>
              </div>
            );
          })}
          {sizeFields.map(({ key, label }) => {
            const original = /^\d+(?:\.\d+)?px/.exec(context.styles[key] ?? "")?.[0] ?? "0px";
            const value = draft.styles[key] ?? original;
            const min = key === "fontSize" ? 1 : 0;
            const max = key === "fontSize" ? 96 : 64;
            const pixels = Number.parseFloat(value);
            const sliderValue = Math.min(max, Math.max(min, Number.isFinite(pixels) ? pixels : min));
            return (
              <div key={key} className="min-w-0 rounded-xl border border-workbench-border/85 bg-workbench/60 p-2">
                <div className="flex items-center justify-between gap-1">
                  <label htmlFor={`visual-${key}`} className="shrink-0 text-[11px] text-secondary">{label}</label>
                  <span className="relative min-w-0 max-w-[4.5rem]">
                    <input
                      type="number"
                      id={`visual-${key}`}
                      value={value.replace(/px$/, "")}
                      min={min}
                      step="any"
                      disabled={saving}
                      onChange={(event) => changeStyle(key, event.target.value ? event.target.value + "px" : "", original)}
                      className="h-7 w-full min-w-0 rounded-md border border-workbench-border bg-surface pl-1.5 pr-5 font-mono text-[11px] text-ink disabled:opacity-60"
                    />
                    <span aria-hidden="true" className="pointer-events-none absolute inset-y-0 right-1.5 grid place-items-center text-[10px] text-secondary">px</span>
                  </span>
                </div>
                <input
                  type="range"
                  aria-label={`${label}滑块`}
                  min={min}
                  max={max}
                  value={sliderValue}
                  disabled={saving}
                  onChange={(event) => changeStyle(key, event.target.value + "px", original)}
                  className="mt-2.5 block h-4 w-full cursor-pointer accent-clay disabled:cursor-default"
                />
              </div>
            );
          })}
        </div>

        {notice && <p role="alert" className="text-xs leading-relaxed text-warm-amber">{notice}</p>}

        <div className="flex flex-wrap items-center gap-2 border-t border-workbench-border/80 pt-3">
          <button type="submit" disabled={saving || !hasEdits || invalid} className="studio-press inline-flex min-h-9 items-center gap-1.5 rounded-[9px] bg-ink px-2.5 py-1.5 text-xs font-semibold text-workbench motion-safe:transition hover:bg-ink-hover disabled:opacity-45">
            {saving ? <LoaderCircle aria-hidden="true" className="size-3.5 motion-safe:animate-spin" /> : <Save aria-hidden="true" className="size-3.5" />}
            应用并保存
          </button>
          <button type="button" disabled={saving} onClick={onAddToChat} className="studio-press inline-flex min-h-9 items-center gap-1.5 rounded-[9px] border border-workbench-border px-2.5 py-1.5 text-xs text-ink motion-safe:transition hover:bg-sand disabled:opacity-45">
            <MessageSquarePlus aria-hidden="true" className="size-3.5" />
            Add to Chat
          </button>
        </div>
      </form>
    </aside>
  );
}
