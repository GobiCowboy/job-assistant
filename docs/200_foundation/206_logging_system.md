# 206 日志系统

最后更新：2026-07-13

## 当前状态

统一 logger 已实现，位置：

```text
src/logging/
```

当前已完成：

- `createLogger()` 工厂。
- `debug / info / warn / error` 四级接口。
- 敏感字段脱敏。
- Background / Content / Popup 已接入。
- Capture / Parser / Storage 关键路径已接入。
- 单元测试已覆盖脱敏逻辑。

## 目标

统一记录采集、解析、合并、存储、导出、自动 Hover 的关键事件，便于排查数据缺失和重复问题。

## 日志原则

- 禁止在业务代码中散落 `console.log`。
- 使用统一 logger。
- 日志记录事件，不记录敏感内容。
- 默认不打印完整 JD 和完整 Raw JSON。
- 调试 RawCapture 应通过本地存储或调试导出，不通过日志长文本输出。

## 建议接口

```ts
type LogLevel = 'debug' | 'info' | 'warn' | 'error'

interface LogEvent {
  level: LogLevel
  module: string
  action: string
  message: string
  meta?: Record<string, unknown>
}

interface Logger {
  debug(event: Omit<LogEvent, 'level'>): void
  info(event: Omit<LogEvent, 'level'>): void
  warn(event: Omit<LogEvent, 'level'>): void
  error(event: Omit<LogEvent, 'level'>): void
}
```

## 模块命名

| module | 说明 |
|--------|------|
| `capture` | Fetch / XHR 捕获 |
| `parser` | 平台 JSON 解析 |
| `merge` | Summary / Detail 合并 |
| `storage` | IndexedDB 读写 |
| `export` | JSON 导出 |
| `auto_hover` | 自动 Hover |
| `popup` | 插件弹窗 |
| `background` | Background 编排 |
| `workbench` | 工作台导航、窗口和页面级操作 |
| `profile` | 画像模块保存与润色 |
| `resume_editor` | 简历工作稿初始化、保存和恢复 |

## 关键事件

| module | action | 级别 | 说明 |
|--------|--------|------|------|
| `capture` | `raw_captured` | debug | 捕获到原始响应 |
| `parser` | `summary_parsed` | info | 解析出职位摘要 |
| `parser` | `detail_parsed` | info | 解析出职位详情 |
| `parser` | `missing_platform_job_id` | warn | 缺失平台职位 ID |
| `merge` | `job_created` | info | 创建 Job |
| `merge` | `job_updated` | info | 更新 Job |
| `merge` | `duplicate_skipped` | debug | 重复记录跳过 |
| `storage` | `write_failed` | error | 写入失败 |
| `export` | `json_exported` | info | 导出 JSON |
| `auto_hover` | `started` | info | 自动 Hover 开始 |
| `auto_hover` | `paused` | info | 自动 Hover 暂停 |
| `auto_hover` | `stopped` | info | 自动 Hover 停止 |
| `profile` | `module_polished` | info | 当前画像模块完成 AI 润色 |
| `profile` | `profile_saved` | info | 模块化画像保存 |
| `resume_editor` | `document_saved` | info | 富文本简历工作稿保存 |
| `resume_editor` | `draft_restored` | info | 用户确认恢复 AI 初稿 |

## 敏感信息规则

禁止日志输出：

- 完整 Raw JSON。
- 完整职位描述。
- 用户 cookie。
- 请求头中的认证信息。
- 招聘网站账号信息。

允许输出：

- `platform`
- `platformJobId`
- `rawCaptureId`
- 响应 URL 的安全摘要
- 错误类型
- 统计数量

## 当前实现位置

```text
src/logging/
```
