import type { ThemePresetId, VirtualFileMap } from "@/types/atoms";

type ThemePreset = {
  id: ThemePresetId;
  name: string;
  description: string;
  swatches: string[];
  promptHint: string;
};

export const THEME_PRESETS = {
  "minimal-modern": {
    id: "minimal-modern",
    name: "极简现代",
    description: "中性色、细线条与清晰的信息层级。",
    swatches: ["#FAFAF9", "#18181B", "#D4D4D8", "#6366F1"],
    promptHint: "使用中性背景、宽松留白和简洁字形，只用一种强调色标记主操作。",
  },
  "cyber-dark": {
    id: "cyber-dark",
    name: "赛博暗色",
    description: "墨色界面搭配高对比荧光强调色。",
    swatches: ["#09090B", "#171720", "#A78BFA", "#5EEAD4"],
    promptHint: "使用墨色表面、明亮的紫色和青色强调色，确保正文对比度充足。",
  },
  "warm-editorial": {
    id: "warm-editorial",
    name: "暖调编辑",
    description: "纸张质感、衬线标题与克制的陶土色。",
    swatches: ["#F8F1E7", "#2F2724", "#B65B42", "#DCC3A5"],
    promptHint: "以暖白背景、衬线标题和清晰的网格模拟独立杂志版式。",
  },
  "playful-saas": {
    id: "playful-saas",
    name: "活力 SaaS",
    description: "明亮的色块、圆润控件与轻快反馈。",
    swatches: ["#F4F2FF", "#252047", "#F9ACCC", "#7055F2"],
    promptHint: "使用浅紫背景、圆角和亮色点缀，给每次操作清晰简短的反馈。",
  },
} satisfies { [Id in ThemePresetId]: ThemePreset & { id: Id } };

export const STARTER_PROMPTS = [
  {
    title: "AI 个人财务仪表盘",
    prompt: "制作个人财务仪表盘，使用虚构的三个月收支数据。按月份与类别筛选，展示预算余额和趋势图，并根据超支类别生成可解释的节省建议。",
  },
  {
    title: "独立咖啡品牌官网与订购计算器",
    prompt: "设计一家独立烘焙品牌的网站，介绍三款单品豆。允许选择克重、研磨方式和配送频率，实时显示订购总价与配送摘要。",
  },
  {
    title: "敏捷团队任务看板",
    prompt: "为小团队制作待办、进行中和已完成三列看板，提供样例任务、成员与优先级筛选，支持新增任务和通过键盘操作移动任务。",
  },
  {
    title: "产品发布页与实时定价计算器",
    prompt: "为团队发布管理工具制作响应式上线页面。包含主要功能、月付和年付选择、席位数量滑块，以及实时更新的费用明细。",
  },
];

export const MOCK_PREVIEW_FILES: VirtualFileMap = {
  "index.html": {
    path: "index.html",
    language: "html",
    content: `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Relay — Launch planning</title>
  <link rel="stylesheet" href="./styles.css">
</head>
<body>
  <header class="masthead">
    <a class="brand" href="#top"><span class="mark" aria-hidden="true">↗</span> Relay</a>
    <a class="nav-link" href="#pricing">Pricing <span aria-hidden="true">↘</span></a>
  </header>
  <main class="layout" id="top">
    <section class="hero">
      <p class="eyebrow">RELEASE PLANNING FOR PRODUCT TEAMS</p>
      <h1>Launch together.</h1>
      <p class="lede">Give every release a shared home. Keep launch tasks, owners, and approvals in one place.</p>
      <ul class="features">
        <li>Shared release calendar</li>
        <li>Approval checklists</li>
        <li>Unlimited release projects</li>
      </ul>
    </section>
    <section class="pricing" id="pricing" aria-labelledby="plan-title">
      <div class="plan-heading">
        <h2 id="plan-title">Team plan</h2>
        <div class="billing" role="group" aria-label="Billing period">
          <button type="button" data-billing="monthly" aria-pressed="true">Monthly</button>
          <button type="button" data-billing="annual" aria-pressed="false">Yearly</button>
        </div>
      </div>
      <div class="total">
        <output id="price" aria-live="polite">$90</output><span> / month</span>
      </div>
      <p class="billing-note" id="billing-note">Billed monthly · $18 per seat</p>
      <div class="seat-label"><label for="seats">Team seats</label><output id="seat-count" for="seats">5 seats</output></div>
      <input type="range" id="seats" min="1" max="25" value="5">
      <div class="range-labels" aria-hidden="true"><span>1</span><span>25</span></div>
      <button class="cta" type="button" id="choose-plan">Choose team plan <span aria-hidden="true">↗</span></button>
      <p class="feedback" id="feedback" role="status"></p>
    </section>
  </main>
  <script src="./app.js"></script>
</body>
</html>`,
  },
  "styles.css": {
    path: "styles.css",
    language: "css",
    content: `:root {
  color-scheme: light;
  font-family: system-ui, sans-serif;
  color: #202920;
  background: #f3f4ec;
}
*, *::before, *::after { box-sizing: border-box; }
body { margin: 0; min-height: 100vh; }
a { color: inherit; text-decoration: none; }
button { font: inherit; cursor: pointer; }
.masthead {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 22px clamp(22px, 6vw, 88px);
  border-bottom: 1px solid #dbe0d4;
}
.brand { display: flex; align-items: center; gap: 10px; font-weight: 750; font-size: 21px; }
.mark { display: grid; place-items: center; background: #254d3a; color: #e5f0ce; width: 32px; height: 32px; border-radius: 9px; }
.nav-link { font-size: 14px; font-weight: 650; }
.layout {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 420px);
  align-items: center;
  gap: clamp(32px, 6vw, 90px);
  max-width: 1320px;
  margin: auto;
  padding: clamp(40px, 9vw, 120px) clamp(22px, 6vw, 88px);
}
.eyebrow { color: #38624b; font-size: 11px; font-weight: 750; letter-spacing: .13em; margin: 0 0 16px; }
h1 { font-family: Georgia, serif; font-weight: 500; font-size: clamp(54px, 8vw, 108px); line-height: .94; letter-spacing: -.075em; margin: 0; }
.lede { color: #48564a; font-size: 17px; line-height: 1.6; max-width: 34ch; margin: 24px 0; }
.features { display: grid; gap: 11px; padding: 0; list-style: none; font-size: 14px; }
.features li::before { content: "✓"; margin-right: 10px; color: #326445; font-weight: 700; }
.pricing { background: #fcfdf8; border: 1px solid #dbe0d4; border-radius: 24px; padding: clamp(20px, 4vw, 34px); box-shadow: 0 24px 60px #263d2710; }
.plan-heading, .seat-label, .range-labels { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: 8px; }
h2 { font-size: 19px; margin: 0; }
.billing { display: flex; gap: 2px; background: #edf0e7; padding: 4px; border-radius: 9px; }
.billing button { border: 0; background: transparent; border-radius: 6px; padding: 6px 10px; font-size: 12px; color: #3e5043; }
.billing button[aria-pressed="true"] { background: #fff; color: #26372b; box-shadow: 0 1px 4px #19281918; font-weight: 700; }
.total { margin-top: 26px; color: #526156; }
#price { color: #202920; font-size: 52px; line-height: 1; letter-spacing: -.07em; font-weight: 660; font-variant-numeric: tabular-nums; }
.billing-note { margin: 10px 0 26px; color: #526156; font-size: 13px; }
.seat-label { font-weight: 650; font-size: 14px; }
#seat-count { color: #38624b; }
input[type="range"] { width: 100%; margin: 12px 0 1px; accent-color: #254d3a; }
.range-labels { color: #526156; font-size: 12px; }
.cta { display: flex; justify-content: space-between; width: 100%; margin-top: 22px; padding: 13px 14px; border: 0; border-radius: 10px; background: #254d3a; color: white; font-weight: 650; }
.cta:hover { background: #1c3e2e; }
.feedback { color: #38624b; font-size: 13px; margin: 10px 0 0; }
.feedback:empty { display: none; }
:focus-visible { outline: 2px solid #38624b; outline-offset: 3px; }
@media (max-width: 700px) {
  .layout { grid-template-columns: 1fr; gap: 28px; }
}`,
  },
  "app.js": {
    path: "app.js",
    language: "javascript",
    content: `(() => {
  const seats = document.querySelector("#seats");
  const seatCount = document.querySelector("#seat-count");
  const price = document.querySelector("#price");
  const billingNote = document.querySelector("#billing-note");
  const feedback = document.querySelector("#feedback");
  const billingButtons = document.querySelectorAll("[data-billing]");
  const choosePlan = document.querySelector("#choose-plan");
  const dollars = new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 0
  });
  let annual = false;

  function render() {
    const quantity = Number(seats.value);
    const rate = annual ? 15 : 18;
    const total = rate * quantity;
    seatCount.textContent = quantity + (quantity === 1 ? " seat" : " seats");
    price.textContent = dollars.format(total);
    billingNote.textContent = annual
      ? dollars.format(total * 12) + " billed yearly · $15 per seat"
      : "Billed monthly · $18 per seat";
    feedback.textContent = "";
  }

  billingButtons.forEach((button) => {
    button.addEventListener("click", () => {
      annual = button.dataset.billing === "annual";
      billingButtons.forEach((option) => {
        option.setAttribute("aria-pressed", String(option === button));
      });
      render();
    });
  });
  seats.addEventListener("input", render);
  choosePlan.addEventListener("click", () => {
    feedback.textContent = seatCount.textContent + " selected · " + (annual ? "yearly" : "monthly") + " billing.";
  });
  render();
})();`,
  },
};
