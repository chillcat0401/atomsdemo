"use client";

import { useEffect, useEffectEvent, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft, ArrowUp, CircleAlert, Eye, LoaderCircle, Monitor,
  MessageSquare, MousePointerClick, Pencil, Save, Square, Swords, X,
} from "lucide-react";
import { ProjectStatus } from "@/components/ProjectStatus";
import { ReferenceImageButton, ReferenceImageDrafts, useReferenceAttachments } from "@/components/reference/ReferenceAttachments";
import { RaceArena, type RaceCandidate } from "@/components/preview/RaceArena";
import { WorkbenchPreviewPanel } from "@/components/preview/WorkbenchPreviewPanel";
import { initialReferenceKey, readInitialReferenceImages, referenceThumbnails } from "@/lib/image-utils";
import { getResponseError, SseConnectionError, streamAgentRun, streamRaceRun, type AgentRunPayload } from "@/lib/sse-client";
import { THEME_PRESETS } from "@/lib/templates";
import { applyVisualEditToFiles, type VisualEdit } from "@/lib/visual-patch";
import type { AgentStreamEvent, MessageRecord, RaceCandidateId, ReferenceImage, ProjectRecord, SnapshotRecord, VisualElementContext, VirtualFileMap } from "@/types/atoms";
import { AgentTimeline, type StreamingState } from "./AgentTimeline";
import { ProjectActions } from "./ProjectActions";

type ProjectDetails = {
  project: ProjectRecord;
  messages: MessageRecord[];
  snapshots: SnapshotRecord[];
  latestFiles: VirtualFileMap;
};

async function fetchProject(url: string, signal?: AbortSignal): Promise<ProjectDetails> {
  const timeout = AbortSignal.timeout(10_000);
  const response = await fetch(url, {
    cache: "no-store", signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
  });
  if (!response.ok) throw new Error(await getResponseError(response));
  return response.json();
}

async function patchProject<T>(url: string, patch: object): Promise<T> {
  const response = await fetch(url, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(patch),
  });
  if (!response.ok) throw new Error(await getResponseError(response));
  return response.json();
}

function withSnapshot(
  details: ProjectDetails,
  snapshot: SnapshotRecord,
  project: ProjectRecord = { ...details.project, current_snapshot_id: snapshot.id },
): ProjectDetails {
  return {
    ...details,
    project,
    snapshots: [snapshot, ...details.snapshots.filter(({ id }) => id !== snapshot.id)],
    latestFiles: snapshot.files,
  };
}

export function ProjectWorkspace({
  initialDetails,
  autostart,
  raceAutostart = false,
  toolbarExtra,
}: {
  initialDetails: ProjectDetails;
  autostart: boolean;
  raceAutostart?: boolean;
  toolbarExtra?: ReactNode;
}) {
  const router = useRouter();
  const projectId = initialDetails.project.id;
  const apiUrl = `/api/projects/${projectId}`;
  const runController = useRef<AbortController | null>(null);
  const saveLock = useRef(false);
  const autoStarted = useRef(false);
  const mounted = useRef(false);
  const chatComposer = useRef<HTMLTextAreaElement>(null);

  const [raceMode, setRaceMode] = useState(raceAutostart);
  const [arena, setArena] = useState<{ candidates: RaceCandidate[]; error?: string; previousSummaryId?: string } | null>(null);
  const [adopting, setAdopting] = useState<RaceCandidateId | null>(null);
  const [details, setDetails] = useState(initialDetails);
  const [pendingMessages, setPendingMessages] = useState<MessageRecord[]>([]);
  const [streaming, setStreaming] = useState<StreamingState | null>(null);
  const [streamFiles, setStreamFiles] = useState<VirtualFileMap | null>(null);
  const [draftFiles, setDraftFiles] = useState<VirtualFileMap | null>(null);
  const [mobilePane, setMobilePane] = useState<"chat" | "preview">("chat");
  const [chatInput, setChatInput] = useState(initialDetails.project.status === "idle" && !autostart ? initialDetails.project.prompt : "");
  const [selectedVisualContext, setSelectedVisualContext] = useState<VisualElementContext | null>(null);
  const [titleDraft, setTitleDraft] = useState<string | null>(null);
  const [activity, setActivity] = useState<"running" | "stopping" | "syncing" | null>(null);
  const [saving, setSaving] = useState<"title" | "files" | "visual" | "race" | "version" | null>(null);
  const [syncRequired, setSyncRequired] = useState(false);
  const [commandError, setCommandError] = useState("");

  const { project, snapshots } = details;
  const currentSnapshot = snapshots.find(({ id }) => id === project.current_snapshot_id) ?? snapshots[0];
  const previousSnapshot = currentSnapshot && snapshots.find(({ version }) => version < currentSnapshot.version);
  const version = currentSnapshot?.version;
  const displayStatus = activity === "running" || activity === "stopping" ? "generating" : project.status;
  const busy = activity !== null || project.status === "generating";
  const canMutate = !busy && !saving && !syncRequired;
  const attachments = useReferenceAttachments(!canMutate || Boolean(arena));
  const files = draftFiles ?? streamFiles ?? details.latestFiles;
  const latestRaceSummary = details.messages.findLast(({ agent_name, metadata }) =>
    agent_name === "mike" && metadata.mode === "race" && Array.isArray(metadata.candidates));
  const liveRace = arena && (activity === "running" || latestRaceSummary?.id === arena.previousSummaryId)
    ? arena : null;
  const statusMessage = details.messages.at(-1);
  const visibleError = statusMessage?.kind === "error" && statusMessage.content === commandError ? "" : commandError;

  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);

  function applyServerDetails(fresh: ProjectDetails) {
    setDetails(fresh);
    setPendingMessages([]);
    setStreaming(null);
    setStreamFiles(null);
    setSyncRequired(false);
  }

  async function syncProject(waitForChangeFrom?: string) {
    try {
      // An aborted fetch can settle before the server has recorded the run or its cancellation.
      for (let attempt = 0; mounted.current; attempt++) {
        const fresh = await fetchProject(apiUrl);
        if (!mounted.current) return;
        if (fresh.project.updated_at !== waitForChangeFrom || attempt === 7) {
          applyServerDetails(fresh);
          return;
        }
        await new Promise((resolve) => setTimeout(resolve, 650));
      }
    } catch {
      if (mounted.current) {
        setSyncRequired(true);
        setCommandError("无法同步最新项目，请重试同步。");
      }
    }
  }

  useEffect(() => {
    if (activity || (project.status !== "generating" && !syncRequired)) return;

    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout>;
    async function refresh() {
      try {
        const fresh = await fetchProject(apiUrl, controller.signal);
        if (controller.signal.aborted) return;
        applyServerDetails(fresh);
        if (syncRequired) setCommandError("");
        if (fresh.project.status !== "generating") return;
      } catch {
        if (controller.signal.aborted) return;
      }
      timer = setTimeout(refresh, 1_300);
    }
    timer = setTimeout(refresh, 1_300);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [activity, apiUrl, project.status, syncRequired]);

  async function runGeneration(prompt: string, options: Omit<AgentRunPayload, "projectId" | "prompt"> = {}) {
    const text = prompt.trim();
    if (arena || !text || runController.current || saveLock.current || !canMutate || attachments.processing) return;
    if (draftFiles) {
      setCommandError("请先保存代码修改，再让团队继续构建。");
      return;
    }

    const controller = new AbortController();
    runController.current = controller;
    setActivity("running");
    setCommandError("");
    setMobilePane("chat");
    setChatInput("");
    setSelectedVisualContext(null);
    if (options.mode !== "fix") attachments.clear();

    const runId = crypto.randomUUID();
    function makeMessage(fields: Pick<MessageRecord, "role" | "agent_name" | "kind" | "content" | "metadata">, id: string): MessageRecord {
      return { ...fields, id, project_id: projectId, created_at: new Date().toISOString() };
    }
    setPendingMessages([makeMessage({
      role: "user", agent_name: null, kind: "text", content: text,
      metadata: {
        ...(options.visualContext && { visualContext: options.visualContext }),
        ...(options.referenceImages?.length && { referenceImages: referenceThumbnails(options.referenceImages) }),
      },
    }, runId)]);

    let terminal = false;
    function handleEvent(event: AgentStreamEvent) {
      if (!mounted.current) return;

      switch (event.type) {
        case "agent_start":
          setStreaming({ agent: event.agent, text: "", files: [] });
          break;
        case "agent_delta":
          if (event.agent !== "alex") {
            setStreaming((current) => current?.agent === event.agent
              ? { ...current, text: current.text + event.delta }
              : current);
          }
          break;
        case "file_write": {
          const { path, content, language } = event;
          setStreamFiles((current) => ({ ...(current ?? details.latestFiles), [path]: { path, content, language } }));
          setStreaming((current) => current?.agent === "alex" && !current.files.includes(path)
            ? { ...current, files: [...current.files, path] }
            : current);
          break;
        }
        case "agent_done": {
          const kind = event.agent === "alex" ? "code_summary" : event.agent === "bob" ? "architecture" : "plan";
          const completed = makeMessage({
            role: "agent", agent_name: event.agent, kind, content: event.content, metadata: event.metadata ?? {},
          }, `${runId}-${event.agent}`);
          setPendingMessages((current) => [...current, completed]);
          setStreaming(null);
          break;
        }
        case "snapshot_saved":
          setDetails((current) => withSnapshot(current, event.snapshot));
          setStreamFiles(event.snapshot.files);
          break;
        case "done":
          terminal = true;
          setDetails((current) => ({ ...current, project: { ...current.project, status: "ready" } }));
          break;
        case "error":
          terminal = true;
          setCommandError(event.message);
          setStreaming(null);
          break;
      }
    }

    try {
      await streamAgentRun({ projectId, prompt: text, ...options }, { onEvent: handleEvent }, controller.signal);
      if (!terminal && mounted.current) {
        setCommandError("生成连接已断开，正在同步项目状态。");
      }
    } catch (cause) {
      if (mounted.current) {
        setCommandError(controller.signal.aborted
          ? "已停止生成。"
          : cause instanceof Error ? cause.message : "生成失败，请重试。");
        if (!controller.signal.aborted && options.mode !== "fix") {
          setChatInput((current) => current || text);
        }
      }
    } finally {
      if (mounted.current) {
        setActivity("syncing");
        await syncProject(controller.signal.aborted ? project.updated_at : undefined);
      }
      runController.current = null;
      if (mounted.current) setActivity(null);
    }
  }

  async function startRace(prompt: string, referenceImages?: ReferenceImage[]) {
    const text = prompt.trim();
    if (!text || arena || runController.current || saveLock.current || !canMutate || attachments.processing) return;
    if (draftFiles) {
      setCommandError("请先保存代码修改，再启动竞速。");
      return;
    }

    const controller = new AbortController();
    runController.current = controller;
    setArena({ candidates: [], previousSummaryId: latestRaceSummary?.id });
    setActivity("running");
    setCommandError("");
    setMobilePane("preview");
    setChatInput("");
    attachments.clear();
    setPendingMessages([{
      id: crypto.randomUUID(), project_id: projectId, created_at: new Date().toISOString(),
      role: "user", agent_name: null, kind: "text", content: text,
      metadata: { mode: "race", ...(referenceImages?.length && { referenceImages: referenceThumbnails(referenceImages) }) },
    }]);

    function showRaceError(message: string) {
      setArena((current) => current && {
        ...current,
        error: message,
        candidates: current.candidates.map((candidate) =>
          candidate.result || candidate.error ? candidate : { ...candidate, error: message }),
      });
    }

    function showDisconnectedRace() {
      showRaceError("网络连接中断，可放弃本次竞速后重试。");
      setChatInput((current) => current || text);
    }

    const streamSignal = AbortSignal.any([controller.signal, AbortSignal.timeout(70_000)]);
    let terminal = false;
    try {
      await streamRaceRun({ projectId, prompt: text, referenceImages }, {
        onEvent: (event) => {
          if (!mounted.current || controller.signal.aborted) return;
          if (event.type === "done") {
            terminal = true;
            setDetails((current) => ({ ...current, project: { ...current.project, status: "ready" } }));
          } else if (event.type === "error") {
            terminal = true;
            showRaceError(event.message);
          } else if (event.type === "race_start") {
            setArena((current) => current && {
              ...current,
              candidates: event.candidates.map((candidate) => ({ ...candidate, files: details.latestFiles, writtenPaths: [] })),
            });
          } else {
            setArena((current) => current && {
              ...current,
              candidates: current.candidates.map((candidate) => {
                if (candidate.id !== event.candidate) return candidate;
                if (event.type === "candidate_done") {
                  return { ...candidate, files: event.files, result: { summary: event.summary, telemetry: event.telemetry } };
                }
                if (event.type === "candidate_error") return { ...candidate, error: event.message };
                const { path, language, content } = event;
                return {
                  ...candidate,
                  files: { ...candidate.files, [path]: { path, language, content } },
                  writtenPaths: candidate.writtenPaths.includes(path) ? candidate.writtenPaths : [...candidate.writtenPaths, path],
                };
              }),
            });
          }
        },
      }, streamSignal);
      if (!terminal && mounted.current) showDisconnectedRace();
    } catch (cause) {
      if (mounted.current) {
        if (cause instanceof SseConnectionError || (cause instanceof DOMException && cause.name === "TimeoutError")) {
          showDisconnectedRace();
        } else {
          showRaceError(controller.signal.aborted ? "已停止竞速。" : cause instanceof Error ? cause.message : "竞速失败，请重试。");
          if (!controller.signal.aborted) setChatInput((current) => current || text);
        }
      }
    } finally {
      if (mounted.current) {
        setActivity("syncing");
        await syncProject(controller.signal.aborted ? project.updated_at : undefined);
      }
      runController.current = null;
      if (mounted.current) setActivity(null);
    }
  }

  async function adoptCandidate(candidate: RaceCandidate) {
    if (!candidate.result || !canMutate || adopting || saveLock.current) return;
    setAdopting(candidate.id);
    try {
      await saveSnapshot(candidate.files, `Race Mode 采用方案 ${candidate.id} (${candidate.model})`, "race");
      setArena(null);
      setRaceMode(false);
    } catch (cause) {
      const error = cause instanceof Error ? cause.message : "保存方案失败。";
      setArena((current) => current && { ...current, error });
    } finally {
      setAdopting(null);
    }
  }

  function discardRace() {
    if (adopting || saveLock.current) return;
    stopGeneration();
    setArena(null);
    setMobilePane("chat");
  }

  const startInitialRun = useEffectEvent(() => {
    if (!snapshots.length && project.status === "idle") {
      const storageKey = initialReferenceKey(projectId);
      let storedImages: string | null = null;
      try {
        storedImages = sessionStorage.getItem(storageKey);
      } catch {
        // A text-only project can still start when browser storage is unavailable.
      }
      let referenceImages;
      try {
        referenceImages = readInitialReferenceImages(storedImages);
      } catch {
        setChatInput(project.prompt);
        setCommandError("无法读取首轮参考图，请重新附图后发送。");
        return;
      }
      if (raceAutostart) void startRace(project.prompt, referenceImages);
      else void runGeneration(project.prompt, { mode: "initial", referenceImages });
      if (referenceImages.length) {
        try {
          sessionStorage.removeItem(storageKey);
        } catch {
          // The request already owns the images and autostart is one-shot.
        }
      }
    }
  });

  useEffect(() => {
    if (!autostart || autoStarted.current) return;

    autoStarted.current = true;
    router.replace(`/project/${projectId}`, { scroll: false });
    startInitialRun();
  }, [autostart, projectId, router]);

  function stopGeneration() {
    if (!runController.current || activity !== "running") return;
    setActivity("stopping");
    runController.current.abort();
  }

  async function saveTitle() {
    if (titleDraft === null) return;

    const title = titleDraft.trim();
    if (!title || title === project.title) {
      setTitleDraft(null);
      return;
    }
    if (runController.current || saveLock.current || !canMutate) return;

    saveLock.current = true;
    setSaving("title");
    setCommandError("");
    try {
      const { project: updated } = await patchProject<{ project: ProjectRecord }>(apiUrl, { title });
      setDetails((current) => ({ ...current, project: updated }));
      setTitleDraft(null);
    } catch (cause) {
      setCommandError(cause instanceof Error ? cause.message : "保存标题失败。");
    } finally {
      saveLock.current = false;
      setSaving(null);
    }
  }

  function editFile(path: string, content: string) {
    if (!canMutate || runController.current || saveLock.current) return;
    setDraftFiles((current) => {
      const source = current ?? details.latestFiles;
      const file = source[path];
      if (!file || file.content === content) return current;
      const next = { ...source, [path]: { ...file, content } };
      return Object.keys(next).every((key) => next[key].content === details.latestFiles[key]?.content)
        ? null
        : next;
    });
  }

  async function saveSnapshot(nextFiles: VirtualFileMap, summary: string, source: "files" | "visual" | "race") {
    if (runController.current || saveLock.current || !canMutate) {
      throw new Error("工作台正在更新，请稍后重试。");
    }

    saveLock.current = true;
    setSaving(source);
    setCommandError("");
    try {
      const { project: updated, snapshot } = await patchProject<{ project: ProjectRecord; snapshot: SnapshotRecord }>(
        apiUrl, { files: nextFiles, summary },
      );
      setDetails((current) => withSnapshot(current, snapshot, updated));
    } finally {
      saveLock.current = false;
      setSaving(null);
    }
  }

  async function saveFiles() {
    if (!draftFiles) return;
    try {
      await saveSnapshot(draftFiles, "手动编辑代码", "files");
      setDraftFiles(null);
    } catch (cause) {
      setCommandError(cause instanceof Error ? cause.message : "保存代码失败。");
    }
  }

  async function switchVersion(snapshot: SnapshotRecord, saveDraft: boolean) {
    if (runController.current || saveLock.current || !canMutate) {
      throw new Error("工作台正在更新，请稍后重试。");
    }
    if (saveDraft && draftFiles) {
      await saveSnapshot(draftFiles, "手动编辑代码", "files");
      setDraftFiles(null);
    }

    saveLock.current = true;
    setSaving("version");
    setCommandError("");
    try {
      const { project: updated } = await patchProject<{ project: ProjectRecord }>(
        apiUrl, { current_snapshot_id: snapshot.id },
      );
      setDetails((current) => ({ ...current, project: updated, latestFiles: snapshot.files }));
      setStreamFiles(null);
      setDraftFiles(null);
    } finally {
      saveLock.current = false;
      setSaving(null);
    }
  }

  async function saveVisualEdit(edit: VisualEdit, context: VisualElementContext) {
    if (draftFiles) throw new Error("请先保存代码修改。");
    const currentFiles = details.latestFiles;
    const patch = applyVisualEditToFiles(currentFiles, edit);
    const saved = patch.files !== currentFiles;
    if (saved) await saveSnapshot(patch.files, `可视化编辑 <${context.tagName}>`, "visual");
    return { saved, textPersisted: patch.textPersisted };
  }

  function addElementToChat(context: VisualElementContext) {
    setRaceMode(false);
    setSelectedVisualContext(context);
    setMobilePane("chat");
    requestAnimationFrame(() => chatComposer.current?.focus());
  }

  async function retrySync() {
    if (activity) return;
    setActivity("syncing");
    setCommandError("");
    await syncProject();
    setActivity(null);
  }

  function fixPreviewError(message: string) {
    void runGeneration("修复当前预览中的运行时错误，保留现有功能。", { mode: "fix", errorMessage: message });
  }

  return (
    <main lang="zh-CN" className="flex h-dvh min-h-0 flex-col bg-workbench">
      <header className="flex shrink-0 flex-wrap items-center justify-between gap-x-3 gap-y-1 border-b border-workbench-border/75 bg-surface px-3 py-1.5 min-[700px]:h-12 sm:px-4">
        <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2.5">
          <Link href="/" aria-label="返回首页" className="studio-press grid size-8 shrink-0 place-items-center rounded-lg text-secondary transition-colors hover:bg-sand hover:text-ink">
            <ArrowLeft aria-hidden="true" className="size-4" />
          </Link>
          <label className="flex min-w-0 max-w-80 flex-1 basis-20 items-center gap-2 rounded-lg px-2 py-1.5 hover:bg-sand">
            <input
              aria-label="项目标题"
              value={titleDraft ?? project.title}
              maxLength={120}
              readOnly={!canMutate}
              onChange={(event) => setTitleDraft(event.target.value)}
              onBlur={() => void saveTitle()}
              onKeyDown={(event) => {
                if (event.key === "Enter" && !event.nativeEvent.isComposing) event.currentTarget.blur();
              }}
              className="w-full min-w-0 truncate bg-transparent text-[15px] font-semibold text-ink outline-none focus-visible:ring-1 focus-visible:ring-clay/65"
            />
            <Pencil aria-hidden="true" className="size-3 shrink-0 text-secondary" />
          </label>
          <span className="inline-flex shrink-0 rounded-full border border-workbench-border bg-workbench px-2.5 py-1 text-xs text-secondary">
            {THEME_PRESETS[project.theme]?.name ?? project.theme}
          </span>
          <ProjectStatus status={displayStatus} />
        </div>
        <div className="flex w-full shrink-0 items-center justify-end gap-2.5 min-[700px]:w-auto">
          {toolbarExtra}
          <ProjectActions
            projectId={projectId}
            title={project.title}
            snapshots={snapshots}
            current={currentSnapshot}
            locked={!canMutate || Boolean(arena)}
            dirty={Boolean(draftFiles)}
            onSwitch={switchVersion}
          />
        </div>
      </header>

      <div role="group" aria-label="工作台视图" className="flex shrink-0 gap-1 border-b border-workbench-border px-3 py-2 lg:hidden">
        <button type="button" aria-pressed={mobilePane === "chat"} onClick={() => setMobilePane("chat")} className="inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-sm text-secondary aria-pressed:bg-sand aria-pressed:text-ink">
          <MessageSquare aria-hidden="true" className="size-4" /> Chat
        </button>
        <button type="button" aria-pressed={mobilePane === "preview"} onClick={() => setMobilePane("preview")} className="inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-sm text-secondary aria-pressed:bg-sand aria-pressed:text-ink">
          <Eye aria-hidden="true" className="size-4" /> Preview
        </button>
      </div>

      <div className="grid min-h-0 flex-1 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
        <section aria-label="项目对话" className={`${mobilePane === "chat" ? "flex" : "hidden"} min-h-0 min-w-0 flex-col bg-surface lg:flex lg:border-r lg:border-workbench-border/75`}>
          <div className="flex shrink-0 items-center gap-2 px-4 pt-3 pb-1">
            <MessageSquare aria-hidden="true" className="size-4 text-clay-ink" />
            <h1 className="font-editorial text-xl leading-tight">团队协作</h1>
          </div>
          <AgentTimeline messages={[...details.messages, ...pendingMessages]} streamingState={streaming} raceState={liveRace} />
          <form
            {...attachments.dropZone}
            className="shrink-0 border-t border-workbench-border bg-workbench/70 p-3 sm:p-4"
            onSubmit={(event) => {
              event.preventDefault();
              if (raceMode && !selectedVisualContext) {
                void startRace(chatInput, attachments.images);
                return;
              }
              void runGeneration(chatInput, {
                ...(selectedVisualContext && { mode: "iterate", visualContext: selectedVisualContext }),
                ...(attachments.images.length > 0 && { referenceImages: attachments.images }),
              });
            }}
          >
            {visibleError && (
              <div role="alert" className="mb-2 flex items-start gap-2 rounded-md border border-danger-border bg-danger-wash px-3 py-2 text-xs leading-relaxed text-danger">
                <CircleAlert aria-hidden="true" className="size-4 shrink-0" />
                <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">{visibleError}</span>
                {syncRequired && (
                  <button type="button" onClick={() => void retrySync()} disabled={Boolean(activity)} className="shrink-0 underline underline-offset-2 disabled:opacity-50">
                    重试同步
                  </button>
                )}
              </div>
            )}
            <div className="studio-composer overflow-hidden rounded-2xl border border-workbench-border bg-surface">
              {selectedVisualContext && (
                <div className="px-3 pt-2.5">
                  <div aria-label="目标元素上下文" className="inline-flex max-w-full items-center gap-1.5 rounded-full border border-clay/25 bg-clay-wash py-1 pr-1 pl-2 text-xs text-clay-ink">
                    <MousePointerClick aria-hidden="true" className="size-3.5 shrink-0" />
                    <span
                      title={selectedVisualContext.selector}
                      className="min-w-0 truncate"
                    >
                      已选中 <code>{`<${selectedVisualContext.tagName}>`}</code>
                      <code className="ml-1 text-clay-ink">{selectedVisualContext.selector.split(" > ").at(-1)}</code>
                      {selectedVisualContext.text && ` “${selectedVisualContext.text}”`}
                    </span>
                    <button
                      type="button"
                      aria-label="移除目标元素"
                      onClick={() => setSelectedVisualContext(null)}
                      className="shrink-0 rounded p-0.5 hover:bg-clay/10"
                    >
                      <X aria-hidden="true" className="size-3.5" />
                    </button>
                  </div>
                </div>
              )}
              <ReferenceImageDrafts attachments={attachments} disabled={!canMutate || Boolean(arena)} />
              <textarea
                ref={chatComposer}
                aria-label="给团队的消息"
                value={chatInput}
                onChange={(event) => setChatInput(event.target.value)}
                onPaste={attachments.onPaste}
                onKeyDown={(event) => {
                  if (event.key === "Enter" && (event.ctrlKey || event.metaKey) && !event.nativeEvent.isComposing) {
                    event.preventDefault();
                    event.currentTarget.form?.requestSubmit();
                  }
                }}
                rows={2}
                maxLength={4000}
                placeholder={version ? "告诉团队接下来要修改什么…" : "描述你想构建的网页…"}
                className="block max-h-32 min-h-[4.5rem] w-full resize-y bg-transparent px-3 py-2.5 text-sm leading-6 text-ink outline-none placeholder:text-secondary"
              />
              <div className="flex min-h-11 items-center justify-end gap-2 border-t border-workbench-border/80 bg-workbench/60 px-2.5 py-1.5">
                <div className="mr-auto flex items-center gap-1.5">
                  <ReferenceImageButton attachments={attachments} disabled={!canMutate || Boolean(arena)} />
                  <button type="button" aria-pressed={raceMode} disabled={!canMutate || Boolean(arena || selectedVisualContext)}
                    title="双方案并行生成对比" onClick={() => setRaceMode(!raceMode)}
                    className="studio-press inline-flex min-h-8 items-center gap-1.5 rounded-lg border border-workbench-border px-2 text-xs text-secondary hover:bg-sand aria-pressed:border-clay/30 aria-pressed:bg-clay-wash aria-pressed:text-clay-ink disabled:opacity-45">
                    <Swords aria-hidden="true" className="size-3.5" /> Race
                  </button>
                </div>
                {activity === "running" ? (
                  <button type="button" onClick={stopGeneration} className="inline-flex items-center gap-1.5 rounded-md border border-clay/25 bg-clay-wash px-2.5 py-1.5 text-xs font-medium text-clay-ink hover:bg-clay/15">
                    <Square aria-hidden="true" className="size-3 fill-current" /> 停止生成
                  </button>
                ) : busy ? (
                  <span role="status" className="inline-flex items-center gap-2 px-1 text-xs text-secondary">
                    <LoaderCircle aria-hidden="true" className="size-3.5 motion-safe:animate-spin" />
                    {activity === "stopping" ? "正在停止…" : activity === "syncing" ? "正在同步…" : "团队生成中…"}
                  </span>
                ) : (
                  <button type="submit" disabled={!chatInput.trim() || !canMutate || Boolean(arena) || attachments.processing} className="studio-press inline-flex min-h-8 items-center gap-1.5 rounded-[9px] bg-ink px-3 py-1.5 text-xs font-semibold text-workbench motion-safe:transition hover:bg-ink-hover disabled:cursor-not-allowed disabled:opacity-40">
                    <ArrowUp aria-hidden="true" className="size-3.5" /> 发送
                  </button>
                )}
              </div>
            </div>
          </form>
        </section>

        <section aria-label="项目预览" className={`${mobilePane === "preview" ? "block" : "hidden"} min-h-0 min-w-0 lg:block`}>
          <div className="relative size-full">
            {arena ? (
              <RaceArena candidates={arena.candidates} canAdopt={canMutate} adopting={adopting}
                error={arena.error || (syncRequired ? commandError : undefined)} onAdopt={(candidate) => void adoptCandidate(candidate)} onDiscard={discardRace} />
            ) : <WorkbenchPreviewPanel
              files={files}
              previousFiles={draftFiles ? details.latestFiles : previousSnapshot?.files}
              diffBaseLabel={draftFiles ? "对比已保存版本" : previousSnapshot && `对比 v${previousSnapshot.version}`}
              readOnly={!canMutate}
              onChangeFile={editFile}
              onFixError={canMutate && version && !draftFiles ? fixPreviewError : undefined}
              visualEditor={{
                disabled: busy || Boolean(draftFiles) || syncRequired || Boolean(saving && saving !== "visual"),
                onSave: saveVisualEdit,
                onAddToChat: addElementToChat,
              }}
              previewPlaceholder={Object.keys(files).length === 0 ? (
                <div className="grid h-full place-items-center studio-dot-grid p-4">
                  <div className="flex flex-col items-center gap-3 text-center text-sm text-secondary">
                    <span className="grid size-11 place-items-center rounded-xl border border-workbench-border bg-surface text-clay-ink">
                      <Monitor aria-hidden="true" className="size-5" />
                    </span>
                    <p>{busy ? "生成的文件将在这里实时预览。" : "构建项目后，预览会在这里显示。"}</p>
                  </div>
                </div>
              ) : undefined}
              toolbarExtra={draftFiles && (
                <button
                  type="button"
                  disabled={!canMutate}
                  onClick={() => void saveFiles()}
                  className="inline-flex items-center gap-1.5 rounded-md border border-clay/25 bg-clay-wash px-2.5 py-1.5 text-xs font-medium text-clay-ink hover:bg-clay/15 disabled:opacity-60"
                >
                  <Save aria-hidden="true" className="size-3.5" /> {saving === "files" ? "正在保存" : "保存修改"}
                </button>
              )}
            />}
          </div>
        </section>
      </div>
    </main>
  );
}
