# 104 技术选型

最后更新：2026-07-17

## 技术选型表

| 模块 | 选择 | 原因 | 状态 |
|------|------|------|------|
| 扩展形态 | Chrome Extension Manifest V3 | 第一阶段贴近用户浏览场景 | 已落地 |
| 语言 | TypeScript | 类型约束 Parser、Job Model 和消息通信 | 已落地 |
| 构建 | Vite 多入口构建 | 同时产出 popup、background、content 和 public 资源 | 已落地 |
| 页面拦截方式 | Page Bridge + Content Script 转发 | Chrome content script 隔离环境无法直接拦页面原生 `fetch / XHR` | 已落地 |
| 存储 | IndexedDB | 适合本地大量 JSON，浏览器原生可用 | 已落地 |
| IndexedDB 封装 | 原生封装 | 当前结构简单，先控制依赖和迁移成本 | 已落地 |
| UI | React + TypeScript | 工作台、分栏、模块化表单和富文本状态已超过字符串模板适用范围 | v0.4 迁移中 |
| 富文本编辑器 | Tiptap / ProseMirror | 支持结构化 JSON、受约束工具栏和 React 集成 | v0.4 迁移中 |
| 图标 | Phosphor Icons | 统一桌面工具类图标语言和可访问标签 | v0.4 迁移中 |
| 测试 | Vitest | 适合 TypeScript 单元测试 | 已落地 |
| E2E | Playwright | 后续验证扩展 UI 和页面交互 | 待最终确认 |
| 导出 | Blob + download API | 浏览器内直接导出 JSON / CSV | 已落地 |
| AI Provider | 官方业务能力 API + 自定义 Adapter | 官方服务治理模型和计费，同时保留用户自带 Key | 已落地 |
| AI 输出格式 | JSON 结构化输出 | 方便保存、统计、排序和导出 | 已落地 |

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

### 为什么 v0.1 先做浏览器内文件导出

JSON 最适合作为后续 AI、脚本和数据迁移的基础格式。

同时补一个轻量 CSV，方便非技术用户先在表格工具里快速查看。

## 暂不引入

- 云数据库。
- 用户账号。
- 云同步。
- SQLite。
- 自动化爬虫框架。

## 当前工程已确认

| 项目 | 当前选择 |
|------|----------|
| 构建工具 | Vite |
| Workbench UI | React + TypeScript |
| Rich Text | Tiptap JSON + ResumeDocument 转换层 |
| 测试工具 | Vitest |
| Manifest | MV3 |
| 自动 Hover DOM 定位 | 放入 Adapter |
| 页面网络监听 | Page Bridge |
| IndexedDB 封装 | 原生封装 |
| AI 分析 | 官方 Business Capability API / 自定义 Provider Adapter |

## 待确认问题

| 问题 | 候选方案 | 当前倾向 |
|------|----------|----------|
| IndexedDB 是否使用 Dexie | Dexie / 原生封装 | 先保留选择权，Storage 开发前再定 |
| E2E 是否引入 Playwright | Playwright / 手动验收优先 | Capture 和 Popup 稳定后再引入 |
| 官方模型选择 | 客户端指定 / 服务端托管 | 服务端托管，客户端不传模型 |

## 官方接口取舍

- 不向官方客户端暴露 `/chat/completions`。
- 职位分析、简历生成、画像润色使用独立 POST Schema。
- 用户 Prompt、音频、图片等可作为未来业务字段，但系统 Prompt、模型和云密钥由服务端控制。
- 次数、秒数等用量由服务端计算，客户端声明不作为扣费依据。

## 版本迁移预留

后续可能迁移方向：

- v0.2：引入本地或云端 AI 分析。
- v0.3：新增 Boss Adapter。
- v0.5：职位 CRM。
- v1.0：Electron + SQLite 或本地数据库应用。
