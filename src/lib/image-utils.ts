import type { ReferenceImage } from "@/types/atoms";

export const MAX_REFERENCE_IMAGES = 2;
export const REFERENCE_DATA_LIMIT = 1_500_000;
export const REFERENCE_THUMBNAIL_LIMIT = 80_000;

const imageTypes = ["image/png", "image/jpeg", "image/webp", "image/gif"];
export const REFERENCE_IMAGE_ACCEPT = imageTypes.join(",");
export type ReferenceThumbnail = Pick<ReferenceImage, "thumbnailUrl" | "name">;

export function isImageDataUrl(value: string): boolean {
  const separator = value.indexOf(",");
  const header = value.slice(0, separator);
  if (separator < 0 || !imageTypes.some((type) => header === `data:${type};base64`)) return false;
  const encoded = value.slice(separator + 1);
  return encoded.length % 4 === 0 && encoded === encoded.trim() && /^[A-Za-z0-9+/]+={0,2}$/.test(encoded);
}

export function referenceThumbnails(images: ReferenceImage[]): ReferenceThumbnail[] {
  return images.map(({ thumbnailUrl, name }) => ({ thumbnailUrl, ...(name && { name }) }));
}

export function isReferenceThumbnail(value: unknown): value is ReferenceThumbnail {
  if (!value || typeof value !== "object") return false;
  const { thumbnailUrl, name } = value as Partial<ReferenceThumbnail>;
  return typeof thumbnailUrl === "string" && thumbnailUrl.length <= REFERENCE_THUMBNAIL_LIMIT
    && isImageDataUrl(thumbnailUrl) && (name === undefined || typeof name === "string");
}

export function initialReferenceKey(projectId: string): string {
  return `atoms:init-images:${projectId}`;
}

export function readInitialReferenceImages(raw: string | null): ReferenceImage[] {
  if (!raw) return [];
  const images: unknown = JSON.parse(raw);
  if (!Array.isArray(images) || images.length > MAX_REFERENCE_IMAGES) throw new Error("无法读取首轮参考图。");

  return images.map((image: unknown) => {
    if (!isReferenceThumbnail(image) || !("dataUrl" in image) || typeof image.dataUrl !== "string"
      || image.dataUrl.length > REFERENCE_DATA_LIMIT || !isImageDataUrl(image.dataUrl)) {
      throw new Error("无法读取首轮参考图。");
    }
    return { dataUrl: image.dataUrl, thumbnailUrl: image.thumbnailUrl, name: image.name?.slice(0, 255) };
  });
}

function encodeJpeg(image: HTMLImageElement, maxEdge: number, quality: number, maxLength: number): string {
  const canvas = document.createElement("canvas");
  const context = canvas.getContext("2d");
  if (!context) throw new Error("当前浏览器无法处理参考图。");

  const longestEdge = Math.max(image.naturalWidth, image.naturalHeight);
  if (!longestEdge) throw new Error("无法读取图片尺寸。");

  for (const factor of [1, 0.8, 0.6, 0.4]) {
    const scale = Math.min(1, maxEdge / longestEdge) * factor;
    canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
    context.fillStyle = "#ffffff";
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(image, 0, 0, canvas.width, canvas.height);

    const result = canvas.toDataURL("image/jpeg", quality);
    if (result.startsWith("data:image/jpeg;base64,") && result.length <= maxLength) return result;
  }

  throw new Error("参考图压缩后仍过大，请换一张图片。");
}

export async function prepareReferenceImage(file: File): Promise<ReferenceImage> {
  if (!imageTypes.includes(file.type)) throw new Error("请选择 PNG、JPEG、WebP 或 GIF 图片。");
  if (file.size > 10 * 1024 * 1024) throw new Error("单张图片不能超过 10 MB。");

  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = url;
    await image.decode().catch(() => { throw new Error("无法读取这张图片，请检查文件是否损坏。"); });

    return {
      dataUrl: encodeJpeg(image, 1280, 0.82, REFERENCE_DATA_LIMIT),
      thumbnailUrl: encodeJpeg(image, 320, 0.65, REFERENCE_THUMBNAIL_LIMIT),
      ...(file.name && { name: file.name.slice(0, 255) }),
    };
  } finally {
    URL.revokeObjectURL(url);
  }
}
