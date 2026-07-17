# 314 官方托管服务

状态：已验收

最后更新：2026-07-17

## 目标

在不增加账号系统的前提下，让用户购买求职助手次数，通过本地 API Key 调用服务端托管的职位分析、简历生成和画像润色能力。

## 项目边界

- Employee：收集业务字段、保存本地 Key、展示结果。
- Billing：商品、订单、支付宝和支付后发放。
- Model API：Key、匿名钱包、余额、计量和云模型调用。

## 接口

| 动作 | Endpoint | 请求字段 | 用量 |
|------|----------|----------|------|
| 职位分析 | `/v1/job-analysis` | `job`, `profile` | 1 次/职位 |
| 简历生成 | `/v1/resume-generation` | `bucket`, `jobs`, `profile`, `template` | 1 次/简历 |
| 画像润色 | `/v1/profile-enhancement` | `text`, `moduleId?` | 1 次/请求 |

## 安全规则

- 官方请求不包含 `model`、`messages` 或云 API Key。
- 职位分析按职位、画像更新时间和 Prompt 版本生成稳定 `X-Request-Id`，同一快照重试不重复扣费；其他一次性操作使用独立 ID。
- 购买页回填只接受 Billing 正式源站，并在付款前写入 pending Key；支付回调到账后该 Key 自动激活。
- Billing 必须取得扩展后台或设置窗口的保存确认后，才允许从插件购买流程进入收银台。
- 自定义 Provider 保持原有 OpenAI-compatible 路径，与官方模式分支隔离。

## 验收

- 官方连接测试只查询钱包，不消耗额度。
- 分析和简历生成生产环境真实阿里云返回结构化结果。
- 重复请求不重复扣费。
- 旧官方 `/chat/completions` 路径不可用。

代码：`src/analysis/`、`src/resume/`、`src/workbench/pages/SettingsPage.tsx`、`src/background/`。
