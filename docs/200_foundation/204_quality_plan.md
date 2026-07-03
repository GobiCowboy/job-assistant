# 204 质量计划

最后更新：2026-07-03

## 质量目标

v0.1 的质量目标不是功能多，而是采集链路稳定、数据不重复、可导出、可回溯。

## 测试分层

| 层级 | 重点 | 工具 |
|------|------|------|
| 单元测试 | Parser、Merge、唯一键、导出转换 | Vitest |
| 存储测试 | IndexedDB 写入、唯一索引、更新逻辑 | Vitest + fake-indexeddb 或浏览器环境 |
| 集成测试 | Capture 到 Storage 的数据链路 | 待确认 |
| 手动验收 | 智联真实页面采集、自动 Hover、导出 | Chrome |
| 后续 E2E | Popup 和页面交互 | Playwright |

## 必测场景

### Parser

- 能识别智联列表 JSON。
- 能识别智联详情 JSON。
- 非职位 JSON 不生成 ParsedRecord。
- 缺失 `positionNumber` 时不进入 Job。

### Merge

- Summary 先到，创建 Job。
- Detail 后到，更新同一个 Job。
- Detail 先到，允许创建待补充 Job。
- 重复 Summary 不创建重复 Job。
- 重复 Detail 不创建重复 Job。
- `platform + platformJobId` 相同才合并。

### Storage

- Job 表唯一索引生效。
- 刷新后数据仍然存在。
- 清空数据能清理相关表。

### Auto Hover

- 默认关闭。
- 只 Hover 当前可见职位。
- 跳过已采集详情职位。
- 用户移动鼠标或滚动时暂停。
- 不自动翻页。
- 不直接请求详情接口。

### Export

- 导出 JSON 是合法 JSON。
- 导出字段符合 Job Model。
- 允许 `detailCaptured = false`。

## MVP 验收清单

- [ ] 智联列表页能捕获职位列表。
- [ ] 智联详情请求能被捕获。
- [ ] 自动 Hover 可以用户主动开启和停止。
- [ ] 连续采集 100 条职位后没有重复 Job。
- [ ] `platform + platformJobId` 唯一约束有效。
- [ ] 缺失 `platformJobId` 的记录不会进入 Job 表。
- [ ] 刷新页面后数据仍存在。
- [ ] 重启浏览器后数据仍存在。
- [ ] 可以导出 JSON。
- [ ] 插件不主动请求招聘网站接口。

## 发布前检查

- [ ] 所有 P0 功能完成。
- [ ] 测试通过。
- [ ] 文档已同步更新。
- [ ] 901 功能索引状态已更新。
- [ ] 904 问题索引无 P0/P1 未解决问题。
- [ ] 没有新增无关功能。

## 暂不要求

- 跨平台测试。
- AI 分析准确率。
- CRM 状态流转。
- 云同步可靠性。
