"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Swords, ChevronDown, ArrowRight, ArrowUpRight, Atom, ChartNoAxesCombined,
  Check, Coffee, FlaskConical, Kanban, LoaderCircle, Rocket, Trash2,
} from "lucide-react";
import { GalleryPreview } from "./GalleryPreview";
import { gsap, useGSAP } from "@/components/ui/studio-motion";
import { ProjectStatus } from "@/components/ProjectStatus";
import { ReferenceImageButton, ReferenceImageDrafts, useReferenceAttachments } from "@/components/reference/ReferenceAttachments";
import { initialReferenceKey } from "@/lib/image-utils";
import { getResponseError } from "@/lib/sse-client";
import { STARTER_PROMPTS, THEME_PRESETS } from "@/lib/templates";
import type { ProjectRecord, ThemePresetId, VirtualFileMap } from "@/types/atoms";

type GalleryProject = ProjectRecord & { previewFiles?: VirtualFileMap };

const starterIcons = [ChartNoAxesCombined, Coffee, Kanban, Rocket];
const themes = Object.values(THEME_PRESETS);
const updatedAt = new Intl.DateTimeFormat("zh-CN", {
  month: "short",
  day: "numeric",
  hour: "2-digit",
  minute: "2-digit",
});

export function HomeHub() {
  const router = useRouter();
  const home = useRef<HTMLDivElement>(null);
  const themeControl = useRef<HTMLDivElement>(null);
  const themeButton = useRef<HTMLButtonElement>(null);
  const [themeOpen, setThemeOpen] = useState(false);
  const promptInput = useRef<HTMLTextAreaElement>(null);
  const creating = useRef(false);
  const [prompt, setPrompt] = useState("");
  const [theme, setTheme] = useState<ThemePresetId>("minimal-modern");
  const [raceMode, setRaceMode] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const attachments = useReferenceAttachments(submitting);
  const createdProject = useRef<{ id: string; prompt: string; theme: ThemePresetId } | null>(null);
  const [submitError, setSubmitError] = useState("");
  const [history, setHistory] = useState<GalleryProject[] | null>(null);
  const [historyError, setHistoryError] = useState("");
  const [deleteTarget, setDeleteTarget] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState("");
  const deleteLock = useRef(false);

  useEffect(() => {
    const controller = new AbortController();
    async function loadHistory() {
      try {
        const response = await fetch("/api/projects?previews=1", { signal: controller.signal, cache: "no-store" });
        if (!response.ok) throw new Error(await getResponseError(response));
        const { projects }: { projects: GalleryProject[] } = await response.json();
        setHistory(projects);
      } catch (cause) {
        if (!controller.signal.aborted) {
          setHistoryError(cause instanceof Error ? cause.message : "暂时无法读取历史项目。");
        }
      }
    }
    void loadHistory();
    return () => controller.abort();
  }, []);

  const galleryReady = history !== null;

  useGSAP(() => {
    const media = gsap.matchMedia();
    media.add("(prefers-reduced-motion: no-preference)", () => {
      const end = { opacity: 1, clearProps: "transform,opacity" };
      gsap.timeline()
        .fromTo("[data-hero-line]", { yPercent: 100, opacity: 0 },
          { ...end, yPercent: 0, duration: 0.65, stagger: 0.045, ease: "power4.out" }, 0)
        .fromTo("[data-home-composer]", { y: 18, opacity: 0 },
          { ...end, y: 0, duration: 0.5, ease: "power3.out" }, 0.18)
        .fromTo("[data-starter-chip]", { y: 8, opacity: 0 },
          { ...end, y: 0, duration: 0.32, stagger: 0.04, ease: "power3.out" }, 0.42);
    });
    return () => media.revert();
  }, { scope: home });

  useGSAP(() => {
    if (!galleryReady) return;
    const media = gsap.matchMedia();
    media.add("(prefers-reduced-motion: no-preference)", () => {
      const cards = home.current?.querySelectorAll("[data-gallery-card]");
      if (cards?.length) gsap.fromTo(Array.from(cards).slice(0, 12), { y: 16, opacity: 0 }, {
        y: 0, opacity: 1, duration: 0.33, stagger: 0.05, ease: "power3.out", clearProps: "transform,opacity",
      });
    });
    return () => media.revert();
  }, { scope: home, dependencies: [galleryReady], revertOnUpdate: true });

  useEffect(() => {
    if (!themeOpen) return;
    function dismiss(event: PointerEvent) {
      if (!themeControl.current?.contains(event.target as Node)) setThemeOpen(false);
    }
    function escape(event: KeyboardEvent) {
      if (event.key !== "Escape") return;
      setThemeOpen(false);
      themeButton.current?.focus();
    }
    document.addEventListener("pointerdown", dismiss);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", dismiss);
      document.removeEventListener("keydown", escape);
    };
  }, [themeOpen]);

  async function confirmDelete(projectId: string) {
    if (deleteTarget !== projectId || deleteLock.current) return;
    deleteLock.current = true;
    setDeleting(true);
    setDeleteError("");
    try {
      const response = await fetch(`/api/projects/${projectId}`, { method: "DELETE" });
      if (!response.ok) throw new Error(await getResponseError(response));
      setHistory((current) => current?.filter(({ id }) => id !== projectId) ?? null);
      setDeleteTarget(null);
    } catch (cause) {
      setDeleteError(cause instanceof Error ? cause.message : "暂时无法删除项目。");
    } finally {
      deleteLock.current = false;
      setDeleting(false);
    }
  }

  async function createProject() {
    const text = prompt.trim();
    if (creating.current || !text || attachments.processing) return;

    creating.current = true;
    setSubmitting(true);
    setSubmitError("");
    try {
      let project = createdProject.current;
      if (project?.prompt !== text || project.theme !== theme) {
        const response = await fetch("/api/projects", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ prompt: text, theme }),
        });
        if (!response.ok) throw new Error(await getResponseError(response));
        const payload: { project: ProjectRecord } = await response.json();
        project = { id: payload.project.id, prompt: text, theme };
        createdProject.current = project;
      }
      if (attachments.images.length) {
        try {
          sessionStorage.setItem(initialReferenceKey(project.id), JSON.stringify(attachments.images));
        } catch {
          throw new Error("项目已创建，但浏览器无法暂存参考图。请减少图片后重试。");
        }
      }
      router.push(`/project/${project.id}?autostart=1${raceMode ? "&race=1" : ""}`);
    } catch (cause) {
      setSubmitError(cause instanceof Error ? cause.message : "暂时无法创建项目，请重试。");
      creating.current = false;
      setSubmitting(false);
    }
  }

  return (
    <div ref={home} lang="zh-CN" className="studio-home min-h-dvh">
      <header className="border-b border-workbench-border/65">
        <div className="mx-auto flex min-h-16 max-w-6xl flex-wrap items-center justify-between gap-3 px-5 py-3 sm:px-8">
          <Link href="/" className="flex items-center gap-2.5 font-editorial text-[1.85rem] leading-none tracking-tight">
            <span className="grid size-8 place-items-center rounded-full border border-workbench-border bg-surface text-clay">
              <Atom aria-hidden="true" className="size-[18px]" />
            </span>
            Atoms Studio
          </Link>
          <div className="flex items-center gap-3 sm:gap-5">
            <div className="hidden items-center gap-2 rounded-full border border-workbench-border bg-surface px-3 py-1.5 text-xs text-secondary sm:flex">
              <span className="flex items-center gap-1" aria-hidden="true">
                <span className="size-1.5 rounded-full bg-[#687793]" />
                <span className="size-1.5 rounded-full bg-[#6C8164]" />
                <span className="size-1.5 rounded-full bg-[#A66B38]" />
                <span className="size-1.5 rounded-full bg-[#528491]" />
              </span>
              Mike · Emma · Bob · Alex
            </div>
            <Link href="/sandbox" className="flex items-center gap-1.5 text-xs text-secondary transition-colors hover:text-ink">
              <FlaskConical aria-hidden="true" className="size-3.5" />
              预览沙箱
              <ArrowUpRight aria-hidden="true" className="size-3" />
            </Link>
          </div>
        </div>
      </header>

      <main className="relative mx-auto max-w-6xl px-5 pb-16 sm:px-8">
        <section aria-labelledby="build-heading" className="relative isolate mx-auto max-w-[46rem] pt-18 sm:pt-24 lg:pt-27">
          <div className="mx-auto mb-8 max-w-3xl text-center sm:mb-10">
            <h1 id="build-heading" className="font-editorial text-[clamp(2.25rem,6.6vw,4.6rem)] leading-[1.08] tracking-[-0.045em] text-ink">
              <span className="block overflow-hidden pb-1"><span data-hero-line className="block">把想法，雕琢成</span></span>
              <span className="block overflow-hidden pb-1"><span data-hero-line className="block text-clay-ink">可运行的产品</span></span>
            </h1>
            <p className="mx-auto mt-5 max-w-lg text-sm leading-relaxed text-secondary sm:text-base">
              描述你的想法，四位 AI 成员会一起把它做成可交互的网页。
            </p>
          </div>

          <form
            {...attachments.dropZone}
            onSubmit={(event) => {
              event.preventDefault();
              void createProject();
            }}
            data-home-composer
            className="studio-composer studio-home-composer rounded-[23px] border border-workbench-border bg-surface p-2.5 sm:p-3"
          >
            <ReferenceImageDrafts attachments={attachments} disabled={submitting} />
            <textarea
              ref={promptInput}
              aria-label="项目需求"
              placeholder="例如，制作一个能按月切换预算的个人财务仪表盘……"
              value={prompt}
              onChange={(event) => setPrompt(event.target.value)}
              onPaste={attachments.onPaste}
              onKeyDown={(event) => {
                if (event.key === "Enter" && (event.metaKey || event.ctrlKey) && !event.nativeEvent.isComposing) {
                  event.preventDefault();
                  event.currentTarget.form?.requestSubmit();
                }
              }}
              disabled={submitting}
              maxLength={4000}
              rows={3}
              required
              className="block min-h-24 w-full resize-y rounded-xl bg-transparent px-3.5 py-3 text-[15px] leading-7 text-ink placeholder:text-secondary focus-visible:outline-none"
            />
            <div className="flex min-h-12 flex-wrap items-center gap-1.5 px-1 pt-1.5">
              <div ref={themeControl} className="relative">
                <button ref={themeButton} aria-label={`选择主题，当前 ${THEME_PRESETS[theme].name}`} aria-expanded={themeOpen}
                  aria-controls="home-theme-options" type="button" disabled={submitting}
                  onClick={() => setThemeOpen(!themeOpen)}
                  className="studio-press inline-flex min-h-9 items-center gap-1.5 rounded-full bg-sand px-2.5 text-xs text-ink hover:bg-canvas">
                  <Swatches colors={THEME_PRESETS[theme].swatches} />
                  {THEME_PRESETS[theme].name}
                  <ChevronDown aria-hidden="true" className="size-3" />
                </button>
                <div id="home-theme-options" role="group" aria-label="项目主题" data-open={themeOpen} inert={!themeOpen}
                  className="studio-popover absolute top-full left-0 z-20 mt-2 grid w-55 gap-0.5 rounded-xl border border-workbench-border bg-surface p-1.5 shadow-studio-float [--studio-popover-origin:top_left]">
                  {themes.map((preset) => (
                    <button key={preset.id} type="button" aria-pressed={theme === preset.id} title={preset.description}
                      onClick={() => { setTheme(preset.id); setThemeOpen(false); themeButton.current?.focus(); }}
                      className="studio-press flex items-center gap-2 rounded-lg px-2.5 py-2.5 text-left text-xs text-secondary hover:bg-sand aria-pressed:bg-clay-wash aria-pressed:text-clay-ink">
                      <Swatches colors={preset.swatches} />
                      {preset.name}
                      {theme === preset.id && <Check aria-hidden="true" className="ml-auto size-3" />}
                    </button>
                  ))}
                </div>
              </div>
              <ReferenceImageButton attachments={attachments} disabled={submitting} />
              <button type="button" aria-label="Race Mode" aria-pressed={raceMode} disabled={submitting} onClick={() => setRaceMode(!raceMode)}
                title="双模型并行生成对比"
                className="studio-press inline-flex min-h-9 items-center gap-1.5 rounded-full px-2 text-xs font-medium text-secondary hover:bg-sand aria-pressed:border-clay/30 aria-pressed:bg-clay-wash aria-pressed:text-clay-ink disabled:opacity-45">
                <Swords aria-hidden="true" className="size-3.5" /> <span className="hidden min-[420px]:inline">Race Mode</span>
              </button>
              <button type="submit" aria-label={submitting ? "正在创建" : "开始构建"} disabled={submitting || attachments.processing || !prompt.trim()} className="studio-press ml-auto inline-flex min-h-10 items-center gap-2.5 rounded-[10px] bg-ink px-2.5 text-sm sm:ps-4 sm:pe-3.5 font-semibold text-workbench motion-safe:transition hover:bg-ink-hover disabled:cursor-not-allowed disabled:opacity-45">
                <span className="hidden min-[360px]:inline">{submitting ? "正在创建" : "开始构建"}</span>
                {submitting ? <LoaderCircle aria-hidden="true" className="size-4 motion-safe:animate-spin" /> : <ArrowRight aria-hidden="true" className="size-4" />}
              </button>
            </div>
            {submitError && <p role="alert" className="mt-3 px-1 text-sm text-danger">{submitError}</p>}
          </form>

          <div role="group" aria-label="快捷模板" className="mt-4 flex flex-wrap justify-center gap-2">
            {STARTER_PROMPTS.map((starter, index) => {
              const Icon = starterIcons[index];
              return (
                <button data-starter-chip key={starter.title} type="button" disabled={submitting}
                  onClick={() => { setPrompt(starter.prompt); setSubmitError(""); promptInput.current?.focus(); }}
                  className="studio-press inline-flex items-center gap-1.5 rounded-full border border-workbench-border bg-surface/75 px-3 py-1.5 text-xs text-secondary hover:border-border-hover hover:text-ink disabled:opacity-50">
                  <Icon aria-hidden="true" className="size-3.5 text-clay-ink" />
                  {starter.title}
                </button>
              );
            })}
          </div>
        </section>

        <section aria-labelledby="history-heading" className="relative mx-auto mt-18 max-w-6xl border-t border-workbench-border/80 pt-7 sm:mt-24">
          <h2 id="history-heading" className="mb-5 font-editorial text-3xl text-ink">作品画廊</h2>
          {historyError ? (
            <p role="alert" className="rounded-lg border border-danger-border bg-danger-wash px-4 py-3 text-sm text-danger">{historyError}</p>
          ) : history === null ? (
            <div role="status" className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              <span className="sr-only">正在加载项目…</span>
              {[0, 1, 2].map((item) => (
                <div key={item} aria-hidden="true" className="space-y-3 rounded-xl border border-workbench-border bg-surface px-4 py-4">
                  <div className="h-3 w-2/3 rounded-full bg-sand motion-safe:animate-pulse" />
                  <div className="h-2.5 w-5/6 rounded-full bg-sand motion-safe:animate-pulse" />
                  <div className="h-5 w-14 rounded-full bg-sand motion-safe:animate-pulse" />
                </div>
              ))}
            </div>
          ) : history.length === 0 ? (
            <p className="rounded-lg border border-dashed border-workbench-border px-4 py-4 text-sm text-secondary">暂无项目。</p>
          ) : (
            <div className="space-y-8">
              {([true, false] as const).map((demo) => {
                const projects = history.filter((project) => project.is_demo === demo);
                if (!projects.length) return null;
                return (
                  <section key={String(demo)} aria-label={demo ? "精选示例" : "历史项目"}>
                    <h3 className="mb-3 text-xs font-semibold text-secondary">{demo ? "精选示例" : "历史项目"}</h3>
                    <div className={`grid gap-4 sm:grid-cols-2 ${demo ? "" : "lg:grid-cols-3"}`}>
              {projects.map((project) => (
                <article
                  key={project.id}
                  data-gallery-card
                  aria-label={project.title}
                  className="studio-gallery-card group relative min-w-0 rounded-2xl border border-workbench-border bg-surface p-1.5 hover:border-border-hover"
                >
                  <Link href={`/project/${project.id}`} prefetch={false} className="block rounded-xl">
                    <div className="overflow-hidden rounded-[11px] border border-workbench-border/70">
                      <GalleryPreview files={project.previewFiles} title={project.title} />
                    </div>
                    <div className="px-2.5 py-2.5">
                      <div className={`flex min-w-0 items-center gap-2 ${project.is_demo ? "" : "pr-6"}`}>
                        <h4 className="flex-1 truncate text-sm font-semibold text-ink" title={project.title}>{project.title}</h4>
                        <ProjectStatus status={project.status} compact />
                      </div>
                      <div className="mt-1 flex items-center justify-between gap-2 text-[11px] text-secondary">
                        <span className="truncate">{THEME_PRESETS[project.theme]?.name ?? project.theme}</span>
                        <time className="shrink-0" dateTime={project.updated_at}>{updatedAt.format(new Date(project.updated_at))}</time>
                      </div>
                    </div>
                  </Link>
                  {!project.is_demo && deleteTarget !== project.id && (
                    <button
                      type="button"
                      aria-label={`删除项目 ${project.title}`}
                      title={project.status === "generating" ? "生成中暂不可删除" : "删除项目"}
                      disabled={deleting || project.status === "generating"}
                      onClick={() => { setDeleteTarget(project.id); setDeleteError(""); }}
                      className="studio-press absolute top-3 right-3 grid size-8 place-items-center rounded-full border border-workbench-border bg-surface/95 text-secondary [@media(hover:hover)]:opacity-0 group-hover:opacity-100 focus-visible:opacity-100 hover:bg-danger-wash hover:text-danger disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      <Trash2 aria-hidden="true" className="size-3.5" />
                    </button>
                  )}
                  {deleteTarget === project.id && (
                    <div className="border-t border-danger-border bg-danger-wash px-3 py-2.5 rounded-b-xl">
                      <p className="text-xs text-danger">删除后，项目的对话和所有版本将一并移除。</p>
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        <button type="button" disabled={deleting} onClick={() => void confirmDelete(project.id)} className="rounded-md bg-danger px-2 py-1 text-xs font-medium text-white hover:bg-ink disabled:opacity-50">{deleting ? "正在删除…" : "确认删除"}</button>
                        <button type="button" disabled={deleting} onClick={() => setDeleteTarget(null)} className="rounded-md border border-danger-border bg-surface px-2 py-1 text-xs text-ink hover:bg-workbench disabled:opacity-50">取消</button>
                      </div>
                      {deleteError && <p role="alert" className="mt-1.5 text-xs text-danger">{deleteError}</p>}
                    </div>
                  )}
                </article>
              ))}
                    </div>
                  </section>
                );
              })}
            </div>
          )}
        </section>
      </main>
    </div>
  );
}


function Swatches({ colors }: { colors: string[] }) {
  return <span className="flex -space-x-0.5" aria-hidden="true">
    {colors.map((color) => <span key={color} className="size-2.5 rounded-full border border-ink/15" style={{ backgroundColor: color }} />)}
  </span>;
}
