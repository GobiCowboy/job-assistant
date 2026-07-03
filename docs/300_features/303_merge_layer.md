# 303 Merge Layer

最后更新：2026-07-03

## 功能目标

根据 `platform + platformJobId` 合并 Summary 和 Detail，保证 Job 不重复，并让详情补全已有记录。

## 当前状态

已实现第一版。

## 当前规则

- `id = ${platform}:${platformJobId}`
- Summary 先到时，创建 `detailCaptured = false` 的 Job
- Detail 到达时，补全标题、公司、薪资、技能、描述、公司规模、行业、坐标等字段
- Detail 先到时，也允许直接生成 Job

## 文件位置

- [merge index.ts](/Users/jago/Documents/docker/project/Employee/src/merge/index.ts)
- [merge test](/Users/jago/Documents/docker/project/Employee/tests/unit/merge.test.ts)

## 当前限制

- 字段冲突目前采用“详情优先、已有值兜底”的策略。
- 等列表真实样本稳定后，可以进一步细化哪些字段以 summary 为准，哪些字段以 detail 为准。
