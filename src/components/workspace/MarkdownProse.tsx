import type { ReactNode } from "react";

type Block =
  | { kind: "heading"; level: 2 | 3; text: string }
  | { kind: "paragraph"; text: string }
  | { kind: "ordered" | "unordered"; items: string[]; start?: number };

function readBlocks(content: string): Block[] {
  const blocks: Block[] = [];
  let current: Block | undefined;

  for (const source of content.split(/\r?\n/)) {
    const line = source.trim();
    if (!line) {
      current = undefined;
      continue;
    }

    const heading = /^(##|###)\s+(.+)$/.exec(line);
    if (heading) {
      blocks.push({ kind: "heading", level: heading[1].length === 2 ? 2 : 3, text: heading[2] });
      current = undefined;
      continue;
    }

    const unordered = /^[-*]\s+(.+)$/.exec(line);
    const ordered = /^(\d{1,9})\.\s+(.+)$/.exec(line);
    if (unordered || ordered) {
      const kind = unordered ? "unordered" : "ordered";
      if (current?.kind !== kind) {
        current = { kind, items: [], start: ordered ? Number(ordered[1]) : undefined };
        blocks.push(current);
      }
      current.items.push(unordered ? unordered[1] : ordered![2]);
      continue;
    }

    if (current?.kind === "paragraph") current.text += "\n" + line;
    else {
      current = { kind: "paragraph", text: line };
      blocks.push(current);
    }
  }

  return blocks;
}

function inline(text: string, allowBold = true): ReactNode[] {
  const parts: ReactNode[] = [];
  const pattern = allowBold ? /`([^`\n]+)`|\*\*(.+?)\*\*/g : /`([^`\n]+)`/g;
  let offset = 0;
  for (const match of text.matchAll(pattern)) {
    const start = match.index;
    if (start > offset) parts.push(text.slice(offset, start));
    parts.push(match[1] !== undefined
      ? <code key={start} className="rounded bg-sand px-1 py-0.5 font-mono text-[0.86em] text-ink">{match[1]}</code>
      : <strong key={start} className="font-semibold text-ink">{inline(match[2], false)}</strong>);
    offset = start + match[0].length;
  }
  if (offset < text.length) parts.push(text.slice(offset));
  return parts;
}

export function MarkdownProse({ content, className = "" }: { content: string; className?: string }) {
  return (
    <div className={`space-y-2.5 text-sm leading-[1.75] text-secondary [overflow-wrap:anywhere] ${className}`}>
      {readBlocks(content).map((block, index) => {
        if (block.kind === "heading") {
          const Heading = block.level === 2 ? "h2" : "h3";
          return (
            <Heading key={index} className={`font-editorial leading-tight tracking-tight text-ink ${block.level === 2 ? "text-xl" : "text-lg"}`}>
              {inline(block.text)}
            </Heading>
          );
        }
        if (block.kind === "paragraph") {
          return <p key={index} className="whitespace-pre-line">{inline(block.text)}</p>;
        }

        const List = block.kind === "ordered" ? "ol" : "ul";
        return (
          <List
            key={index}
            start={block.start}
            className={`space-y-1.5 pl-5 marker:text-clay-ink ${block.kind === "ordered" ? "list-decimal" : "list-disc"}`}
          >
            {block.items.map((item, itemIndex) => <li key={itemIndex}>{inline(item)}</li>)}
          </List>
        );
      })}
    </div>
  );
}
