# 901 功能索引

最后更新：2026-08-03

## v0.1 P0 功能

| 编号 | 功能 | 状态 | 文档 | 代码路径 | 备注 |
|------|------|------|------|----------|------|
| 301 | Capture Layer | 已验收 | [301_capture_layer.md](../300_features/301_capture_layer.md) | `public/content-script.js`, `public/page-bridge.js`, `src/background/` | 观察式网络采集链路已稳定 |
| 302 | Zhilian Parser | 已验收 | [302_zhilian_parser.md](../300_features/302_zhilian_parser.md) | `src/adapters/zhilian/`, `src/parser/` | 列表与详情解析已接入运行链路 |
| 315 | BOSS Parser | 已验收 | [315_boss_parser.md](../300_features/315_boss_parser.md) | `src/adapters/boss/`, `public/boss-dom-capture.js`, `src/adapters/index.ts`, `src/parser/`, `src/shared/utils/salary.ts`, `src/merge/` | 观察式解析列表与详情；接口不可见时读取独立详情页或搜索页右侧详情面板；薪资字段永远以列表值为准；描述清洗掉举报 / 扫码分享 / 招聘经理 / CSS 噪音 |
| 303 | Merge Layer | 已验收 | [303_merge_layer.md](../300_features/303_merge_layer.md) | `src/merge/`, `src/shared/utils/salary.ts` | `platform + platformJobId` 唯一合并；薪资字段以列表值为准，详情 payload 永远为空字符串 |
| 304 | Storage Layer | 已验收 | [304_storage_layer.md](../300_features/304_storage_layer.md) | `src/storage/` | IndexedDB 本地持久化已完成 |
| 305 | Auto Hover | 已验收 | [305_auto_hover.md](../300_features/305_auto_hover.md) | `public/content-script.js`, `src/popup/`, `src/workbench/` | 当前页自动补全详情已完成；BOSS 会话上限 30 条 + 用户滚动续 30；详情页 URL 不再误启动 |
| 306 | Popup UI | 已验收 | [306_popup_ui.md](../300_features/306_popup_ui.md) | `src/popup/`, `public/icons/` | 完成 Job Assistant 品牌图标接入与全局 UI 视觉重构 |
| 307 | Export Layer | 已验收 | [307_export_layer.md](../300_features/307_export_layer.md) | `src/export/`, `src/popup/` | 已支持 JSON / CSV 导出 |
| 308 | Logging | 已验收 | [308_logging.md](../300_features/308_logging.md) | `src/logging/` | 统一日志模块 |

## v0.2 P0 功能

| 编号 | 功能 | 状态 | 文档 | 代码路径 | 备注 |
|------|------|------|------|----------|------|
| 309 | AI Analysis | 已验收 | [309_ai_analysis.md](../300_features/309_ai_analysis.md) | `src/analysis/`, `src/background/`, `src/storage/`, `src/popup/`, `src/workbench/`, `src/export/` | 官方服务调用 `job-analysis`，每个职位扣 1 次；180 秒完整等待并先落盘，重开工作台恢复结果 |

## v0.3 P0 功能

| 编号 | 功能 | 状态 | 文档 | 代码路径 | 备注 |
|------|------|------|------|----------|------|
| 310 | Resume Strategy | 已验收 | [310_resume_strategy.md](../300_features/310_resume_strategy.md) | `src/resume/`, `src/popup/` | 官方服务调用 `resume-generation`，每份简历扣 3 次；模板层独立并支持中文单页 HTML/PDF |

## v0.4 P0 功能

| 编号 | 功能 | 状态 | 文档 | 代码路径 | 备注 |
|------|------|------|------|----------|------|
| 311 | Workbench Shell | 待验收 | [311_workbench_shell.md](../300_features/311_workbench_shell.md) | `src/workbench/`, `src/background/` | 半屏 / 最大化；五页共用 `PageLayout`；采集 Switch；全局 Toast；App 顶层统一 AI 操作遮罩并支持停止等待 / Esc |
| 312 | Modular Candidate Profile | 待验收 | [312_modular_candidate_profile.md](../300_features/312_modular_candidate_profile.md) | `src/profile/`, `src/workbench/pages/ProfilePage.tsx` | 六模块自动状态；工作 / 项目各使用一个完整自由文本框；左右可编辑；右侧润色确认后替换；保留空格与换行；190 秒长请求可退出；托管空结果保留原文；保存状态明确，AI 润色不冒充保存 |
| 313 | Resume Editor | 待验收 | [313_resume_editor.md](../300_features/313_resume_editor.md) | `src/resume/`, `src/workbench/pages/ResumePage.tsx` | 简历筒全局三态选择 + 单筒全选；默认 0/N 不选且全部折叠；顶部全局纸飞机打开已选岗位；门面/JD + A4 预览；真实 AI 生成、整窗进度、来源标识和本地持久化 |
| 314 | Official Managed Service | 已验收 | [314_official_managed_service.md](../300_features/314_official_managed_service.md) | `src/analysis/`, `src/resume/`, `src/shared/ai/`, `src/shared/services/official-api.ts`, `src/shared/services/anonymous-trial.ts`, `src/shared/config/billing.ts`, `src/workbench/pages/SettingsPage.tsx` | 首次匿名 30 次体验、官方/自定义双 Profile、版本化统一 Prompt Contract、余额回传与持久化、Employee独立购买入口、求职助手额度计费 |
| 316 | Version Content Release | 已验收 | [316_version_content_release.md](../300_features/316_version_content_release.md) | `src/workbench/components/AppShell.tsx`, `src/workbench/pages/HelpPage.tsx`, `src/workbench/pages/UpdatesPage.tsx`, `src/workbench/styles-pages.css` | 工作台底部增加使用帮助和版本更新；个人画像与 API 设置移入主导航；页面沿用项目主题色 |

## v0.1 非功能要求

| 编号 | 要求 | 状态 | 备注 |
|------|------|------|------|
| NFR-001 | 不主动请求招聘网站接口 | 已验收 | Capture 采用纯观察式 Page Bridge，自动补全只模拟页面交互 |
| NFR-002 | 不自动翻页 | 已验收 | 自动补全只处理当前结果页，滚到底后暂停 |
| NFR-003 | Job 不重复 | 已验收 | `jobs.[platform, platformJobId]` 唯一索引已接入 |
| NFR-004 | 数据可回溯 | 已验收 | RawCapture、ParsedRecord、Job 已分层存储 |
| NFR-005 | 自动补全默认关闭 | 已验收 | 需要用户手动开启，并持久化开关状态 |

## 状态规则

- `计划中`：尚未开始。
- `开发中`：正在实现。
- `待验收`：实现完成，等待验证。
- `已验收`：功能通过验收。
- `已暂停`：暂不做。
