# 901 功能索引

最后更新：2026-07-03

## v0.1 P0 功能

| 编号 | 功能 | 状态 | 文档 | 代码路径 | 备注 |
|------|------|------|------|----------|------|
| 301 | Capture Layer | 计划中 | 待创建 | `src/capture/` | 监听 Fetch / XHR |
| 302 | Zhilian Parser | 计划中 | 待创建 | `src/adapters/zhilian/`, `src/parser/` | 列表和详情解析 |
| 303 | Merge Layer | 计划中 | 待创建 | `src/merge/` | `platform + platformJobId` 合并 |
| 304 | Storage Layer | 计划中 | 待创建 | `src/storage/` | IndexedDB 和唯一索引 |
| 305 | Auto Hover | 计划中 | 待创建 | `src/content/`, `src/adapters/zhilian/` | 可配置，默认关闭 |
| 306 | Popup UI | 开发中 | 待创建 | `src/popup/` | 已有运行骨架，功能未完成 |
| 307 | JSON Export | 计划中 | 待创建 | `src/export/` | 导出 Job 数组 |
| 308 | Logging | 已验收 | [308_logging.md](../300_features/308_logging.md) | `src/logging/` | 统一日志模块 |

## v0.1 非功能要求

| 编号 | 要求 | 状态 | 备注 |
|------|------|------|------|
| NFR-001 | 不主动请求招聘网站接口 | 计划中 | 核心边界 |
| NFR-002 | 不自动翻页 | 计划中 | 防止滑向爬虫 |
| NFR-003 | Job 不重复 | 计划中 | 唯一键必须生效 |
| NFR-004 | 数据可回溯 | 计划中 | RawCapture 保留 |

## 状态规则

- `计划中`：尚未开始。
- `开发中`：正在实现。
- `待验收`：实现完成，等待验证。
- `已验收`：功能通过验收。
- `已暂停`：暂不做。
