# 307 Export Layer

最后更新：2026-07-03

## 功能目标

把本地职位库导出为用户可直接保存和复用的文件，作为后续 AI 分析、表格查看和数据迁移的输入。

## 当前状态

已验收。

## 当前支持

- JSON：完整保留统一 Job Model 结构。
- JSON 顶层固定使用 `schemaVersion / source / exportType / exportedAt / jobs` 标准外壳，供 JobDesk 导入。
- CSV：按固定列顺序导出，方便表格工具查看。

## 导出来源

- 只从 `jobs` 表导出最终统一 Job 数据。
- 不导出 `rawCaptures`。
- 不导出 `parsedRecords`。

## 当前列范围

CSV 当前包含：

- `id`
- `platform`
- `platformJobId`
- `companyId`
- `title`
- `company`
- `companySize`
- `industry`
- `salary`
- `city`
- `district`
- `education`
- `experience`
- `employmentType`
- `jobType`
- `recruitNumber`
- `latitude`
- `longitude`
- `skills`
- `description`
- `welfare`
- `publishTime`
- `url`
- `detailCaptured`
- `firstCapturedAt`
- `lastUpdatedAt`
- `rawSummaryId`
- `rawDetailId`

## 文件位置

- [export index.ts](/Users/jago/Documents/docker/project/Employee/src/export/index.ts)
- [popup main.ts](/Users/jago/Documents/docker/project/Employee/src/popup/main.ts)

## 当前限制

- 当前不支持按平台、关键词或详情完整度筛选导出。
- 当前不支持 Excel、Notion 或 SQLite 导出。

## JobDesk 导入协议

JSON 文件必须由插件导出，不接受手动改写的裸数组作为标准输入。

```json
{
  "schemaVersion": 1,
  "source": "employee-extension",
  "exportType": "jobs",
  "exportedAt": "2026-07-13T00:00:00.000Z",
  "jobs": []
}
```
