# 308 Logging

最后更新：2026-07-03

## 功能目标

为 Job Collector 提供统一日志入口，避免业务模块散落 `console.log`，同时保证敏感信息不直接输出。

## 当前状态

已实现并通过基础单元测试。

## 实现内容

- 提供 `createLogger()` 工厂。
- 支持 `debug / info / warn / error` 四级接口。
- 对 `cookie`、`authorization`、`responseBody`、`description` 等敏感字段做脱敏。
- Background、Content、Popup 已使用统一 logger。

## 文件位置

- [logger.ts](/Users/jago/Documents/docker/project/Employee/src/logging/logger.ts)
- [index.ts](/Users/jago/Documents/docker/project/Employee/src/logging/index.ts)
- [logger.test.ts](/Users/jago/Documents/docker/project/Employee/tests/unit/logger.test.ts)

## 验收标准

- 不在业务模块里直接写 `console.log`。
- 输出格式统一。
- 已知敏感字段会被替换为 `[redacted]`。
- 单元测试通过。

## 后续扩展

- 增加日志开关或级别控制。
- 增加结构化错误码。
- 将 RawCapture 调试导出和普通运行日志继续分离。
