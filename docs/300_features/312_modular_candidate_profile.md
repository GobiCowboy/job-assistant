# 312 Modular Candidate Profile

最后更新：2026-07-13

## 功能目标

将一次性长表单改为六个可独立完成、独立润色的画像模块，降低填写压力并明确进度。

## 开发前检查结果

- 已检查 901：扩展 309 AI Analysis 的 CandidateProfile 能力。
- 已检查 902：复用 AI Provider、CandidateProfile 存储和画像增强 Prompt。
- 已检查 903：模块完成判断和模块到字段映射抽到 `src/profile/`，页面不复制规则。
- 涉及数据模型：新增模块状态、模块润色请求和模块草稿。

## 模块

- personal
- work
- projects
- education
- skills
- summary

## 状态规则

- `pending`：没有事实内容。
- `in_progress`：已有内容但必填项不完整。
- `completed`：必填项完整。

状态为计算结果，不存用户手动勾选值。

## AI 规则

- 只发送当前模块。
- 只改写用户提供的事实。
- 返回当前模块对应的 `CandidateProfileDraft` 子集。
- 用户采用后再保存到画像。
- AI 润色失败不得破坏原始输入。

## 验收

- 六个模块均可点击切换。
- 状态随字段变化自动更新。
- 每个模块可以独立保存和 AI 润色。
- AI 润色不控制完成状态。
- 画像保存后旧分析和简历草稿失效。

