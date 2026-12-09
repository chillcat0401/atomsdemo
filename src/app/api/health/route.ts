import { getSupabaseAdmin } from "@/lib/supabase";

function redactHealthError(message: string): string {
  const sensitiveValues = [
    process.env.SUPABASE_SERVICE_ROLE_KEY,
    process.env.DEEPSEEK_API_KEY,
    process.env.NEXT_PUBLIC_SUPABASE_URL,
  ];

  for (const value of sensitiveValues) {
    const secret = value?.trim();
    if (secret) message = message.replaceAll(secret, "[redacted]");
  }

  return message
    .replace(/\b[a-z][a-z\d+.-]*:\/\/[^\s"'<>]+/gi, "[redacted URL]")
    .replace(/\bBearer\s+[^\s"',;]+/gi, "Bearer [redacted]")
    .replace(/\b(?:sb_secret_[\w-]+|eyJ[\w-]+\.[\w-]+\.[\w-]+)\b/g, "[redacted]")
    .replace(/[\r\n]+/g, " ");
}

export async function GET() {
  const env = {
    deepseek: Boolean(process.env.DEEPSEEK_API_KEY?.trim()),
    supabase: false,
  };
  let dbConnected = false;
  let error: string | undefined;

  try {
    const supabase = getSupabaseAdmin();
    env.supabase = true;
    const result = await supabase
      .from("projects")
      .select("id")
      .limit(1)
      .abortSignal(AbortSignal.timeout(5_000));

    if (result.error) throw new Error(result.error.message);
    dbConnected = true;
  } catch (cause) {
    const message = cause instanceof Error || typeof cause === "string"
      ? String(cause)
      : "Unknown Supabase error.";
    console.error("[api/health] Supabase check failed:", redactHealthError(message));
    error = env.supabase
      ? "Unable to query the Supabase projects table."
      : "Supabase configuration is missing or invalid.";
  }

  if (!error && !env.deepseek) {
    error = "DEEPSEEK_API_KEY is missing.";
  }

  const ok = env.deepseek && env.supabase && dbConnected;
  return Response.json(
    { ok, env, dbConnected, ...(error && { error }) },
    { status: ok ? 200 : 503, headers: { "Cache-Control": "no-store" } },
  );
}
