# 901 功能索引

最后更新：2026-07-03

## v0.1 P0 功能

| 编号 | 功能 | 状态 | 文档 | 代码路径 | 备注 |
|------|------|------|------|----------|------|
| 301 | Capture Layer | 开发中 | [301_capture_layer.md](../300_features/301_capture_layer.md) | `src/content/`, `src/capture/` | Page Bridge 已接入 |
| 302 | Zhilian Parser | 开发中 | [302_zhilian_parser.md](../300_features/302_zhilian_parser.md) | `src/adapters/zhilian/`, `src/parser/` | 详情字段已确认，列表待继续校正 |
| 303 | Merge Layer | 开发中 | [303_merge_layer.md](../300_features/303_merge_layer.md) | `src/merge/` | `platform + platformJobId` 合并 |
| 304 | Storage Layer | 开发中 | [304_storage_layer.md](../300_features/304_storage_layer.md) | `src/storage/` | IndexedDB 已接入 |
| 305 | Auto Hover | 计划中 | 待创建 | `src/content/`, `src/adapters/zhilian/` | 可配置，默认关闭 |
| 306 | Popup UI | 开发中 | 待创建 | `src/popup/` | 已有运行骨架，功能未完成 |
| 307 | JSON Export | 计划中 | 待创建 | `src/export/` | 导出 Job 数组 |
| 308 | Logging | 已验收 | [308_logging.md](../300_features/308_logging.md) | `src/logging/` | 统一日志模块 |

## v0.1 非功能要求

| 编号 | 要求 | 状态 | 备注 |
|------|------|------|------|
| NFR-001 | 不主动请求招聘网站接口 | 开发中 | Capture 采用纯观察式 Page Bridge |
| NFR-002 | 不自动翻页 | 计划中 | 防止滑向爬虫 |
| NFR-003 | Job 不重复 | 开发中 | `jobs.[platform, platformJobId]` 唯一索引已接入 |
| NFR-004 | 数据可回溯 | 开发中 | RawCapture、ParsedRecord、Job 已分层存储 |

## 状态规则

- `计划中`：尚未开始。
- `开发中`：正在实现。
- `待验收`：实现完成，等待验证。
- `已验收`：功能通过验收。
- `已暂停`：暂不做。
