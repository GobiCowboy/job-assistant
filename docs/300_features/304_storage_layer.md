# 304 Storage Layer

最后更新：2026-07-03

## 功能目标

使用 IndexedDB 保存 `RawCapture`、`ParsedRecord` 和 `Job`，并对运行态统计、职位列表预览和导出提供读取能力。

## 当前状态

已实现第一版。

## 当前表结构

- `rawCaptures`
- `parsedRecords`
- `jobs`
- `settings`

## 当前索引

- `rawCaptures.platform`
- `rawCaptures.capturedAt`
- `parsedRecords.platform`
- `parsedRecords.platformJobId`
- `parsedRecords.type`
- `jobs.platform`
- `jobs.[platform, platformJobId]` 唯一索引
- `jobs.detailCaptured`
- `jobs.lastUpdatedAt`

## 文件位置

- [storage index.ts](/Users/jago/Documents/docker/project/Employee/src/storage/index.ts)

## 当前限制

- 目前已支持基础增量写入、统计读取、职位列表读取、前端导出与一键清空本地数据。
- 还没有实现导出前筛选和更细粒度的调试查询视图。
