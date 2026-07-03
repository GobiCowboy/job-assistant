# Job Collector

Job Collector 是一个职位数据采集器。它在用户正常浏览招聘网站时，捕获职位数据，并转换为统一职位模型，形成个人职位数据库，为后续 AI 分析、简历匹配和投递管理提供数据基础。

第一阶段实现形态为 Chrome Extension。浏览器插件只是载体，产品本体是职位数据采集与标准化系统。

## 当前阶段

- 产品版本：v0.1
- 当前状态：v0.1 已完成并可本地加载使用
- 第一版平台：智联招聘
- 第一版目标：采集职位列表和详情，合并为统一 Job Model，本地保存并导出 JSON / CSV

## 核心原则

- 默认是 Observer，不是 Spider。
- 插件不主动构造、伪造或批量请求招聘网站接口。
- 自动 Hover 是用户主动开启的页面内交互辅助，不是直接请求接口。
- 职位去重必须使用平台返回的职位唯一 ID。
- v0.1 只做数据采集。
- v0.2 开始接入 AI 分析，用于职位筛选和投递决策。
- 自动提交投递必须单独设计，并且始终需要用户确认。

## 文档入口

- [文档索引](docs/000_document_index.md)
- [完整 PRD](docs/PRD_Job_Collector_v0.1.md)
- [v0.2 AI 分析 PRD](docs/PRD_Job_Collector_v0.2_AI_Analysis.md)
- [产品需求](docs/100_requirements_architecture/101_product_requirements.md)
- [用户流程](docs/100_requirements_architecture/102_user_flows.md)
- [系统架构](docs/100_requirements_architecture/103_architecture.md)
- [技术选型](docs/100_requirements_architecture/104_technical_choices.md)
- [数据模型](docs/200_foundation/203_data_model.md)
- [质量计划](docs/200_foundation/204_quality_plan.md)

## 当前技术形态

- Chrome Extension Manifest V3
- TypeScript
- Vite 多入口构建
- Page Bridge 注入拦截页面 `fetch / XHR`
- 原生 Popup UI
- IndexedDB
- JSON / CSV Export
- Adapter + Parser 架构

## 本地命令

```bash
npm install
npm run typecheck
npm run test
npm run build
```

构建完成后，Chrome 可直接加载 `dist/` 目录。

## 开发提醒

正式编码前必须先读：

1. [文档索引](docs/000_document_index.md)
2. [项目结构](docs/200_foundation/202_project_structure.md)
3. [数据模型](docs/200_foundation/203_data_model.md)
4. [功能索引](docs/900_project_memory/901_feature_index.md)
5. [AI 开发检查清单](docs/900_project_memory/905_ai_dev_checklist.md)
