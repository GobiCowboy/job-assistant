# 104 技术选型

最后更新：2026-07-03

## 技术选型表

| 模块 | 选择 | 原因 | 状态 |
|------|------|------|------|
| 扩展形态 | Chrome Extension Manifest V3 | 第一阶段贴近用户浏览场景 | 初步锁定 |
| 语言 | TypeScript | 类型约束 Parser、Job Model 和消息通信 | 初步锁定 |
| 构建 | Vite 或 tsup | 轻量，适合扩展脚本打包 | 待最终确认 |
| 存储 | IndexedDB | 适合本地大量 JSON，浏览器原生可用 | 初步锁定 |
| IndexedDB 封装 | Dexie 或原生封装 | 简化索引、事务、迁移 | 待最终确认 |
| UI | 原生 HTML/CSS 或 React | Popup 很简单，优先控制复杂度 | 待最终确认 |
| 测试 | Vitest | 适合 TypeScript 单元测试 | 初步锁定 |
| E2E | Playwright | 后续验证扩展 UI 和页面交互 | 待最终确认 |
| 导出 | Blob + download API | 浏览器内直接导出 JSON | 初步锁定 |

## 关键取舍

### 为什么不是 Electron

v0.1 的数据来源发生在浏览器招聘网站页面中，Chrome Extension 是最低成本验证方式。

Electron 可以作为后续 SQLite 和本地应用阶段，不进入 v0.1。

### 为什么先用 IndexedDB

- 插件内原生可用。
- 支持较多 JSON 数据。
- 可以建立索引。
- 后续迁移 SQLite 时可以按实体导出。

### 为什么 Parser 独立

不同招聘平台字段差异很大，Capture 层不应理解业务。

Parser 独立后，新增 Boss、猎聘时只增加 Adapter，不改核心合并和存储逻辑。

### 为什么 v0.1 只导出 JSON

JSON 最适合作为后续 AI、脚本和数据迁移的基础格式。

CSV、Excel、Notion 都依赖字段稳定后再做。

## 暂不引入

- 后端服务。
- 云数据库。
- 用户账号。
- 云同步。
- AI API。
- SQLite。
- 自动化爬虫框架。

## 待确认问题

| 问题 | 候选方案 | 当前倾向 |
|------|----------|----------|
| UI 是否使用 React | React / 原生 HTML | Popup 简单时优先原生或轻量 React |
| IndexedDB 是否使用 Dexie | Dexie / 原生封装 | 如果索引和迁移复杂，使用 Dexie |
| 构建工具 | Vite / tsup | 如果有 Popup UI，优先 Vite |
| 自动 Hover DOM 定位 | 平台 Adapter 内配置 / Content Script 写死 | 放入 Adapter |

## 版本迁移预留

后续可能迁移方向：

- v0.2：新增 Boss Adapter。
- v0.3：引入本地或云端 AI 分析。
- v0.5：职位 CRM。
- v1.0：Electron + SQLite 或本地数据库应用。
