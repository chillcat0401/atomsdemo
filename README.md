# Atoms Studio

从一句需求到一个可以运行、编辑和分享的网页。Atoms Studio 在一个 Editorial Craft 工作台里串起需求规划、代码生成、实时预览和多轮修改。

**在线体验地址** · 待填入 Vercel Production URL

## 可以体验什么

- **首页作品画廊** · 通过紧凑的主题菜单选取配色。精选示例与历史项目展示当前版本的真实网页缩略图，首页最多加载前 12 个项目的预览文件。
- **四角色协作** · Mike 拆解任务，Emma 定义产品需求，Bob 规划文件和交互，Alex 编写代码。角色输出与文件写入通过 SSE 实时展示。已完成的 Mike、Emma、Bob 步骤默认收为单行状态条，点击可展开原文和遥测。
- **Race Mode 双方案竞速** · 从首页或工作台发起。两个 Alex 并行生成，文件完成后立即流入各自的可交互预览。横向比较设计、耗时和 Token 用量，选中的方案才会写入版本历史。
- **执行遥测与版本 Diff** · Agent 消息展示实际模型、模型请求耗时、服务端报告的 Token 用量与自动续写状态。Code 面板可对比上一版快照，编辑草稿时则对比已保存版本。
- **预览与代码** · 在隔离的 iframe 内运行生成页面，支持桌面、平板和移动视口。可从 Code 面板直接编辑并保存文件。
- **点选编辑与视觉纠偏** · Visual Editor 即时调整元素文案和样式。Add to Chat 将 DOM 选择器和元素上下文带入下一轮。支持参考截图上传、粘贴及工作台拖拽。
- **错误修复与版本管理** · 预览运行时异常可交给 Alex 修复。每次保存生成快照，回滚只切换当前版本，可随时切回新版本。
- **分享与导出** · `/share/[id]` 独立运行当前版本；ZIP 包含可直接打开的入口、源码和 README。首页支持清理非示例项目。
- **开箱即用** · 「SaaS 订阅成本与 ROI 计算器」与「敏捷冲刺任务看板」各含两版快照和完整协作记录，打开首页即可体验。

## 架构

| 层 | 实现 |
| --- | --- |
| 工作台 | Next.js 16 App Router、React、TypeScript、Tailwind CSS |
| 生成 | DeepSeek Chat Completions 与 SSE。文本默认 `deepseek-chat`；有参考图时，Emma（首轮）、Bob、Alex 使用 `deepseek-flash`，Mike 仍走文本模型 |
| 竞速 | `/api/agent/race` 通过 SSE 独立传输两个候选。无图时 A 默认用 `deepseek-chat`，B 用 `deepseek-flash`；带图时两侧使用视觉模型，并保持不同设计取向。两侧共享活跃快照和项目级生成锁 |
| 运行 | 虚拟文件系统以文件路径组织源码。parse5 解析 HTML AST，内联本地 CSS 和 JS 后交给无 `allow-same-origin` 的 `iframe srcdoc`。`postMessage` 桥负责点选编辑和报错捕获 |
| 持久化 | Supabase Postgres 保存项目、对话和文件快照。运行时由服务端通过 `service_role` 访问。参考图只保存缩略图和文件名 |

## 本地启动

需要 Node.js 22 LTS、npm、Supabase 项目和 DeepSeek API Key。

1. 在当前目录执行 `npm ci`。
2. 打开 Supabase SQL Editor，执行 [`supabase/schema.sql`](supabase/schema.sql)。脚本会创建项目、对话、快照及其版本写入函数。
3. 执行 `cp .env.example .env.local`，填入项目配置。
4. 执行 `npm run dev`，打开终端显示的本地地址。首次读取项目列表时会自动初始化两个精选示例，无需手动导入。

| 环境变量 | 必需 | 用途 |
| --- | --- | --- |
| `DEEPSEEK_API_KEY` | 是 | DeepSeek API 密钥，仅供服务端使用 |
| `DEEPSEEK_BASE_URL` | 否 | 默认 `https://api.deepseek.com` |
| `DEEPSEEK_MODEL` | 否 | 文本模型，默认 `deepseek-chat` |
| `DEEPSEEK_VISION_MODEL` | 否 | 视觉模型，默认 `deepseek-flash` |
| `NEXT_PUBLIC_SUPABASE_URL` | 是 | Supabase 项目 API URL |
| `SUPABASE_SERVICE_ROLE_KEY` | 是 | 服务端数据访问密钥，仅供服务端使用 |

`.env.local` 已加入忽略规则。保持两个密钥为服务端环境变量，勿在客户端代码中引用。

## 部署到 Vercel

1. 在 Vercel 选择 **Add New → Project**，导入本仓库，根目录为包含 `package.json` 的目录。使用 **Next.js** Framework Preset，Node.js 选择 **22.x**。
2. 在部署前执行 Supabase 建表脚本，并在 Vercel 项目的 **Environment Variables** 中填入上表的必需项；如需覆盖模型或 API 地址，再填可选项。勾选 **Production**；需验证预览部署时，也配置 **Preview**。
3. 点击 **Deploy**。部署后访问 `/api/health`，确认 `ok` 和 `dbConnected` 为 `true`。健康检查验证数据库连通性和 DeepSeek 密钥是否配置，生成请求另行验证模型能否调用。
4. 打开首页确认示例加载；新建测试项目完成一次生成。切换一个示例版本后刷新其分享页，确认更新。验收后将 Production URL 填入本文开头。

Vercel 会使用 Next.js 默认构建配置。生成路由声明 60 秒执行上限，模型流式阶段使用 55 秒截止时间。参考图最多两张，每张模型图不超过 1,500,000 字符，缩略图不超过 80,000 字符。应用的 API 与分享链接使用部署站点自身的地址。[Vercel Git 部署](https://vercel.com/docs/git) · [环境变量](https://vercel.com/docs/environment-variables) · [函数限制](https://vercel.com/docs/functions/limitations)

本项目面向无登录演示。项目 ID 用于定位资源，公开分享无需登录；演示环境请使用可公开的样例和截图。

## 检查与评审

- **M8** · 打开默认位于 v2 的精选 Demo，进入 **Code → Diff**，查看 v2 对 v1 的逐行变动。新发起一轮生成可查看实际遥测，精选 Demo 中的样例遥测带有「示例」标识。
- **M9** · 在首页开启 **Race Mode** 并提交同一需求。等两个预览可交互后，比较方案并采用其中之一。采用后进入正式版本历史，刷新可恢复；待选方案保留在当前工作台会话中。
- **M10** · 查看首页标题揭示和画廊错峰入场，在工作台切换 Preview / Code 或打开版本历史，体验滑动指示器和原位浮层。开启系统的「减少动态效果」后，可直接使用相同控件，跳过 GSAP 入场动效。


```bash
npm run lint
npm run build
```

更详细的设计取舍、验收证据和扩展计划见 [《笔试说明》](docs/SUBMISSION_NOTES.md)。
