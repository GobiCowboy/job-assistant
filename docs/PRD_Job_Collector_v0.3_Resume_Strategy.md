# Job Collector 简历策略 PRD v0.3

## 1. 版本定位

v0.3 的目标是把 v0.2 的“职位是否值得投”继续推进到“应该用哪份简历投”。

```text
职位数据库
↓
AI 分析
↓
职位推荐 / 跳过
↓
简历分桶 / 定制优先级
↓
用户决定生成或调整哪一版简历
```

v0.3 不做自动投递，也不替用户自动提交申请。它负责给出简历策略、简历桶和定制建议，并在用户点击后为选定简历桶生成结构化 AI 简历草稿，再渲染为主 UI 可下载的浏览器打印版 PDF。

## 2. 一句话目标

v0.3 让 Job Collector 从“职位筛选助手”升级为“简历投递策略助手”。

## 3. 用户目标

用户完成职位分析后，希望快速知道：

- 哪些职位可以共用同一份简历。
- 哪些职位值得单独定制简历。
- 每个简历桶应该突出哪些关键词、经历和卖点。
- 哪些职位虽然看起来不错，但定制成本高或风险太大。
- 下一步应该先准备哪几版简历。

## 4. v0.3 范围

### 4.1 要做

- 基于已分析职位生成简历桶 `ResumeBucket`。
- 为每条职位生成简历策略 `batch | custom | skip`。
- 为每条职位输出 `bucketConfidence`，判断它放入某个简历桶是否稳定。
- 为每条职位输出 `customPriority`，判断是否值得单独定制。
- 展示每个简历桶包含的职位数量、共用关键词和简历卖点。
- 展示重点定制职位列表和定制理由。
- 为每个简历桶生成简历 HTML 模板建议，而不是直接自动投递。
- 用户点击后为每个简历桶生成结构化 AI 简历草稿 `ResumeDraft`。
- AI 草稿允许适当包装和语言美化，但不得编造用户未提供的事实。
- 未生成合格 `ResumeDraft` 前，不允许下载 PDF。
- AI 草稿缺少可渲染的模板栏目内容时，生成失败并提示用户重新生成或补充画像。
- 支持从插件直接打开打印版并保存为 PDF。
- 支持用户手动生成简历策略，避免进入页面后自动生成。
- 支持记录每个职位是否已投递，并把已投职位局部移动到桶内最后，不刷新整个页面。

### 4.2 不做

- 不自动投递。
- 不自动提交招聘网站表单。
- 不自动替用户发送简历。
- 不默认上传完整简历文件。
- 不把岗位族写死为某个用户的行业分类。
- 不承诺 AI 判断等同于真实录用概率。
- 不在 v0.3 做 DOCX 导出。
- 不在插件内直接生成二进制 PDF 文件，PDF 通过浏览器打印保存。

## 5. 核心原则

### 5.1 面向所有用户，不写死岗位族

`roleFamily` 不能预设成固定行业列表，例如“质量 / 制程 / 医疗器械”。

系统应从职位标题、职责、技能、行业语境和硬性要求中动态归一化岗位能力类别。

示例：

```ts
{
  functionArea: "技术研发",
  roleFamily: "前端开发",
  specialization: "React / Web 应用",
  coreSkills: ["React", "TypeScript", "性能优化"]
}
```

### 5.2 桶解决复用，定制解决投入

- `bucketConfidence` 判断：这条职位是否适合同一个简历桶。
- `customPriority` 判断：这条职位是否值得单独改简历。

这两个分数不能混用。

### 5.3 简历桶的本质是“同一份简历能否覆盖主要卖点”

分桶不只看职位名称相似。

必须综合：

- 岗位能力类别。
- 核心技能。
- 工作职责。
- 行业语境。
- 资历层级。
- 硬性门槛。
- 简历主卖点。

### 5.4 AI 生成内容必须有事实边界

AI 简历草稿的职责是把用户画像和职位桶改写成更适合 HR 初筛的简历表达，不是替用户发明履历。

Prompt 必须明确：

- 可以基于已有经历做适当包装和语言美化。
- 可以把口语化描述改写为更职业的简历语言。
- 可以把职位关键词自然嵌入摘要、技能和经历 bullet。
- 禁止新增不存在的公司、学历、证书、项目、任职时间、量化结果或工作成果。
- 信息不足时使用保守措辞，例如“参与”“协助”“熟悉”，不硬写“主导”“提升 30%”。

## 6. 核心概念

### 6.1 ResumeBucket

简历桶是一组可以共用同一份简历主版本的职位。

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

### 6.2 ResumeStrategy

每条职位都需要一个简历策略。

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

### 6.3 ResumeDraft

`ResumeDraft` 是 AI 生成的结构化简历内容。模板负责渲染，AI 不直接生成 HTML。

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

### 6.4 Resume Template

`react-resume-site` 只作为参考项目，不作为依赖项目。v0.3 借鉴它的中文模板、HTML 预览、PDF 输出和智能一页思路，但不接入 Markdown 编辑器、在线排版编辑器、账号体系、云存储、历史版本或模板编辑器。

本项目模板层固定遵守：

- AI 只输出统一 `ResumeDraft`。
- 渲染层先把 `ResumeDraft` 转成 `ResumeViewModel`。
- 模板只接收 `ResumeViewModel`，输出可打印 HTML。
- 简历策略页展示 3 张模板预览图片供用户选择，不展示工程字段或模板配置。
- 3 个模板包含 `xriley/Orbit-Theme` 颜色四 / 颜色六，以及用户提供的本地 HTML 模板。
- 3 个模板均支持照片。
- PDF 正文主体来自 AI 生成的 `ResumeDraft`；姓名、照片、电话、邮箱、年龄、城市和教育 / 证书来自用户画像事实。程序不拼接求职方向、薪资或目标职位列表。
- 新增模板只扩展模板注册表，不修改 AI Prompt 和输出结构。

## 7. 分桶策略

### 7.1 先抽取职位能力画像

每条职位先从 JD 中抽取通用画像：

```ts
{
  normalizedTitle: string
  functionArea: string
  roleFamily: string
  specialization?: string
  seniority: string
  industryContext: string[]
  coreSkills: string[]
  responsibilities: string[]
  hardRequirements: string[]
}
```

### 7.2 再做动态聚类

聚类依据：

- `roleFamily` 相同或高度相近。
- `coreSkills` 高度重合。
- `responsibilities` 指向同一类工作场景。
- `industryContext` 不产生强冲突。
- `seniority` 不跨度过大。
- `hardRequirements` 没有明显互斥。

### 7.3 最后用简历卖点校验

如果同一个简历主卖点无法覆盖这组职位，就必须拆桶。

例如同属“运营”也可能拆成：

- 小红书内容运营版。
- 私域用户运营版。
- 电商活动运营版。

## 8. 重点定制策略

重点定制使用 `customPriority`，建议初始公式：

```text
customPriority =
  matchScore * 0.35 +
  opportunityValue * 0.25 +
  customizationLift * 0.25 -
  riskPenalty * 0.10 -
  customizationCost * 0.05
```

进入重点定制的建议门槛：

- `customPriority >= 0.75`
- `matchScore >= 0.65`
- `riskPenalty` 不高

重点定制适用场景：

- 高匹配、高价值，且简历轻微调整能显著提高命中。
- 桶内相似度一般，但岗位价值明显高。
- JD 有特殊关键词，用户经历中刚好有对应证据。

不应重点定制的场景：

- 岗位很好但硬性要求明显不满足。
- 需要整份简历重写，定制成本过高。
- 薪资、地点、行业或岗位性质与用户画像冲突。

## 9. 用户流程

```text
采集职位
↓
完成 AI 分析
↓
进入简历策略
↓
生成简历桶和重点定制列表
↓
用户选择一个桶
↓
查看共用关键词、简历卖点和可共用职位
↓
生成该桶的简历模板建议
```

重点定制流程：

```text
查看重点定制列表
↓
选择某条职位
↓
查看定制理由、需要前置的经历、必须命中的关键词
↓
生成定制修改建议
```

## 10. UI 方向

v0.3 建议新增一个主工作流页：

- Tab 名称：`简历策略`
- 顶部 Hero：展示桶数量、可批量投职位数量、重点定制数量。
- 中部：简历桶卡片列表。
- 底部或二级区域：重点定制职位列表。
- 每个简历桶顶部一行展示桶名、简历生成状态和置信度百分比。
- 每个简历桶默认折叠，折叠后只保留顶部一行。
- 每个简历桶提供 `生成 / 重新生成` 和 `下载 PDF` 按钮。
- 每个简历桶的职位列表支持独立折叠，折叠后显示 `已投 n/总数`。
- 每个简历桶的职位列表展开后展示岗位、薪资、地点、打开链接和“已投”勾选。
- 简历策略必须由用户点击生成。

个人画像继续放在右上角入口，不占用主工作流 Tab。

## 11. 简历渲染与 PDF

### 11.1 简历 HTML

每个简历桶必须能生成一份独立 HTML 简历稿。

简历稿包含：

- 候选人名称。
- 候选人照片（如果用户上传且模板支持照片）。
- AI 生成的简历标题。
- AI 生成的简历摘要。
- AI 生成的工作经历。
- AI 生成的项目经历。
- AI 生成的技能关键词。
- AI 生成的教育 / 证书。

简历稿不得展示：

- 目标公司列表。
- 目标岗位列表。
- 求职城市列表。
- 薪资期望列表。

HTML 必须使用内联样式或可序列化样式，确保可以在 Chrome Extension popup、浏览器打印页和后续 Playwright PDF 导出中复用。

### 11.2 PDF 下载

v0.3 采用浏览器本地生成，不上传到服务器。

主 UI 只提供 PDF 下载。内部使用完整 HTML 文档打开打印窗口，方便用户保存为 PDF：

```text
Resume Data
↓
HTML Document
↓
浏览器打印 / Playwright
↓
PDF
```

输出约束：

- 默认 A4 竖版比例。
- 白色背景。
- 不依赖远程字体、远程图片或第三方 CDN。
- HTML 打印版可直接通过浏览器保存为 PDF。
- HTML Document 必须保持 Playwright 可渲染，便于后续增加本地 Node PDF 导出服务。
- 智能一页不依赖 PDF 自动缩放，而是在 AI 输出和渲染前归一化阶段限制长度：工作经历最多 3 项，项目经历最多 3 项，每项最多 3 条，每条最多 55 字。

## 12. 验收标准

- 已分析职位可以生成 1 个或多个简历桶。
- 每个桶能解释为什么这些职位可共用一份简历。
- 每条职位都有 `batch | custom | skip` 简历策略。
- 重点定制职位有明确原因，而不是只给分数。
- UI 能展示“哪些职位适合共用同一份简历”。
- UI 能展示每个简历桶对应的职位，并提供打开职位链接。
- UI 默认折叠每个简历桶，折叠后只展示桶名、生成状态和百分比。
- UI 支持折叠每个桶内职位列表，折叠后展示已投进度。
- UI 支持勾选职位已投递，已投职位局部移动到列表最后，不刷新页面。
- 每个简历桶可以生成 HTML 简历。
- 用户可以从插件直接触发浏览器打印，并保存为 PDF。
- 下载动作在本地完成，不依赖服务器。
- 不自动投递，不自动提交申请。
