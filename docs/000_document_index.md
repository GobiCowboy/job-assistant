# Job Collector 文档索引

最后更新：2026-08-08

## 0. 总入口

| 文档 | 说明 | 状态 |
|------|------|------|
| [完整 PRD](PRD_Job_Collector_v0.1.md) | 产品完整需求文档 | 已更新为 v0.1 已落地版本 |
| [v0.2 AI 分析 PRD](PRD_Job_Collector_v0.2_AI_Analysis.md) | AI 分析、投递建议、技能统计需求 | 已创建 |
| [v0.3 简历策略 PRD](PRD_Job_Collector_v0.3_Resume_Strategy.md) | 简历分桶、批量投递模板和重点定制策略 | 已创建 |
| [v0.4 工作台 PRD](PRD_Job_Collector_v0.4_Workbench.md) | 半屏 / 最大化工作台、模块化画像和富文本简历 | 已创建 |
| [README](../README.md) | 项目入口说明 | 已创建 |
| [使用方式](USAGE.md) | 当前工作台安装、采集、分析和简历流程 | 已更新 |
| [AGENTS](../AGENTS.md) | Agent 协作入口 | 已创建 |

## 1. 需求与架构层

| 编号 | 文档 | 说明 | 状态 |
|------|------|------|------|
| 101 | [产品需求](100_requirements_architecture/101_product_requirements.md) | 产品目标、范围、非目标、成功标准 | 已创建 |
| 102 | [用户流程](100_requirements_architecture/102_user_flows.md) | 用户主流程、自动 Hover、导出流程 | 已创建 |
| 103 | [系统架构](100_requirements_architecture/103_architecture.md) | 模块分层、数据流、边界原则 | 已创建 |
| 104 | [技术选型](100_requirements_architecture/104_technical_choices.md) | 技术栈、关键取舍、后续迁移 | 已更新为当前工程选择 |

## 2. 基础层

| 编号 | 文档 | 说明 | 状态 |
|------|------|------|------|
| 201 | [环境配置](200_foundation/201_environment_config.md) | 本地开发环境、命令、配置规则 | 已创建 |
| 202 | [项目结构](200_foundation/202_project_structure.md) | 目录约定、文件放置规则 | 已创建 |
| 203 | [数据模型](200_foundation/203_data_model.md) | Job、RawCapture、ParsedRecord 等实体 | 已创建 |
| 204 | [质量计划](200_foundation/204_quality_plan.md) | 测试、验收、发布前检查 | 已创建 |
| 205 | [构建发布](200_foundation/205_build_release.md) | 构建、版本、发布产物 | 已创建 |
| 206 | [日志系统](200_foundation/206_logging_system.md) | 日志接口、模块、事件、敏感信息规则 | 已创建 |

## 3. 功能层

当前已有功能文档：

- [301 Capture Layer](300_features/301_capture_layer.md)
- [302 Zhilian Parser](300_features/302_zhilian_parser.md)
- [303 Merge Layer](300_features/303_merge_layer.md)
- [304 Storage Layer](300_features/304_storage_layer.md)
- [305 Auto Hover](300_features/305_auto_hover.md)
- [306 Popup UI](300_features/306_popup_ui.md)
- [307 Export Layer](300_features/307_export_layer.md)
- [308 Logging](300_features/308_logging.md)
- [309 AI Analysis](300_features/309_ai_analysis.md)
- [310 Resume Strategy](300_features/310_resume_strategy.md)
- [311 Workbench Shell](300_features/311_workbench_shell.md)
- [312 Modular Candidate Profile](300_features/312_modular_candidate_profile.md)
- [313 Resume Editor](300_features/313_resume_editor.md)
- [314 Official Managed Service](300_features/314_official_managed_service.md)
- [315 BOSS Parser](300_features/315_boss_parser.md)
- [316 Version Content Release](300_features/316_version_content_release.md)

后续按 `301_功能名.md` 递增创建。

当前功能清单见：

- [901 功能索引](900_project_memory/901_feature_index.md)

## 9. 项目记忆层

| 编号 | 文档 | 说明 | 状态 |
|------|------|------|------|
| 901 | [功能索引](900_project_memory/901_feature_index.md) | 功能清单、状态、代码路径 | 已创建 |
| 902 | [实现索引](900_project_memory/902_implementation_index.md) | 可复用实现记录 | 已创建 |
| 903 | [抽象索引](900_project_memory/903_abstraction_index.md) | 待抽象/已抽象记录 | 已创建 |
| 904 | [问题索引](900_project_memory/904_issue_index.md) | Bug、风险、解决记录 | 已创建 |
| 905 | [AI 开发检查清单](900_project_memory/905_ai_dev_checklist.md) | 每次开发前检查 | 已创建 |

## 更新规则

- 产品边界变化：更新 PRD、101、103。
- 用户流程变化：更新 102。
- 数据结构变化：更新 203。
- 技术选型变化：更新 104、201、205。
- 新增功能：更新 901，并创建对应 `300_features` 文档。
- 发现问题：更新 904。
