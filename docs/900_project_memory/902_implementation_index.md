# 902 实现索引

最后更新：2026-07-17

记录项目中已经出现、后续可以复用的实现。

| 编号 | 名称 | 类型 | 位置 | 状态 | 说明 |
|------|------|------|------|------|------|
| IMP-001 | Extension Shell | 基础设施 | `public/manifest.json`, `src/background/`, `src/content/`, `src/popup/`, `vite.config.ts` | 已落地 | MV3 + Vite 多入口扩展骨架 |
| IMP-002 | Logger | 公共服务 | `src/logging/` | 已落地 | 统一日志接口和敏感字段脱敏 |
| IMP-003 | Page Bridge Capture | 基础设施 | `public/page-bridge.js`, `public/content-script.js`, `src/background/` | 已落地 | 页面上下文 `fetch / XHR` 观察与转发 |
| IMP-004 | IndexedDB Runtime Storage | 基础设施 | `src/storage/` | 已落地 | RawCapture / ParsedRecord / Job 分层存储 |
| IMP-005 | Auto Hover Controller | 页面交互控制 | `public/content-script.js` | 已落地 | 当前页可见职位自动补全、暂停、滚动和恢复逻辑 |
| IMP-006 | Popup Dashboard + Export Actions | UI / 交互 | `src/popup/`, `src/export/` | 已落地 | 用户态统计、职位预览、导出和清空操作 |
| IMP-007 | AI Analysis Runtime | 公共服务 | `src/analysis/`, `src/background/`, `src/storage/` | 已落地 | 求职画像、职位分析、技能统计和运行时 Provider 配置 |
| IMP-008 | Popup Tab Workspace | UI / 交互 | `src/popup/` | 已落地 | 获取数据 / AI 分析 / 设置 三页结构和可折叠职位预览 |
| IMP-009 | Resume Template Renderer | 模板渲染层 | `src/resume/templates.ts`, `src/resume/index.ts` | 已落地 | `ResumeDraft` / `ResumeViewModel` 与中文单页 HTML 模板解耦，支持后续扩展模板和 Playwright-ready HTML |
| IMP-010 | Workbench Scroll Shell | UI / 交互 | `src/workbench/components/`, `src/workbench/styles*.css` | 已落地 | 固定应用壳层，列表、检查器、编辑器和设置面板独立滚动；支持 960px 半屏 |
| IMP-011 | Modular Profile Compare Editor | UI / 交互 | `src/profile/`, `src/workbench/pages/ProfilePage.tsx` | 已落地 | 六模块自动状态、结构化项目字段、原始事实和 AI 结果并列确认 |
| IMP-012 | A4 Rich Text Resume Workspace | 编辑器 | `src/resume/document.ts`, `src/workbench/pages/ResumePage.tsx` | 已落地 | A4 Tiptap 工作稿、自动保存、恢复 AI 初稿、编辑后导出 |
| IMP-013 | Analysis Score Presenter | 公共 UI 工具 | `src/workbench/utils/score.ts` | 已落地 | 将 0–5 分分析结果统一换算并限制为 0–100% |
| IMP-014 | Workbench Toast | 公共 UI 组件 | `src/workbench/components/Toast.tsx` | 已落地 | 统一保存、润色、分析和连接测试的成功 / 警告 / 错误反馈 |
| IMP-015 | AI Provider Connection Test | 公共服务 | `src/analysis/index.ts`, `src/background/index.ts`, `src/workbench/services/runtime.ts` | 已落地 | 通过最小 Chat Completion 请求验证 OpenAI 兼容 Provider 配置 |
| IMP-016 | Official Capability Client | 服务集成 | `src/analysis/index.ts`, `src/resume/index.ts`, `src/shared/config/ai.ts` | 已落地 | 官方模式调用专用业务接口，不发送模型或系统 Prompt |

## 记录规则

以下情况必须登记：

- 可复用服务。
- 可复用工具函数。
- 可复用 UI 组件。
- 可复用 Adapter 模式。
- 可复用测试工具。
