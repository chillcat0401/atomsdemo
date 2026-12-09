"use client";

import { useEffect, useId, useRef, useState } from "react";
import { Atom, Check, ChevronDown, CircleAlert, FileCode2, LoaderCircle, MousePointer2 } from "lucide-react";
import type { RaceCandidate } from "@/components/preview/RaceArena";
import type { AgentRole, AgentTelemetry, MessageRecord } from "@/types/atoms";
import { ReferenceImageGallery } from "@/components/reference/ReferenceImageGallery";
import { isReferenceThumbnail, MAX_REFERENCE_IMAGES } from "@/lib/image-utils";
import { useStudioEntrance } from "@/components/ui/studio-motion";
import { MarkdownProse } from "./MarkdownProse";

const agents = {
  mike: { name: "Mike", role: "Team Leader", colors: "border-[#D8DEEA] bg-[#EDF0F6] text-[#465575]" },
  emma: { name: "Emma", role: "Product Manager", colors: "border-[#D7E3D2] bg-[#EDF3EA] text-[#3E604A]" },
  bob: { name: "Bob", role: "Architect", colors: "border-[#EFDFCA] bg-[#FAEFE0] text-[#7A4B20]" },
  alex: { name: "Alex", role: "Engineer", colors: "border-[#D0E3E9] bg-[#E9F3F6] text-[#285B6D]" },
} satisfies Record<AgentRole, { name: string; role: string; colors: string }>;

export type StreamingState = {
  agent: AgentRole;
  text: string;
  files: string[];
};

function FileWrites({ files }: { files: string[] }) {
  if (!files.length) return null;

  return (
    <ul aria-label="已写入文件" className="space-y-1.5">
      {files.map((path) => (
        <FileWrite key={path} path={path} />
      ))}
    </ul>
  );
}

function FileWrite({ path }: { path: string }) {
  const entry = useStudioEntrance<HTMLLIElement>();
  return (
    <li ref={entry} className="flex min-h-8 items-center gap-2.5 rounded-lg bg-workbench px-2.5 py-1.5 text-xs text-secondary">
      <FileCode2 aria-hidden="true" className="size-3.5 shrink-0 text-[#3C7180]" />
      <span className="min-w-0 flex-1 truncate font-mono" title={path}>{path}</span>
      <Check aria-label="已完成" className="size-3.5 shrink-0 text-[#426B4B]" />
    </li>
  );
}

function AgentHeader({ agent }: { agent: AgentRole }) {
  const { name, role, colors } = agents[agent];
  return (
    <div className="relative z-1 flex flex-wrap items-center gap-2.5 text-xs">
      <span aria-hidden="true" className={`grid size-8 shrink-0 place-items-center rounded-[10px] border font-mono text-[11px] font-semibold shadow-studio-rest ${colors}`}>
        {name[0]}
      </span>
      <span className="font-semibold text-ink">{name}</span>
      <span className="rounded-full border border-workbench-border/85 bg-workbench px-1.5 py-0.5 text-[10px] font-medium text-secondary">{role}</span>
    </div>
  );
}

const tokenFormat = new Intl.NumberFormat("en-US");

function TelemetryStrip({ value, compact }: { value: unknown; compact?: boolean }) {
  if (!value || typeof value !== "object") return null;
  const telemetry = value as Partial<AgentTelemetry>;
  if (typeof telemetry.model !== "string" || !telemetry.model
    || typeof telemetry.durationMs !== "number" || !Number.isFinite(telemetry.durationMs)
    || telemetry.durationMs < 0) return null;

  const tokens = (count: unknown) => (
    typeof count === "number" && Number.isSafeInteger(count) && count >= 0 ? tokenFormat.format(count) : "—"
  );
  const total = tokens(telemetry.totalTokens);
  const duration = telemetry.durationMs < 1_000
    ? `${Math.round(telemetry.durationMs)}ms`
    : `${(telemetry.durationMs / 1_000).toFixed(1)}s`;

  return (
    <span aria-label="执行遥测" className={`inline-flex items-center gap-x-2 gap-y-1 font-mono text-[11px] text-secondary ${compact ? "shrink-0 whitespace-nowrap" : "flex-wrap"}`}>
      {!compact && <span className="max-w-full truncate rounded-md border border-workbench-border bg-workbench px-1.5 py-0.5" title={telemetry.model}>
        {telemetry.model}
      </span>}
      <span title="模型请求及流式输出耗时">{duration}</span>
      {total !== "—" && (
        <span title={`输入 ${tokens(telemetry.promptTokens)} tok · 输出 ${tokens(telemetry.completionTokens)} tok`}>
          {total} tok
        </span>
      )}
      {!compact && telemetry.continued === true && <span className="rounded bg-clay-wash px-1.5 py-0.5 text-clay-ink">自动续写</span>}
      {!compact && telemetry.source === "demo" && <span className="text-secondary" title="精选示例的模拟遥测">示例</span>}
    </span>
  );
}

function PlanningStep({ message, title, agent }: { message: MessageRecord; title: string; agent: AgentRole }) {
  const [open, setOpen] = useState(false);
  const entry = useStudioEntrance<HTMLLIElement>();
  const id = useId();
  const { name, role, colors } = agents[agent];
  return (
    <li ref={entry} className="min-w-0">
      <button type="button" aria-expanded={open} aria-controls={id} onClick={() => setOpen(!open)}
        className="studio-press flex min-h-9 w-full items-center gap-2 rounded-lg px-2 text-left text-xs text-secondary hover:bg-sand">
        <span className={`grid size-5 shrink-0 place-items-center rounded-full ${colors}`}><Check aria-hidden="true" className="size-3" /></span>
        <span className="min-w-0 flex-1 truncate"><strong className="font-semibold text-ink">{name}</strong><span className="hidden min-[1400px]:inline"> · {role}</span> — {title}</span>
        <TelemetryStrip value={message.metadata.telemetry} compact />
        <ChevronDown aria-hidden="true" className={`size-3 shrink-0 transition-transform duration-180 motion-reduce:transition-none ${open ? "" : "-rotate-90"}`} />
      </button>
      <div id={id} className="studio-task-body" data-open={open} inert={!open}>
        <div>
          <div className="ml-[1.05rem] space-y-2.5 border-l border-workbench-border px-4 pt-1 pb-3">
            <MarkdownProse content={message.content} />
            <TelemetryStrip value={message.metadata.telemetry} />
          </div>
        </div>
      </div>
    </li>
  );
}

function StreamingStep({ state }: { state: StreamingState }) {
  const entry = useStudioEntrance<HTMLLIElement>();
  return (
    <li ref={entry} className="space-y-2">
      <AgentHeader agent={state.agent} />
      <div className="ml-[2.65rem] space-y-2">
        {state.agent === "alex" ? (
          <>
            <div role="status" className="flex items-center gap-2 text-sm text-[#285B6D]">
              <LoaderCircle aria-hidden="true" className="size-4 motion-safe:animate-spin" /> Alex 正在编写代码
            </div>
            <FileWrites files={state.files} />
          </>
        ) : state.text ? <MarkdownProse content={state.text} /> : (
          <span className="inline-flex items-center gap-1.5 text-xs text-secondary">
            <LoaderCircle aria-hidden="true" className="size-3.5 motion-safe:animate-spin" /> 正在整理…
          </span>
        )}
      </div>
    </li>
  );
}

type RaceState = { candidates: RaceCandidate[]; error?: string };

function RaceNotice({ text }: { text: string }) {
  const entry = useStudioEntrance<HTMLParagraphElement>();
  return <p ref={entry} className="text-xs leading-relaxed text-secondary">{text}</p>;
}

function LiveRaceStep({ state }: { state: RaceState }) {
  const entry = useStudioEntrance<HTMLLIElement>();
  const settled = state.candidates.length === 2 && state.candidates.every((candidate) => candidate.result || candidate.error);
  const notice = settled
    ? state.candidates.some((candidate) => candidate.result)
      ? "竞速完成，请在右侧体验对比后点击「采用方案」保存版本。"
      : "竞速已结束，没有可采用的方案。"
    : state.error ? "竞速已中断。" : "正在并行调度双方案竞速，完成后可在右侧并排对比并采用。";

  return (
    <li ref={entry} className="space-y-2">
      <AgentHeader agent="mike" />
      <section aria-label="双方案并行竞速" className="rounded-xl border border-workbench-border bg-workbench px-3 py-2.5 sm:ml-[2.65rem]">
        <h3 className="mb-1 text-sm font-semibold text-ink">双方案并行竞速</h3>
        <div role="status">
          <RaceNotice key={notice} text={notice} />
          <ul className="mt-2 divide-y divide-workbench-border">
            {(["A", "B"] as const).map((id) => {
              const candidate = state.candidates.find((item) => item.id === id);
              const error = candidate?.error ?? (!candidate ? state.error : undefined);
              const telemetry = candidate?.result?.telemetry;
              const files = candidate?.writtenPaths.join(", ");
              return (
                <li key={id} className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5 py-1.5 text-xs">
                  <span className="shrink-0 font-medium text-ink">方案 {id}</span>
                  {candidate && <span className="min-w-0 break-all font-mono text-[11px] text-secondary">{candidate.model}</span>}
                  <span className={`min-w-0 text-secondary [overflow-wrap:anywhere] ${error ? "basis-full text-danger" : ""}`}>
                    {error ? `失败：${error}` : telemetry ? "已完成" : files ? `正在编写 ${files}` : "等待中"}
                  </span>
                  {telemetry && <TelemetryStrip value={telemetry} compact />}
                </li>
              );
            })}
          </ul>
          {state.error && state.candidates.length > 0 && <p className="mt-1 text-xs text-danger">{state.error}</p>}
        </div>
      </section>
    </li>
  );
}

function TimelineMessage({ message }: { message: MessageRecord }) {
  if (message.kind === "error") {
    return (
      <li className="flex items-start gap-2 rounded-lg border border-danger-border bg-danger-wash px-3 py-2.5 text-sm leading-relaxed text-danger">
        <CircleAlert aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
        <p className="min-w-0 whitespace-pre-wrap [overflow-wrap:anywhere]">{message.content}</p>
      </li>
    );
  }

  if (message.role === "user") {
    const storedImages = message.metadata?.referenceImages;
    const images = Array.isArray(storedImages) ? storedImages.slice(0, MAX_REFERENCE_IMAGES).filter(isReferenceThumbnail) : [];
    const target = message.metadata?.visualContext;
    const tagName = target && typeof target === "object" && "tagName" in target && typeof target.tagName === "string"
      ? target.tagName : null;
    return (
      <li className="flex justify-end">
        <div className="max-w-[92%] rounded-xl rounded-tr-sm border border-workbench-border bg-canvas px-3 py-2.5 text-sm leading-relaxed text-ink">
          <span className="mb-1 block text-[11px] font-medium text-clay-ink">你</span>
          {tagName && (
            <span className="mb-1.5 inline-flex items-center gap-1 rounded border border-clay/25 bg-clay-wash px-1.5 py-0.5 text-[11px] text-clay-ink">
              <MousePointer2 aria-hidden="true" className="size-3" /> 定位元素: <code>{`<${tagName}>`}</code>
            </span>
          )}
          <p className="whitespace-pre-wrap [overflow-wrap:anywhere]">{message.content}</p>
          {images.length > 0 && <ReferenceImageGallery images={images} />}
        </div>
      </li>
    );
  }

  const metadataFiles = message.metadata?.files;
  const writtenFiles = message.kind === "code_summary" && Array.isArray(metadataFiles)
    ? [...new Set(metadataFiles.filter((path): path is string => typeof path === "string"))]
    : [];
  const cardTitle = {
    plan: message.agent_name === "emma" ? "产品需求 · PRD" : "执行计划",
    architecture: "技术架构",
    code_summary: "实现摘要",
    text: null,
  }[message.kind];

  if (message.agent_name && message.agent_name !== "alex") {
    return <PlanningStep agent={message.agent_name} message={message}
      title={message.metadata.mode === "race" ? "竞速汇总" : cardTitle ?? "执行记录"} />;
  }

  return (
    <li className="relative space-y-2.5 before:absolute before:top-8 before:bottom-0 before:left-4 before:w-px before:bg-workbench-border">
      {message.agent_name && <AgentHeader agent={message.agent_name} />}
      <div className={message.agent_name ? "ml-[2.65rem] space-y-2" : "space-y-2"}>
        {writtenFiles.length > 0 && <FileWrites files={writtenFiles} />}
        {cardTitle && <p className="text-[11px] font-semibold tracking-wide text-secondary">{cardTitle}</p>}
        <MarkdownProse content={message.content} />
        {message.role === "agent" && <TelemetryStrip value={message.metadata?.telemetry} />}
      </div>
    </li>
  );
}

export function AgentTimeline({
  messages,
  streamingState,
  raceState,
}: {
  messages: MessageRecord[];
  streamingState: StreamingState | null;
  raceState?: RaceState | null;
}) {
  const scrollArea = useRef<HTMLDivElement>(null);
  const content = useRef<HTMLDivElement>(null);
  const follow = useRef(true);

  useEffect(() => {
    const viewport = scrollArea.current;
    const panel = content.current;
    if (!viewport || !panel) return;

    const scrollToEnd = () => {
      if (follow.current && viewport.clientHeight) viewport.scrollTop = viewport.scrollHeight;
    };
    const observer = new ResizeObserver(scrollToEnd);
    observer.observe(panel);
    observer.observe(viewport);
    scrollToEnd();
    return () => observer.disconnect();
  }, []);

  return (
    <div
      ref={scrollArea}
      aria-label="协作时间线"
      tabIndex={0}
      onScroll={(event) => {
        const viewport = event.currentTarget;
        if (viewport.clientHeight) {
          follow.current = viewport.scrollHeight - viewport.scrollTop - viewport.clientHeight < 64;
        }
      }}
      className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 py-4 focus-visible:outline-1 focus-visible:outline-inset focus-visible:outline-clay sm:px-4"
    >
      <div ref={content}>
        {!messages.length && !streamingState && !raceState ? (
          <div className="mx-auto flex max-w-56 flex-col items-center gap-2 py-12 text-center text-sm text-secondary">
            <Atom aria-hidden="true" className="size-7 text-clay-ink" />
            <p>团队准备就绪，发送需求即可开始。</p>
          </div>
        ) : (
          <ol className="space-y-2.5">
            {messages.map((message) => <TimelineMessage key={message.id} message={message} />)}
            {streamingState && <StreamingStep key={streamingState.agent} state={streamingState} />}
            {raceState && <LiveRaceStep state={raceState} />}
          </ol>
        )}
      </div>
    </div>
  );
}
