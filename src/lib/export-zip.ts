import JSZip from "jszip";
import type { VirtualFileMap } from "@/types/atoms";
import { normalizeVirtualPath } from "@/lib/agent/file-parser";
import { buildPreviewDocument } from "@/lib/preview-bundler";

export async function exportProjectZip(projectTitle: string, version: number, files: VirtualFileMap) {
  const zip = new JSZip();
  const normalized: VirtualFileMap = Object.fromEntries(Object.values(files).map((file) => {
    const path = normalizeVirtualPath(file.path);
    if (!path) throw new Error("项目包含无效文件路径，无法导出。");
    return [path, { ...file, path }];
  }));

  for (const { path, content } of Object.values(normalized)) {
    zip.file(path, content);
  }

  // Export the same runnable HTML as preview, and keep the editable entry source alongside it.
  const entry = buildPreviewDocument(normalized, { enableBridge: false });
  let sourcePath: string | undefined;
  if (normalized["index.html"] && entry !== normalized["index.html"].content) {
    sourcePath = "index.source.html";
    for (let suffix = 2; Object.hasOwn(normalized, sourcePath); suffix++) {
      sourcePath = `index.source-${suffix}.html`;
    }
    zip.file(sourcePath, normalized["index.html"].content);
  }
  zip.file("index.html", entry);

  const instructions = [
    `# ${projectTitle.replace(/[\r\n]+/g, " ")}`,
    "",
    `导出版本：v${version}`,
    "",
    "解压后，直接用浏览器打开 `index.html` 即可运行。Tailwind CDN 和其他外部资源需要联网。",
    ...(sourcePath ? [`可编辑的原始 HTML 保存在 \`${sourcePath}\`，其余虚拟文件保留原目录。`] : []),
    "",
  ].join("\n");
  zip.file("README.md", normalized["README.md"]
    ? `${normalized["README.md"].content.trimEnd()}\n\n---\n\n${instructions}`
    : instructions);

  const blob = await zip.generateAsync({ type: "blob", compression: "DEFLATE" });
  const slug = Array.from(projectTitle.normalize("NFKC").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-+|-+$/g, ""))
    .slice(0, 72).join("").replace(/-+$/g, "") || "atoms-project";
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `${slug}-v${version}.zip`;
  document.body.append(link);
  try {
    link.click();
  } finally {
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 30_000);
  }
}
