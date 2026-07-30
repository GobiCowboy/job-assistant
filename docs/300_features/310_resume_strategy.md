# 310 Resume Strategy

最后更新：2026-07-06

## 功能目标

在职位完成 AI 分析后，进一步判断“哪些职位可以共用同一份简历”和“哪些职位值得单独定制”。

该功能服务于所有用户，不能写死某个行业或个人的岗位族。

最终用户应该可以从某个简历桶生成 AI 简历草稿，并在主 UI 中直接下载浏览器打印版 PDF。

## 当前状态

已实现。

## 输入

- `Job`
- `JobAnalysis`
- `CandidateProfile`
- 当前职位库中已完成分析的职位集合

## 输出

- `ResumeBucket[]`
- `ResumeStrategy[]`
- 用户点击后由 AI 生成的 `ResumeDraft`
- 每个桶的共用关键词、简历主卖点和解释
- 重点定制职位列表
- 每个桶对应的一份结构化简历草稿和 HTML 简历稿
- 可直接打开和打印的 HTML 简历文件（内部渲染链路）
- 浏览器打印保存的 PDF 文件
- 本地投递状态 `appliedJobIds`
- 本地生成状态 `resumePlanGenerated`
- 本地 AI 简历草稿状态 `resumeDraftsByBucket`

## 核心规则

### 1. 岗位族动态生成

岗位族不是固定枚举，而是从 JD 中归一化出来。

示例：

```ts
{
  functionArea: "市场/运营",
  roleFamily: "内容运营",
  specialization: "小红书 / 社媒内容"
}
```

### 2. 分桶看简历复用关系

判断是否同桶时，优先回答：

```text
同一份简历的核心卖点能不能覆盖这些职位？
```

不是只看标题是否相似。

### 3. 桶置信度和定制优先级分开

- `bucketConfidence`：这条职位放进当前桶是否稳定。
- `customPriority`：是否值得为这条职位单独改简历。

### 4. 重点定制需要解释

重点定制不能只展示分数，必须说明：

- 这条职位为什么值得定制。
- 定制简历预计提升在哪里。
- 需要前置哪些经历或关键词。
- 有哪些风险或硬伤。

## 数据结构草案

```ts
interface ResumeBucket {
  id: string
  name: string
  functionArea: string
  roleFamily: string
  specialization?: string
  jobIds: string[]
  sharedKeywords: string[]
  resumeAngle: string
  evidenceSummary: string
  confidence: number
  createdAt: string
  updatedAt: string
}
```

```ts
type ResumeStrategyKind = 'batch' | 'custom' | 'skip'

interface ResumeStrategy {
  jobId: string
  bucketId?: string
  strategy: ResumeStrategyKind
  bucketConfidence: number
  customPriority: number
  customizationLift: number
  customizationCost: number
  riskPenalty: number
  reason: string
  suggestedResumeAngle: string
}
```

```ts
interface ResumeDraft {
  id: string
  profileId: string
  bucketId: string
  title: string
  summary: string
  skillGroups: Array<{ category: string; items: string[] }>
  workExperiences: Array<{ title: string; subtitle?: string; bullets: string[] }>
  projectExperiences: Array<{ title: string; subtitle?: string; bullets: string[] }>
  educationExperiences: string[]
  targetJobs: string[]
  keywords: string[]
  generatedAt: string
  provider: string
  model: string
  promptVersion: string
}
```

## AI 简历草稿规则

- 简历策略页只自动计算分桶，不自动生成简历正文。
- 用户需要在某个桶内点击 `生成 AI 简历`，才会把画像、桶和目标职位发送给 AI Provider。
- AI 只生成结构化 `ResumeDraft`，不直接生成 HTML / PNG / PDF。
- 模板层负责把同一份 `ResumeDraft` 渲染成 HTML 和打印版 PDF。
- 未生成合格 `ResumeDraft` 前，PDF 下载按钮禁用。
- 如果 AI 返回的草稿缺少可渲染的模板栏目内容，本次生成失败并提示用户补充画像或重新生成。
- Prompt 明确允许适当包装和语言美化，但只能改写用户已提供的事实。
- 禁止编造不存在的公司、学历、证书、项目、任职时间、量化结果或工作成果。
- `ResumeDraft` 存入 `chrome.storage.local.resumeDraftsByBucket`，重新打开插件后保留。
- 用户点击 `重新生成` 简历策略时，清空旧的 AI 简历草稿，避免新职位仍使用旧内容。
- 用户保存或 AI 拆解个人画像时保留已有 AI 简历草稿；职位、分析和简历产物只由明确的“清除数据”入口一次性删除。

## 参考项目定位

`hua1995116/react-resume-site` 只作为参考项目，不作为运行时依赖。

借鉴内容：

- 中文简历模板体系：优先做适合国内招聘平台和 ATS 初筛的中文 A4 单页模板。
- 模板与数据分离：统一数据入口固定为 `ResumeDraft` / `ResumeViewModel`，模板只负责渲染。
- HTML 渲染链路：同一份 HTML 同时服务预览、打印和后续 Playwright PDF 导出。
- 智能一页：通过 AI Prompt 和渲染前归一化限制内容长度，而不是依赖 PDF 自动缩放。

不借鉴内容：

- Markdown 编辑器。
- 在线排版编辑器。
- 用户系统。
- 云存储。
- 历史版本。
- 模板编辑器。

当前代码实现：

- `src/resume/index.ts` 负责分桶、AI 草稿、单页长度限制和 `ResumeViewModel`。
- `src/resume/templates.ts` 负责 3 个模板、模板预览图和 HTML 文档输出。
- 模板选择在简历策略页以图片卡片展示，不向普通用户暴露模板字段、ID 或配置。
- 当前模板来自 `xriley/Orbit-Theme` 颜色四 / 颜色六，以及用户提供的本地 HTML 模板。
- 当前模板均支持照片。
- 后续新增模板只扩展模板注册表，不修改 AI Prompt 输出结构。
- PDF 正文主体来自 AI 生成的 `ResumeDraft`；姓名、照片、电话、邮箱、年龄、城市和教育 / 证书来自用户画像事实。程序不拼接求职方向、薪资或目标职位列表。

## UI 草案

已新增 `简历策略` 主工作流页。

页面结构：

- Hero：简历桶数量、可批量投数量、重点定制数量。
- 模板选择：展示 3 张简历预览图片，用户点击图片选择模板。
- 简历桶列表：顶部一行展示桶名、简历生成状态和置信度百分比。
- 简历桶卡片默认折叠，折叠后只保留桶名、简历生成状态和置信度百分比。
- 重点定制列表：展示职位名、公司、定制理由、优先级。
- 桶内职位直接展示岗位、薪资、地点、打开链接和“已投递”勾选。
- 对应职位区域支持独立折叠，折叠后显示 `已投 n/总数`。
- 每个桶主 UI 提供 `生成 / 重新生成` 和 `下载 PDF` 两个操作。
- PDF 通过浏览器打印对话框保存。
- 简历策略必须由用户点击生成，不自动生成或自动刷新覆盖。
- 简历策略生成状态需要持久化，用户重新打开插件时保留上次状态。

## 投递状态

投递状态只记录用户本地操作，不代表招聘平台真实状态。

规则：

- 用户在职位行勾选“已投”后，职位 ID 写入 `chrome.storage.local.appliedJobIds`。
- 已投职位在同一个简历桶中自动排到最后，且只移动当前职位行，不刷新整个页面。
- 用户取消勾选后，该职位重新按更新时间参与排序。
- 该状态不写入原始 Job 表，避免污染采集数据。

## HTML 与 PDF 渲染

渲染必须在本地完成，不上传到服务器。

统一链路：

```text
ResumeDraft
↓
ResumeViewModel
↓
HTML Template
↓
HTML Document
↓
浏览器打印 / Playwright PDF
```

约束：

- 不依赖远程字体。
- 不依赖远程图片。
- 不调用服务器生成截图。
- 默认 A4 竖版比例。
- 插件内当前使用浏览器打印保存 PDF。
- HTML Document 必须保持 Playwright 可渲染，后续如增加本地 Node 导出服务，可复用同一份 HTML。
- 智能一页限制由 AI Prompt 和渲染前归一化共同保证：工作经历最多 3 项，项目经历最多 3 项，每项最多 3 条，每条最多 55 字。

## 官方生成服务

- 官方模式调用 `POST /v1/resume-generation`，只发送画像、目标职位、简历桶和模板规划。
- 插件不发送模型名，模型与 Prompt 由 Model API 管理。
- 每次成功生成一份简历扣 3 个求职助手额度，生成失败返还 3 个额度。

## 非目标

- 不自动投递。
- 不自动提交招聘网站表单。
- 不自动替用户发送简历。
- 不默认上传完整简历文件。
- 不把 AI 分桶结果当成绝对判断。
- 不做 DOCX 导出。
- 不在插件内直接生成二进制 PDF 文件。

## 验收标准

- 能基于已分析职位生成简历桶。
- 能识别可共用同一份简历的职位集合。
- 能识别重点定制职位。
- 每个桶和重点定制结论都有自然语言解释。
- 简历策略由用户点击生成。
- 每个桶的 AI 简历正文由用户点击生成。
- AI 简历草稿可适当美化表达，但不能编造用户事实。
- 每个桶的卡片默认折叠，折叠后仅显示桶名、简历生成状态和置信度百分比。
- 每个桶的职位列表可折叠，折叠后显示已投进度。
- 每个桶的职位列表展开后展示岗位、薪资、地点、打开链接和已投勾选。
- 每个职位可勾选“已投”，已投职位自动排到桶内最后。
- 每个桶能生成 HTML 简历。
- 每个桶主 UI 只展示下载 PDF。
- 个人画像入口仍在右上角，不占用主工作流 Tab。
