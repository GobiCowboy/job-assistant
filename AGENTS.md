# Job Collector Agent 指南

本文件只记录 Job Collector 项目内的协作入口，不重复全局规范。

## 默认沟通

- 默认使用中文。
- 开发前先读项目文档，不凭记忆直接改代码。
- 变更产品边界时，先更新 PRD 或对应架构文档。
- 涉及支付、额度、API Key 或官方模型能力时，先阅读 `/Users/jago/Documents/docker/data/obsidian/一以贯之/知识库/claude/119_付费项目扩展规范.md`。

## 必读入口

1. `docs/000_document_index.md`
2. `docs/PRD_Job_Collector_v0.1.md`
3. `docs/100_requirements_architecture/103_architecture.md`
4. `docs/200_foundation/203_data_model.md`
5. `docs/900_project_memory/905_ai_dev_checklist.md`

## 项目硬规则

- Job Collector 当前阶段是职位采集器，不是自动投递工具。
- Job Collector 长期目标可以演进为投递决策与投递管理工具，但自动提交申请必须单独评审和用户确认。
- Chrome Extension 是 v0.1 载体，不是产品定义本身。
- 默认 Observer，不主动请求招聘网站接口。
- 自动 Hover 必须用户主动开启，且只作用于当前页面可见职位。
- Job 唯一键为 `platform + platformJobId`。
- 缺失 `platformJobId` 的记录不得写入最终 Job 表。
- v0.1 不做 AI、CRM、云同步、自动翻页、后台主动补全详情接口调用。

## 开发顺序

1. 先更新或确认数据模型。
2. 再写类型定义。
3. 再写 Parser / Merge / Storage 的测试。
4. 最后实现业务逻辑和 UI。

## 提交要求

- 使用 Conventional Commits。
- 文档和代码行为变化要同步提交。
- 每个功能完成后更新 `docs/900_project_memory/901_feature_index.md`。
