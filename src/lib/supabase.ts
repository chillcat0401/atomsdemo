import "server-only";

import { createClient } from "@supabase/supabase-js";
import type { MessageRecord, ProjectRecord, SnapshotRecord, VirtualFileMap } from "@/types/atoms";

type Table<Row, RequiredKeys extends keyof Row> = {
  Row: Row;
  Insert: Pick<Row, RequiredKeys> & Partial<Omit<Row, RequiredKeys>>;
  Update: Partial<Row>;
  Relationships: [];
};

type Database = {
  public: {
    Tables: {
      projects: Table<ProjectRecord, "title" | "prompt">;
      messages: Table<MessageRecord, "project_id" | "role" | "content">;
      snapshots: Table<SnapshotRecord, "project_id" | "version" | "files">;
    };
    Views: Record<never, never>;
    Functions: {
      create_project_snapshot: {
        Args: { p_project_id: string; p_summary: string; p_files: VirtualFileMap };
        Returns: SnapshotRecord[];
      };
    };
  };
};

export function getSupabaseAdmin() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();

  if (!url || !key) {
    throw new Error("NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are required.");
  }

  let parsedUrl: URL;
  try {
    parsedUrl = new URL(url);
  } catch {
    throw new Error("NEXT_PUBLIC_SUPABASE_URL must be an HTTP(S) URL.");
  }

  if (!["http:", "https:"].includes(parsedUrl.protocol)) {
    throw new Error("NEXT_PUBLIC_SUPABASE_URL must be an HTTP(S) URL.");
  }

  return createClient<Database>(url, key, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
}
