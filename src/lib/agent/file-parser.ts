import type { VirtualFile } from "@/types/atoms";

export const VIRTUAL_FILE_LANGUAGES = ["html", "css", "javascript", "json", "markdown"] as const;

export function normalizeVirtualPath(value: string): string | undefined {
  const path = value.trim().replace(/^(?:\.\/|\/)+/, "");
  if (/[\\:%?#]/.test(path) || Array.from(path).some((char) => char.charCodeAt(0) < 32)) return;
  if (path.split("/").some((part) => !part || part === "." || part === "..")) return;
  return path;
}

function readFileAttributes(tag: string): Omit<VirtualFile, "content"> | null {
  const attributes = new Map(
    Array.from(tag.matchAll(/\b(path|language)\s*=\s*(?:"([^"]*)"|'([^']*)')/gi),
      ([, key, doubleQuoted, singleQuoted]) => [key.toLowerCase(), doubleQuoted ?? singleQuoted]),
  );
  const path = normalizeVirtualPath(attributes.get("path") ?? "");
  const language = VIRTUAL_FILE_LANGUAGES.find((value) => value === attributes.get("language")?.toLowerCase());
  return path && language ? { path, language } : null;
}

// Only remove the newline used to separate the protocol tags from the file.
function unwrapBlock(value: string): string {
  return value.replace(/^\r?\n/, "").replace(/\r?\n$/, "");
}

export class StreamingFileParser {
  private buffer = "";
  private scanFrom = 0;
  private block: { type: "file"; file: Omit<VirtualFile, "content"> | null } | { type: "summary" } | null = null;
  private files = new Map<string, VirtualFile>();
  private summary = "";

  get hasUnclosedFile(): boolean {
    if (this.block) return this.block.type === "file";
    // The next file's opening tag can itself be split at the response limit.
    return /^<(?:f|fi|fil|file(?:\s[^>]*)?)$/i.test(this.buffer);
  }

  push(chunk: string): VirtualFile[] {
    this.buffer += chunk;
    const closed: VirtualFile[] = [];

    while (this.buffer) {
      if (!this.block) {
        const opening = /<(file\b[^>]*|summary\s*)>/i.exec(this.buffer);
        if (!opening) {
          // Keep any opener that may still be split across incoming chunks.
          const partial = this.buffer.lastIndexOf("<");
          this.buffer = partial === -1 ? "" : this.buffer.slice(partial);
          break;
        }

        this.block = /^file\b/i.test(opening[1])
          ? { type: "file", file: readFileAttributes(opening[0]) }
          : { type: "summary" };
        this.buffer = this.buffer.slice(opening.index + opening[0].length);
        this.scanFrom = 0;
      }

      const closing = this.block.type === "file" ? /<\/file>/gi : /<\/summary>/gi;
      closing.lastIndex = this.scanFrom;
      const match = closing.exec(this.buffer);
      if (!match) {
        const tagLength = this.block.type === "file" ? 7 : 10;
        this.scanFrom = Math.max(0, this.buffer.length - tagLength + 1);
        break;
      }

      const content = this.buffer.slice(0, match.index);
      if (this.block.type === "summary") {
        this.summary = content.trim();
      } else if (this.block.file) {
        const file = { ...this.block.file, content: unwrapBlock(content) };
        this.files.set(file.path, file);
        closed.push(file);
      }

      this.buffer = this.buffer.slice(closing.lastIndex);
      this.block = null;
    }

    return closed;
  }

  finish(): { files: VirtualFile[]; summary: string } {
    return { files: [...this.files.values()], summary: this.summary };
  }
}
