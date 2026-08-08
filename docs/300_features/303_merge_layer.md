# 303 Merge Layer

最后更新：2026-07-31

## 功能目标

根据 `platform + platformJobId` 合并 Summary 和 Detail，保证 Job 不重复，并让详情补全已有记录。

## 当前状态

已实现第一版。

## 当前规则

- `id = ${platform}:${platformJobId}`
- Summary 先到时，创建 `detailCaptured = false` 的 Job
- Detail 到达时，补全标题、公司、技能、描述、公司规模、行业、坐标等字段
- Detail 先到时，也允许直接生成 Job

## 字段冲突策略

总体仍为「详情优先、已有值兜底」，但有以下调整：

### 薪资字段：永远以列表值为准

BOSS 直聘详情面板的薪资节点会被字符水印遮罩；DOM 抓取也读不到真值。因此：

- `toJobDetail` 显式把 `payload.salary` 设为空字符串，spread summary 后再覆盖；详情 payload 永远不带薪资。
- DOM 抓取路径 `collectVisibleJob` 直接写 `const salary = ''`，不进 payload。
- `mergeDetail` 通过 `pickSalary(payload.salary, baseJob.salary)` 守护：payload 是乱码（block / box-drawing 字符、星号填充）时回退到列表里的 `baseJob.salary`。
- 结果：Workbench 表格的薪资列永远显示列表 API 第一次抓到的那条；详情路径不会污染。

### 其它字段

- `title` / `company` / `city` / `district` / `education` / `experience` / `employmentType`：`payload.field || baseJob.field`，详情优先但空值兜底。
- `skills` / `welfare`：长度 > 0 时使用详情值，否则使用列表值。
- `description` / `url` / `publishTime`：详情优先，列表兜底。

## 文件位置

- [merge index.ts](/Users/jago/Documents/docker/project/Employee/src/merge/index.ts)
- [salary.ts](/Users/jago/Documents/docker/project/Employee/src/shared/utils/salary.ts)
- [merge test](/Users/jago/Documents/docker/project/Employee/tests/unit/merge.test.ts)

## 当前限制

- 字段冲突策略按字段粒度维护，新增字段时需明确归属（详情优先 / 列表优先 / 合并）。
- 列表薪资的"水印"目前通过字符集合判定；BOSS 升级字符水印时需要同步更新 `BLOCK_CHAR_PATTERN`。