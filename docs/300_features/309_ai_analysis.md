# 309 AI Analysis

最后更新：2026-07-03

## 功能目标

基于本地职位库和用户画像，对职位进行轻量 AI 分析，输出投递建议、匹配分、技能缺口和批量技能统计。

## 当前状态

已验收。

## v0.2 范围

- 单职位分析。
- 批量分析未分析职位。
- 批量分析已选择职位。
- 本地保存分析结果。
- 统计高频技能和缺口技能。
- Popup 展示推荐投递、可考虑、建议跳过。
- 设置页支持自由描述拆解为求职画像。
- 设置页支持运行时保存 AI Provider 配置。
- 导出时包含分析字段。

## 不做

- 不自动投递。
- 不自动填写表单。
- 不自动生成简历。
- 不接 Boss Adapter。
- 不做云同步。

## 核心输入

- `Job`
- `CandidateProfile`

## 核心输出

- `JobAnalysis`
- `SkillInsight`
- `AnalysisRun`

## 模块边界

### Prompt Builder

职责：

- 从 `Job` 和 `CandidateProfile` 生成分析输入。
- 控制 Prompt 版本。
- 要求模型输出可解析 JSON。

不负责：

- 调用模型。
- 存储结果。

### AI Provider Adapter

职责：

- 封装本地或云端 AI Provider。
- 返回统一结构。
- 处理 Provider 错误。

不负责：

- 招聘网站采集。
- Parser。
- UI 展示。

### Analysis Queue

职责：

- 管理批量分析任务。
- 控制并发。
- 记录任务状态。
- 支持取消。

### Insight Aggregator

职责：

- 汇总 `JobAnalysis`。
- 生成高频技能、缺口技能和准备建议。

## 数据规则

- 分析结果必须绑定 `jobId`。
- 分析结果必须绑定 `profileId`。
- 分析结果必须记录 `promptVersion`、`provider`、`model`。
- 同一 `jobId + profileId + promptVersion` 只保留最新结果。
- 模型输出不可解析时，不写入 `jobAnalyses` 表。

## UI 入口

- “分析职位”
- “分析未分析职位”
- “分析已选 N 条”
- “AI 拆解并润色”
- “保存接口设置”

## 验收标准

- 单职位能生成并保存分析结果。
- 批量分析时单条失败不影响整体队列。
- 用户可以勾选多个职位并发起批量分析。
- 技能统计能按数量和百分比输出。
- 用户可以在设置页保存个人画像和 Provider 配置。
- 用户未主动触发前，不向 AI Provider 发送职位或画像数据。
