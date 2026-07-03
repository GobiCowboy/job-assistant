# 304 Storage Layer

最后更新：2026-07-03

## 功能目标

使用 IndexedDB 保存 `RawCapture`、`ParsedRecord` 和 `Job`，并对运行态统计提供读取能力。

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

- 目前只实现了基础增量写入和统计读取。
- 还没有实现导出前筛选、批量清空 UI、调试查询视图。
