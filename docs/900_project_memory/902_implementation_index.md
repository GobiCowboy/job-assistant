# 902 实现索引

最后更新：2026-07-03

记录项目中已经出现、后续可以复用的实现。

| 编号 | 名称 | 类型 | 位置 | 状态 | 说明 |
|------|------|------|------|------|------|
| IMP-001 | Extension Shell | 基础设施 | `public/manifest.json`, `src/background/`, `src/content/`, `src/popup/`, `vite.config.ts` | 已落地 | MV3 + Vite 多入口扩展骨架 |
| IMP-002 | Logger | 公共服务 | `src/logging/` | 已落地 | 统一日志接口和敏感字段脱敏 |
| IMP-003 | Page Bridge Capture | 基础设施 | `src/content/page-bridge.ts`, `src/content/index.ts` | 已落地 | 页面上下文 `fetch / XHR` 观察与转发 |
| IMP-004 | IndexedDB Runtime Storage | 基础设施 | `src/storage/` | 已落地 | RawCapture / ParsedRecord / Job 分层存储 |

## 记录规则

以下情况必须登记：

- 可复用服务。
- 可复用工具函数。
- 可复用 UI 组件。
- 可复用 Adapter 模式。
- 可复用测试工具。
