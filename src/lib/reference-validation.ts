import { z } from "zod";
import { isImageDataUrl, MAX_REFERENCE_IMAGES, REFERENCE_DATA_LIMIT, REFERENCE_THUMBNAIL_LIMIT } from "./image-utils";

export const referenceImagesSchema = z.array(z.strictObject({
    dataUrl: z.string().max(REFERENCE_DATA_LIMIT).refine(isImageDataUrl, "Invalid image data URL."),
    thumbnailUrl: z.string().max(REFERENCE_THUMBNAIL_LIMIT).refine(isImageDataUrl, "Invalid thumbnail data URL."),
    name: z.string().max(255).optional(),
  })).max(MAX_REFERENCE_IMAGES).optional();
