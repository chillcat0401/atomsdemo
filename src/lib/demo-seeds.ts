import "server-only";

import { getSupabaseAdmin } from "@/lib/supabase";
import type { AgentRole, AgentTelemetry, MessageRecord, ThemePresetId, VirtualFileMap } from "@/types/atoms";

type SeedMessage = Pick<MessageRecord, "role" | "agent_name" | "kind" | "content" | "metadata">;

type DemoSeed = {
  id: string;
  title: string;
  prompt: string;
  theme: ThemePresetId;
  versions: [{ summary: string; files: VirtualFileMap }, { summary: string; files: VirtualFileMap }];
  messages: SeedMessage[];
};

const sourceFiles = ["index.html", "styles.css", "app.js"];

function files(markup: string, styles: string, script: string): VirtualFileMap {
  return {
    "index.html": { path: "index.html", language: "html", content: markup },
    "styles.css": { path: "styles.css", language: "css", content: styles },
    "app.js": { path: "app.js", language: "javascript", content: script },
  };
}

function roiDemo(includeRoi: boolean) {
  return files(`<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width,initial-scale=1">
  <title>Ledger · Subscription planner</title>
  <link rel="stylesheet" href="styles.css">
</head>
<body>
<header><strong><span class="logo" aria-hidden="true">◒</span> Ledger</strong><span>Subscription planner</span></header>
<main>
  <div class="intro">
    <p class="eyebrow">PLANNING TOOL</p>
    <h1>Make every seat<br>count.</h1>
    <p>Compare billing options and turn your team size into a clear annual budget.</p>
  </div>
  <div class="workspace">
    <section class="sheet" aria-labelledby="setup">
      <h2 id="setup">Plan settings</h2>
      <div class="field"><label for="seats">Team seats</label><output id="seat-count" for="seats">12</output></div>
      <input id="seats" type="range" min="1" max="100" value="12">
      <div class="range-markers"><span>1 seat</span><span>100 seats</span></div>
      <p class="field-title" id="billing-label">Billing cycle</p>
      <div class="billing" role="group" aria-labelledby="billing-label">
        <button type="button" data-cycle="monthly" aria-pressed="false">Monthly</button>
        <button type="button" data-cycle="annual" aria-pressed="true">Annual</button>
      </div>
      <button type="button" id="choose">Select this plan <span aria-hidden="true">↗</span></button>
      <p class="feedback" id="feedback" role="status"></p>
    </section>
    <div class="results">
      <section class="estimate" aria-labelledby="estimate-title">
        <h2 id="estimate-title">Your estimate</h2>
        <p class="price"><output id="cost" aria-live="polite"></output> <span>/ month</span></p>
        <p id="cycle-detail"></p>
        <dl><div><dt>12-month cost</dt><dd id="annual-cost"></dd></div><div><dt>Annual billing saves</dt><dd id="savings"></dd></div></dl>
      </section>
      ${includeRoi ? `<section class="sheet roi" aria-labelledby="roi-title">
        <h2 id="roi-title">Estimated payback</h2>
        <label for="time-saved">Hours saved per seat / month</label>
        <input id="time-saved" type="number" min="0" max="100" value="2">
        <p><output id="payback" aria-live="polite"></output><span id="payback-detail"></span></p>
      </section>` : ""}
    </div>
  </div>
</main>
<script src="app.js"></script>
</body>
</html>`, `
:root { font-family: system-ui, sans-serif; color: #24362d; background: #f7f6ee; color-scheme: light; }
* { box-sizing: border-box; }
body { margin: 0; }
header { display:flex; justify-content:space-between; align-items:center; padding:1rem clamp(1rem,6vw,5rem); border-bottom:1px solid #d9ded2; font-size:.83rem; }
header strong { font-size:1.15rem; }
.logo { color:#32694d; margin-right:.35rem; }
main { max-width:62rem; margin:auto; padding:clamp(2rem,7vw,5rem) 1rem; }
.intro { margin:0 0 2rem; }
.eyebrow { color:#38634d; font-size:.68rem; font-weight:750; letter-spacing:.18em; }
main h1 { margin:.25rem 0 .65rem; font: clamp(3rem,8vw,6rem)/.86 Georgia,serif; letter-spacing:-.07em; }
.intro > p:last-child, .range-markers { color:#526052; }
.workspace { display:grid; grid-template-columns: .92fr 1.08fr; gap:1rem; align-items:start; }
.sheet, .estimate { border:1px solid #d9ded2; padding:clamp(1rem,4vw,1.6rem); border-radius:1rem; }
.sheet { background:#fffef9; }
.sheet h2, .estimate h2 { font-size:1.05rem; margin:0 0 1.2rem; }
.field, .range-markers, dl div { display:flex; justify-content:space-between; gap:1rem; }
.field { margin-bottom:.55rem; font-weight:650; }
input[type=range] { width:100%; accent-color:#35674a; }
.range-markers { font-size:.75rem; }
.field-title { margin:1.2rem 0 .5rem; font-size:.86rem; font-weight:650; }
.billing { display:flex; gap:.35rem; padding:.25rem; border-radius:.7rem; background:#edf1e8; }
button { font:inherit; cursor:pointer; }
.billing button { flex:1; padding:.55rem; border:0; border-radius:.5rem; background:transparent; color:#35463b; }
.billing button[aria-pressed=true] { background:#fff; color:#203c2b; box-shadow:0 1px 4px #21382b1a; }
#choose { display:flex; justify-content:space-between; width:100%; margin-top:1.15rem; padding:.7rem .85rem; border:0; border-radius:.6rem; background:#29553d; color:white; font-weight:650; }
#choose:hover { background:#203e30; }
.feedback { margin:.65rem 0 0; font-size:.78rem; color:#32694d; }
.feedback:empty { display:none; }
.results { display:grid; gap:1rem; }
.estimate { color:#edf1e9; background:#20382c; border-color:#20382c; }
.estimate h2 { color:#c9dacd; margin-bottom:.8rem; }
.price { margin:0; line-height:1; }
.price output { font-size:clamp(2.6rem,8vw,4.2rem); font-weight:650; letter-spacing:-.07em; }
.price span, #cycle-detail { color:#c9dacd; font-size:.8rem; }
dl { margin:1rem 0 0; font-size:.86rem; }
dl div { padding:.65rem 0; border-top:1px solid #496155; }
dd { margin:0; font-weight:650; }
.roi h2 { margin-bottom:.7rem; }
.roi label { font-size:.82rem; }
.roi input { display:block; width:100%; max-width:8rem; margin:.35rem 0 .6rem; padding:.4rem; color:inherit; border:1px solid #c2cfc3; border-radius:.4rem; font:inherit; }
.roi output { font-weight:750; } #payback-detail { display:block; margin-top:.25rem; color:#526052; font-size:.75rem; }
:focus-visible { outline:2px solid #60896c; outline-offset:2px; }
@media (max-width: 620px) { .workspace { grid-template-columns:1fr; } }
`, `(() => {
  const byId = (id) => document.getElementById(id);
  const seats = byId("seats");
  const billing = [...document.querySelectorAll("[data-cycle]")];
  const hours = byId("time-saved");
  const money = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });
  let cycle = "annual";

  function render() {
    const count = Number(seats.value);
    const monthly = count * (cycle === "annual" ? 15 : 18);
    byId("seat-count").textContent = count;
    byId("cost").textContent = money.format(monthly);
    byId("annual-cost").textContent = money.format(monthly * 12);
    byId("savings").textContent = money.format(count * 3 * 12);
    byId("cycle-detail").textContent = cycle === "annual" ? "$15 per seat · billed yearly" : "$18 per seat · billed monthly";
    byId("feedback").textContent = "";
    if (hours) {
      const benefit = count * Math.min(100, Math.max(0, Number(hours.value))) * 45;
      const upfront = cycle === "annual" ? monthly * 12 : monthly;
      byId("payback").textContent = benefit ? (upfront / benefit).toFixed(1) + " months to recover the first payment" : "Enter time saved to estimate payback";
      byId("payback-detail").textContent = money.format(benefit) + " estimated monthly benefit at $45/hour.";
    }
  }

  billing.forEach((button) => button.addEventListener("click", () => {
    cycle = button.dataset.cycle;
    billing.forEach((option) => option.setAttribute("aria-pressed", String(option === button)));
    render();
  }));
  seats.addEventListener("input", render);
  hours?.addEventListener("input", render);
  byId("choose").addEventListener("click", () => {
    byId("feedback").textContent = seats.value + " seats selected · " + cycle + " billing.";
  });
  render();
})();`);
}

function kanbanDemo(includeSearch: boolean) {
  return files(`<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width,initial-scale=1">
  <title>Kanban Studio · Sprint board</title>
  <link rel="stylesheet" href="styles.css">
</head>
<body>
<header><strong><span aria-hidden="true">▥</span> Kanban Studio</strong><span>PRODUCT SPRINT</span></header>
<main>
  <section class="hero">
    <div><h1>Sprint board</h1><p>Prioritize the work, move it forward, and track what shipped.</p></div>
    <div class="metric">
      <label for="progress">Sprint progress <output id="progress-label"></output></label>
      <progress id="progress" value="0" max="100"></progress>
    </div>
  </section>
  <section class="controls" aria-label="Board controls">
    <form id="new-task">
      <label for="task-title">New task</label>
      <input id="task-title" maxlength="65" required placeholder="Task title">
      <select id="task-priority" aria-label="New task priority">
        <option value="normal">Normal</option><option value="high">High</option><option value="low">Low</option>
      </select>
      <button type="submit" class="primary">+ Add task</button>
    </form>
    <div class="filters">
      <label>Priority <select id="priority"><option value="">All priorities</option><option value="high">High</option><option value="normal">Normal</option><option value="low">Low</option></select></label>
      ${includeSearch ? `<label class="search">Search <input id="search" type="search" placeholder="Find a task"></label>
      <button id="clear-done" type="button">Clear completed</button>` : ""}
    </div>
  </section>
  <p id="notice" role="status" class="notice"></p>
  <div id="board" class="board"></div>
</main>
<script src="app.js"></script>
</body>
</html>`, `
:root { color-scheme:dark; font-family:system-ui,sans-serif; color:#e9eef2; background:#10151c; }
* { box-sizing:border-box; }
body { margin:0; }
header { display:flex; align-items:center; justify-content:space-between; padding:1rem clamp(1rem,5vw,4rem); border-bottom:1px solid #2c3745; }
header strong { font-size:1rem; } header strong span { color:#7ce3d1; margin-right:.4rem; }
header > span { color:#a5b4c2; font-size:.65rem; letter-spacing:.14em; }
main { max-width:78rem; margin:auto; padding:2rem clamp(.85rem,4vw,3rem); }
.hero { display:flex; flex-wrap:wrap; justify-content:space-between; align-items:end; gap:1rem; margin-bottom:1.45rem; }
.hero h1 { margin:0; font-size:clamp(2.1rem,5vw,3.65rem); letter-spacing:-.065em; line-height:1; }
.hero p { color:#aebac8; margin:.65rem 0 0; }
.metric { min-width:12rem; padding:.75rem .85rem; border:1px solid #344454; border-radius:.75rem; background:#18212b; }
.metric label { display:flex; justify-content:space-between; gap:1rem; font-size:.8rem; }
progress { width:100%; accent-color:#7ce3d1; margin-top:.4rem; }
.controls { display:grid; gap:.75rem; border:1px solid #2d3b48; border-radius:.8rem; background:#151d26; padding:.75rem; }
form, .filters { display:flex; flex-wrap:wrap; align-items:center; gap:.5rem; }
form label, .filters label { font-size:.8rem; color:#b8c6d2; }
input, select, button { padding:.5rem .65rem; border:1px solid #435264; border-radius:.45rem; font:inherit; font-size:.82rem; }
input, select { background:#111a24; color:#eef4f7; }
#task-title, .search input { min-width:0; max-width:100%; }
button { cursor:pointer; color:#e9eef2; background:#202d3a; }
button:hover { background:#2c3e4e; }
button.primary { color:#112c28; background:#7ce3d1; border-color:#7ce3d1; font-weight:700; }
button.primary:hover { background:#a5eddf; }
button:disabled { opacity:.55; cursor:default; }
.notice { color:#91d5c6; font-size:.78rem; } .notice:empty { display:none; }
.board { display:grid; grid-template-columns:repeat(3,minmax(0,1fr)); gap:.75rem; margin-top:.9rem; }
.lane { border:1px solid #303f4e; border-radius:.8rem; background:#151e28; padding:.65rem; min-height:11rem; }
.lane h2 { display:flex; align-items:center; justify-content:space-between; margin:.15rem 0 .7rem; font-size:.94rem; }
.lane h2 span { color:#a8bccb; font: .78rem ui-monospace,monospace; }
.task { border:1px solid #354453; border-radius:.55rem; padding:.65rem; margin-bottom:.5rem; background:#1c2833; }
.task h3 { margin:.2rem 0 .55rem; font-size:.87rem; overflow-wrap:anywhere; }
.task .tag { display:inline-block; font-size:.67rem; border-radius:1rem; padding:.18rem .38rem; background:#2a3c4c; color:#c4d5e2; text-transform:capitalize; }
.task [data-priority=high] { color:#ffd7ac; background:#583a2d; }
.task [data-priority=low] { color:#a8e3d6; background:#244339; }
.task label { display:block; font-size:.69rem; color:#a8bccb; }
.task select { display:block; width:100%; margin-top:.2rem; }
.empty { color:#a2b0be; font-size:.8rem; }
:focus-visible { outline:2px solid #7ce3d1; outline-offset:2px; }
@media (max-width:680px) { .board { grid-template-columns:1fr; } .hero { align-items:start; } }
`, `(() => {
  const stages = ["Todo", "In Progress", "Done"];
  const byId = (id) => document.getElementById(id);
  const search = byId("search");
  const priority = byId("priority");
  const clear = byId("clear-done");
  let tasks = [
    { title: "Audit onboarding friction", stage: "Todo", priority: "high" },
    { title: "Write empty-state copy", stage: "Todo", priority: "normal" },
    { title: "Prototype the reports panel", stage: "In Progress", priority: "high" },
    { title: "Review mobile navigation", stage: "In Progress", priority: "normal" },
    { title: "Publish sprint goals", stage: "Done", priority: "low" },
    { title: "Collect customer notes", stage: "Done", priority: "normal" }
  ];

  function node(tag, text, className) {
    const element = document.createElement(tag);
    if (text) element.textContent = text;
    if (className) element.className = className;
    return element;
  }

  function render() {
    const board = byId("board");
    board.replaceChildren();
    const query = search?.value.trim().toLowerCase() || "";
    const matching = tasks.filter((task) =>
      (!priority.value || task.priority === priority.value) && task.title.toLowerCase().includes(query)
    );
    const finished = tasks.filter((task) => task.stage === "Done").length;
    const percent = tasks.length ? Math.round(finished / tasks.length * 100) : 0;
    byId("progress").value = percent;
    byId("progress-label").textContent = percent + "%";
    if (clear) clear.disabled = finished === 0;

    stages.forEach((stage) => {
      const lane = node("section", "", "lane");
      const entries = matching.filter((task) => task.stage === stage);
      const heading = node("h2", stage);
      heading.append(node("span", String(entries.length)));
      lane.append(heading);
      entries.forEach((task) => {
        const card = node("article", "", "task");
        const tag = node("span", task.priority, "tag");
        tag.dataset.priority = task.priority;
        const label = node("label", "Move to");
        const select = node("select");
        select.setAttribute("aria-label", "Status for " + task.title);
        stages.forEach((status) => {
          const option = node("option", status);
          option.selected = task.stage === status;
          select.append(option);
        });
        select.addEventListener("change", () => {
          task.stage = select.value;
          byId("notice").textContent = task.title + " moved to " + task.stage + ".";
          render();
        });
        label.append(select);
        card.append(tag, node("h3", task.title), label);
        lane.append(card);
      });
      if (!entries.length) lane.append(node("p", "No matching tasks", "empty"));
      board.append(lane);
    });
  }

  byId("new-task").addEventListener("submit", (event) => {
    event.preventDefault();
    const input = byId("task-title");
    const title = input.value.trim();
    if (!title) return;
    tasks.push({ title, stage: "Todo", priority: byId("task-priority").value });
    byId("notice").textContent = title + " added to Todo.";
    input.value = "";
    render();
  });
  priority.addEventListener("change", render);
  search?.addEventListener("input", render);
  clear?.addEventListener("click", () => {
    const before = tasks.length;
    tasks = tasks.filter((task) => task.stage !== "Done");
    byId("notice").textContent = (before - tasks.length) + " completed tasks cleared.";
    render();
  });
  render();
})();`);
}

const demoUsage = {
  mike: { durationMs: 720, promptTokens: 286, completionTokens: 128 },
  emma: { durationMs: 1_510, promptTokens: 438, completionTokens: 278 },
  bob: { durationMs: 1_280, promptTokens: 684, completionTokens: 235 },
  alex: { durationMs: 4_860, promptTokens: 1_420, completionTokens: 2_560 },
} satisfies Record<AgentRole, Pick<AgentTelemetry, "durationMs" | "promptTokens" | "completionTokens">>;

function thread(prompt: string, content: [string, string, string, string], iteration: [string, string, string, string]): SeedMessage[] {
  const messages: SeedMessage[] = [
    { role: "user", agent_name: null, kind: "text", content: prompt, metadata: {} },
    { role: "agent", agent_name: "mike", kind: "plan", content: content[0], metadata: {} },
    { role: "agent", agent_name: "emma", kind: "plan", content: content[1], metadata: {} },
    { role: "agent", agent_name: "bob", kind: "architecture", content: content[2], metadata: {} },
    { role: "agent", agent_name: "alex", kind: "code_summary", content: content[3], metadata: { files: sourceFiles } },
    { role: "user", agent_name: null, kind: "text", content: iteration[0], metadata: {} },
    { role: "agent", agent_name: "mike", kind: "plan", content: iteration[1], metadata: {} },
    { role: "agent", agent_name: "bob", kind: "architecture", content: iteration[2], metadata: {} },
    { role: "agent", agent_name: "alex", kind: "code_summary", content: iteration[3], metadata: { files: sourceFiles } },
  ];
  return messages.map((message, index) => {
    if (!message.agent_name) return message;
    const sample = demoUsage[message.agent_name];
    const promptTokens = sample.promptTokens + (index > 5 ? 2_400 : 0) + prompt.length;
    const completionTokens = sample.completionTokens + message.content.length;
    const telemetry: AgentTelemetry = {
      source: "demo",
      model: "deepseek-chat",
      durationMs: sample.durationMs + index * 32,
      promptTokens,
      completionTokens,
      totalTokens: promptTokens + completionTokens,
    };
    return { ...message, metadata: { ...message.metadata, telemetry } };
  });
}

const roiPrompt = "制作一个 SaaS 订阅规划工具，按席位数和计费周期计算预算，清晰对比年付节省并提供选定反馈。";
const kanbanPrompt = "制作一块暗色敏捷冲刺看板，支持新增任务、跨列流转和优先级筛选，实时显示冲刺完成率。";

const demos: DemoSeed[] = [
  {
    id: "5b854ec2-372d-42e8-8c63-fad0ed601000",
    title: "SaaS 订阅成本与 ROI 计算器",
    prompt: roiPrompt,
    theme: "minimal-modern",
    versions: [
      { summary: "实现席位、月付／年付及费用对比", files: roiDemo(false) },
      { summary: "新增 ROI 回收周期测算卡片", files: roiDemo(true) },
    ],
    messages: thread(roiPrompt, [
      "先实现预算闭环。Emma 定义输入与结果，Bob 拆分金额计算，Alex 交付可操作的规划页面。",
      "## 订阅规划\n- 可调整 1–100 个席位。\n- 月付和年付切换后立即对比费用。\n- 选定方案时确认席位数与周期。",
      "席位数和周期保存在内存；月付每席 $18，年付等效每席 $15。结果区统一展示月均、12 个月成本和年付节省。",
      "v1 已实现席位滑块、账单周期、费用对比和方案选定反馈。",
    ], [
      "加上 ROI 回收周期，说明收益是怎么估算出来的。",
      "在保留原计费方式的前提下，增加可调整的每席节省工时与首笔付款回收周期。",
      "以每小时 $45 估算月度收益。回收周期 = 首笔付款 ÷ 月度收益；收益为零时显示输入提示。",
      "v2 新增回收周期卡片。席位数、周期和节省工时变化后，收益和回收周期实时重算。",
    ]),
  },
  {
    id: "5b854ec2-372d-42e8-8c63-fad0ed602000",
    title: "敏捷冲刺任务看板（Kanban Studio）",
    prompt: kanbanPrompt,
    theme: "cyber-dark",
    versions: [
      { summary: "实现三列任务流转、优先级筛选与完成率", files: kanbanDemo(false) },
      { summary: "新增任务搜索与一键清空已完成", files: kanbanDemo(true) },
    ],
    messages: thread(kanbanPrompt, [
      "从任务创建到交付组成可操作的冲刺流程。Emma 明确三列规则，Bob 设计状态模型，Alex 实装交互。",
      "## 冲刺看板\n- 新增带优先级的任务。\n- 在 Todo、In Progress、Done 间移动。\n- 按优先级筛选，随任务状态更新总体进度。",
      "使用内存任务数组。每条任务包含标题、状态、优先级；完成率基于全部任务，独立于当前筛选。",
      "v1 已交付三列暗色看板、任务创建、移动、优先级筛选和实时完成率。",
    ], [
      "任务多了以后需要标题搜索，也想一键清空已完成的条目。",
      "搜索与优先级筛选叠加。清空仅影响 Done 列，并立即更新进度。",
      "搜索标题使用大小写不敏感的匹配；清空按状态筛选任务数组，无已完成任务时禁用按钮。",
      "v2 已加入实时搜索、清空完成项、结果反馈和总进度重算。",
    ]),
  },
];

function seedId(base: string, offset: number): string {
  return base.slice(0, -2) + offset.toString(16).padStart(2, "0");
}

export async function backfillDemoTelemetry(
  db: ReturnType<typeof getSupabaseAdmin>,
  projectId: string,
  messages: MessageRecord[],
): Promise<MessageRecord[]> {
  const demo = demos.find(({ id }) => id === projectId);
  if (!demo) return messages;

  const seeded = new Map(demo.messages.map((message, index) => [
    seedId(projectId, index + 1), message.metadata.telemetry,
  ]));
  return Promise.all(messages.map(async (message) => {
    const telemetry = seeded.get(message.id);
    if (!telemetry || message.metadata.telemetry) return message;

    const metadata = { ...message.metadata, telemetry };
    const { error } = await db.from("messages").update({ metadata })
      .eq("id", message.id).eq("project_id", projectId).is("metadata->telemetry", null);
    if (error) {
      // A legacy demo remains readable even if optional sample telemetry could not be persisted.
      console.error("[demo] Unable to backfill sample telemetry:", error.code);
    }
    return { ...message, metadata };
  }));
}

async function seedDemo(db: ReturnType<typeof getSupabaseAdmin>, demo: DemoSeed) {
  // Fixed row IDs and conflict-ignoring writes make retries and overlapping requests safe.
  // The initial generating status prevents editing an unfinished demo.
  const project = await db.from("projects").upsert({
    id: demo.id, title: demo.title, prompt: demo.prompt, theme: demo.theme, is_demo: true, status: "generating",
  }, { onConflict: "id", ignoreDuplicates: true });
  if (project.error) throw project.error;

  const startedAt = Date.now() - demo.messages.length * 60_000;
  const messages = await db.from("messages").upsert(demo.messages.map((message, index) => ({
    ...message,
    id: seedId(demo.id, index + 1),
    project_id: demo.id,
    created_at: new Date(startedAt + index * 60_000).toISOString(),
  })), { onConflict: "id", ignoreDuplicates: true });
  if (messages.error) throw messages.error;

  const snapshots = await db.from("snapshots").upsert(demo.versions.map((version, index) => ({
    ...version,
    id: seedId(demo.id, 32 + index),
    project_id: demo.id,
    version: index + 1,
    created_at: new Date(startedAt + (index === 0 ? 4 : 8) * 60_000).toISOString(),
  })), { onConflict: "id", ignoreDuplicates: true });
  if (snapshots.error) throw snapshots.error;

  const publish = await db.from("projects")
    .update({ status: "ready", current_snapshot_id: seedId(demo.id, 33) })
    .eq("id", demo.id)
    .eq("is_demo", true)
    .eq("status", "generating")
    .is("current_snapshot_id", null);
  if (publish.error) throw publish.error;
}

export async function ensureDemoProjects() {
  const db = getSupabaseAdmin();
  const { data, error } = await db.from("projects")
    .select("id,current_snapshot_id")
    .eq("is_demo", true)
    .in("id", demos.map(({ id }) => id));
  if (error) throw error;

  const published = new Set(data.filter((demo) => demo.current_snapshot_id !== null).map(({ id }) => id));
  await Promise.all(demos.filter(({ id }) => !published.has(id)).map((demo) => seedDemo(db, demo)));
}
