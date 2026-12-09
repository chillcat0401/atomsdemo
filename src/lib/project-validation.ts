import { z } from "zod";
import { normalizeVirtualPath, VIRTUAL_FILE_LANGUAGES } from "@/lib/agent/file-parser";
import { THEME_PRESETS } from "@/lib/templates";

export const themeSchema = z.enum(Object.keys(THEME_PRESETS) as (keyof typeof THEME_PRESETS)[]);
export const promptSchema = z.string().trim().min(1).max(4000);
export const titleSchema = z.string().trim().min(1).max(120);
export const projectIdSchema = z.uuid();

const pathSchema = z.string().refine((path) => normalizeVirtualPath(path) === path);

export const filesSchema = z.record(pathSchema, z.object({
  path: pathSchema,
  content: z.string(),
  language: z.enum(VIRTUAL_FILE_LANGUAGES),
})).refine((files) => Object.entries(files).every(([path, file]) => path === file.path), {
  message: "Each file path must match its key.",
});

export async function parseRequestBody<T>(request: Request, schema: z.ZodType<T>) {
  const body: unknown = await request.json().catch(() => undefined);
  return schema.safeParse(body);
}

export function requestError(message: string, status: number) {
  return Response.json({ error: message }, { status });
}
