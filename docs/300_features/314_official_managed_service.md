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
- 再次购买时 Billing 通过扩展白名单消息读取当前官方 Key，Model API 解析为已有凭证并把新额度发放到同一匿名钱包；首次购买才创建新钱包。
- 当前官方 Key 只在扩展消息和 Billing HTTPS 请求体中传递，不进入 URL、Billing 数据库或日志。
- Billing 必须取得扩展后台或设置窗口的保存确认后，才允许从插件购买流程进入收银台。
- 自定义 Provider 保持原有 OpenAI-compatible 路径，与官方模式分支隔离。

## API 设置页

- 顶部固定为「求职助手 / 自定义」双 Tab，每次进入默认展示求职助手。
- 求职助手不展示 Base URL 和模型，只展示使用凭证、匿名账户、Key 前缀、剩余次数和更新时间。
- 自定义配置独立保存供应商、Base URL、模型和 API Key，不覆盖求职助手凭证。
- 成功或失败的连接测试状态、最后测试时间均持久化。
- 每次官方业务响应读取 `X-Credits-Remaining` / `wallet.balance` 并更新本地余额。
- 余额为 0 时展示购买入口，职位分析、画像润色和简历生成统一返回可理解的次数不足提示。
- 余额剩余 1–5 次时提前提醒，避免批量分析执行到一半才中断。

## 验收

- 官方连接测试只查询钱包，不消耗额度。
- 重新进入设置页仍显示最后测试状态和已知余额。
- 分析和简历生成生产环境真实阿里云返回结构化结果。
- 重复请求不重复扣费。
- 已有 Key 再次购买不会覆盖本地凭证，支付成功后原钱包余额增加。
- 旧官方 `/chat/completions` 路径不可用。

代码：`src/analysis/`、`src/resume/`、`src/workbench/pages/SettingsPage.tsx`、`src/background/`。
