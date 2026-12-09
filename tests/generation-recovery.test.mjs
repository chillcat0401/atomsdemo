import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { test } from "node:test";
import { createClient } from "@supabase/supabase-js";
import ts from "typescript";

const require = createRequire(import.meta.url);

function loadModule(path, imports = {}) {
  const source = readFileSync(new URL(path, import.meta.url), "utf8");
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  });
  const target = { exports: {} };
  const resolve = (name) => Object.hasOwn(imports, name) ? imports[name] : require(name);
  new Function("require", "module", "exports", outputText)(resolve, target, target.exports);
  return target.exports;
}

test("SSE skips heartbeats and comments, including split chunks and interleaved fields", async (t) => {
  const { streamAgentRun, streamRaceRun } = loadModule("../src/lib/sse-client.ts");
  const done = { type: "done", projectId: "project-1" };
  const encode = new TextEncoder();
  const fetch = t.mock.method(globalThis, "fetch", async () => new Response(new ReadableStream({
    start(controller) {
      for (const chunk of [": connected\n\n: keep-", "alive\r\n\r\n: {not JSON}\n",
        `data: ${JSON.stringify(done)}\r\n: optional comment\r\n\r\n: keep-alive\n\n`]) {
        controller.enqueue(encode.encode(chunk));
      }
      controller.close();
    },
  })));
  for (const run of [streamAgentRun, streamRaceRun]) {
    const received = [];
    await run({ projectId: done.projectId, prompt: "test" }, { onEvent: (event) => received.push(event) });
    assert.deepEqual(received, [done]);
  }
  assert.equal(fetch.mock.callCount(), 2);
});

const now = Date.parse("2026-12-09T12:00:00.000Z");
const timestamp = (ageMs) => new Date(now - ageMs).toISOString();

function database(projects) {
  const rows = new Map(Object.entries(projects).map(([id, { ageMs, status = "generating" }]) =>
    [id, { id, status, updated_at: timestamp(ageMs), is_demo: false, current_snapshot_id: null }]));
  const patches = [];
  let beforePatch;
  const client = createClient("https://test.example", "test-key", {
    auth: { persistSession: false, autoRefreshToken: false },
    global: {
      fetch: async (input, init) => {
        const url = new URL(input);
        if (!url.pathname.endsWith("/projects")) return Response.json([]);
        const query = url.searchParams;
        const id = query.get("id");
        const status = query.get("status");
        const updatedAt = query.get("updated_at");
        const or = query.get("or");
        if (init.method === "PATCH") {
          patches.push(query);
          beforePatch?.();
          beforePatch = undefined;
        }
        const matches = [...rows.values()].filter((row) => {
          if (id?.startsWith("eq.") && row.id !== id.slice(3)) return false;
          if (id?.startsWith("in.") && !id.slice(4, -1).split(",").includes(row.id)) return false;
          if (status && status !== `eq.${row.status}`) return false;
          if (updatedAt && !(row.updated_at < updatedAt.slice(3))) return false;
          if (or) {
            const match = /^\(status\.neq\.generating,and\(status\.eq\.generating,updated_at\.lt\.(.+)\)\)$/.exec(or);
            assert.ok(match, `Unexpected claim condition: ${or}`);
            if (row.status === "generating" && !(row.updated_at < match[1])) return false;
          }
          return true;
        });
        if (init.method === "PATCH") {
          const patch = JSON.parse(init.body);
          for (const row of matches) Object.assign(row, patch, { updated_at: timestamp(0) });
        }
        return Response.json(matches);
      },
    },
  });
  const db = loadModule("../src/lib/db.ts", {
    "server-only": {},
    "@/lib/supabase": { getSupabaseAdmin: () => client },
  });
  return {
    db, rows, patches,
    beforeNextPatch: (callback) => { beforePatch = callback; },
  };
}

test("claim reclaims only stale generating leases and refreshes the timestamp", async (t) => {
  t.mock.method(Date, "now", () => now);
  const { db, rows } = database({
    stale: { ageMs: 75_001 }, boundary: { ageMs: 75_000 },
    fresh: { ageMs: 74_999 }, idle: { ageMs: 1, status: "idle" },
  });
  assert.equal(db.STALE_GENERATION_MS, 75_000);
  assert.equal(await db.claimProjectGeneration("boundary"), false);
  assert.equal(await db.claimProjectGeneration("fresh"), false);
  assert.equal(await db.claimProjectGeneration("idle"), true);
  assert.equal(await db.claimProjectGeneration("stale"), true);
  assert.equal(rows.get("stale").updated_at, timestamp(0));
  assert.equal(await db.claimProjectGeneration("stale"), false);
});

test("detail and list reads repair stale leases and preserve current runs", async (t) => {
  t.mock.method(Date, "now", () => now);
  const { db, rows, patches, beforeNextPatch } = database({
    detail: { ageMs: 75_001 }, listed: { ageMs: 85_000 },
    fresh: { ageMs: 75_000 }, reclaimed: { ageMs: 80_000 },
  });
  assert.equal((await db.getProjectWithDetails("detail")).project.status, "error");
  assert.equal(rows.get("detail").status, "error");

  beforeNextPatch(() => { rows.get("reclaimed").updated_at = timestamp(0); });
  const list = new Map((await db.listProjects()).map((project) => [project.id, project]));
  assert.equal(list.get("listed").status, "error");
  assert.equal(list.get("fresh").status, "generating");
  assert.equal(list.get("reclaimed").status, "generating");
  assert.equal(list.get("reclaimed").updated_at, timestamp(0));
  assert.equal(rows.get("reclaimed").status, "generating");
  for (const patch of patches) {
    assert.equal(patch.get("status"), "eq.generating");
    assert.equal(patch.get("updated_at"), `lt.${timestamp(75_000)}`);
  }
});

test("SSE flushes a first frame, emits a 4s heartbeat and stops on cancellation", async (t) => {
  t.mock.timers.enable({ apis: ["setInterval"] });
  const { createAgentSseResponse } = loadModule("../src/lib/agent/sse-response.ts");
  const request = new AbortController();
  let workSignal;
  const response = createAgentSseResponse(request.signal, (_send, signal) => {
    workSignal = signal;
    return new Promise((resolve) => signal.addEventListener("abort", resolve, { once: true }));
  });
  const reader = response.body.getReader();
  const decode = new TextDecoder();
  assert.equal(response.headers.get("X-Accel-Buffering"), "no");
  assert.equal(decode.decode((await reader.read()).value), ": connected\n\n");
  t.mock.timers.tick(4_000);
  assert.equal(decode.decode((await reader.read()).value), ": keep-alive\n\n");
  await reader.cancel();
  assert.equal(workSignal.aborted, true);
  t.mock.timers.tick(8_000);
  assert.equal((await reader.read()).done, true);
});
