# Atoms Studio

说一句想法，让一支 AI 虚拟团队帮你完成需求拆解、架构设计、写代码、实时预览和在线分享。

- **在线体验地址**：[待填入 Vercel 线上地址](https://atomsdemo-livid.vercel.app/)
- **详细设计思路与工程取舍**：见 [笔试说明](docs/SUBMISSION_NOTES.md)

## 核心体验

- **四角色协作流水线**：Mike（统筹）→ Emma（PRD）→ Bob（架构）→ Alex（编码），通过 SSE 实时推送进度与文件写入；已完成的规划步骤自动折叠为带耗时与 Token 的单行状态条，保持界面清爽。
- **Race Mode 双方案竞速**：同时调用 `deepseek-chat` 与 `deepseek-flash` 并行生成两套不同风格的可交互网页，在右侧左右并排实操对比，满意哪套一键采用为正式版本。
- **Visual Editor + Add to Chat**：直接在预览区点选任意元素改文案、颜色、字号和圆角并保存成新版本；复杂改动一键「Add to Chat」，把精确 DOM 上下文带给 AI 定点重构。
- **看图改 UI（多模态纠偏）**：支持上传、拖拽或 `Cmd/Ctrl + V` 粘贴截图，后端自动切到 `deepseek-flash` 视觉模型对照截图调整页面，缩略图持久化保留。
- **报错自愈、版本 Diff 与可观测**：预览运行时报错可一键交给 Alex 修复；Code 面板支持逐行 Diff 对比上一版变动；每个 Agent 步骤展示真实的模型、耗时与 Token 消耗。
- **完整交付闭环**：首页预置 2 个精选示例（含真实网页微缩预览与 `v1/v2` 历史），支持版本无损回滚、`/share/[id]` 独立运行分享页、ZIP 源码一键导出与项目删除。

## 技术架构

| 模块 | 实现方案 |
| --- | --- |
| **前端与工作台** | Next.js 16 (App Router) + React + TypeScript + Tailwind CSS + GSAP |
| **模型与多模态路由** | DeepSeek API (SSE 流式)：纯文本默认 `deepseek-chat`，携带参考图自动路由 `deepseek-flash`；支持 8K 截断自动续写与格式容错恢复 |
| **双方案竞速** | `/api/agent/race` 并行流式调度，双独立解析器与双隔离预览 iframe，选中后落库快照 |
| **预览与编辑沙箱** | 虚拟文件系统 + `parse5` HTML AST 拼装 + 无 `allow-same-origin` 隔离 `iframe srcdoc` + `postMessage` 双向通信桥 |
| **数据持久化** | Supabase Postgres 存储项目、对话、遥测与多版本文件快照（服务端 `service_role` 访问，参考图仅存轻量缩略图） |

## 本地快速启动

环境要求：Node.js 22 LTS、npm、Supabase 项目、DeepSeek API Key。

1. 安装依赖：
   ```bash
   npm ci
   ```
2. 初始化数据库：打开 Supabase 控制台的 **SQL Editor**，复制并执行 [`supabase/schema.sql`](supabase/schema.sql)。
3. 配置环境变量：
   ```bash
   cp .env.example .env.local
   ```
   按需填入以下字段：

   | 变量名 | 必需 | 说明 |
   | --- | --- | --- |
   | `DEEPSEEK_API_KEY` | 是 | DeepSeek API 密钥（仅服务端使用） |
   | `DEEPSEEK_BASE_URL` | 否 | 默认 `https://api.deepseek.com` |
   | `DEEPSEEK_MODEL` | 否 | 文本模型，默认 `deepseek-chat` |
   | `DEEPSEEK_VISION_MODEL` | 否 | 视觉模型，默认 `deepseek-flash` |
   | `NEXT_PUBLIC_SUPABASE_URL` | 是 | Supabase 项目根地址（如 `https://xxx.supabase.co`，勿带 `/rest/v1`） |
   | `SUPABASE_SERVICE_ROLE_KEY` | 是 | Supabase 服务端密钥（仅服务端使用） |

4. 启动开发服务：
   ```bash
   npm run dev
   ```
   首次打开首页会自动初始化 2 个精选示例，无需手动导入数据。

## 部署到 Vercel

1. 在 Vercel 导入本仓库（Framework 选 **Next.js**，Node.js 版本选 **22.x**）。
2. 确保已在 Supabase 执行过 `supabase/schema.sql`，并在 Vercel 的 **Environment Variables** 中填入上表变量（勾选 Production）。
3. 点击部署；上线后访问 `/api/health`，确认返回 `{"ok": true, "dbConnected": true}` 即部署成功。

> 本项目为免登录公开演示版，请勿在公开环境中上传敏感信息或隐私截图。

## 常用检查

```bash
npm run lint
npm run build
```
