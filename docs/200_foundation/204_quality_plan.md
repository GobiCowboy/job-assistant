# 204 质量计划

最后更新：2026-07-13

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
| UI 单元测试 | 画像状态、ResumeDocument 转换、窗口尺寸计算 | Vitest |
| 视觉验收 | Stitch 参考图与浏览器实现对比 | 浏览器截图 + design-qa.md |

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

### Workbench

- 半屏尺寸计算不小于最小宽度并保持在浏览器窗口范围内。
- 最大化和恢复普通窗口状态可用。
- 目标宽度下主导航和核心操作无横向溢出。

### Candidate Profile

- 六个模块的 `pending / in_progress / completed` 计算正确。
- AI 润色只序列化当前模块。
- AI 失败不覆盖原始输入。

### Resume Document

- AI 草稿能初始化工作稿。
- 工作稿能转换回模板可消费的 ResumeDraft。
- 自动保存和恢复 AI 初稿行为可验证。

### Official Billing

- 购买入口固定进入`/employee/`，不依赖Billing根商店台转发参数。
- 扩展ID使用URL查询参数编码，缺少扩展ID时仍进入Employee商品页。
- Billing来源校验继续使用纯origin，不把路径用于`postMessage`校验。

### Anonymous Trial

- 首次没有官方 Key 时自动领取并保存服务端固定 30 次，客户端请求体没有额度字段。
- 同安装恢复原 Key 和余额，不重复发放；清空业务数据保留安装 ID。
- 领取失败不阻塞工作台，也不切换已有自定义 Provider。
- 设备信号不包含 Canvas、WebGL、字体、用户文件或原始完整 User-Agent。
- Model API 全量测试继续覆盖 SubForge 配置隔离和 Apple 试用幂等路径。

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
