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

v0.3 不做自动投递，也不替用户自动提交申请。它负责给出简历策略、简历桶和定制建议，并把选定简历桶生成可下载的图片简历。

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
- 支持下载 PNG 图片简历。
- 支持下载完整 HTML 简历文件，用户可以用浏览器打印成 PDF。

### 4.2 不做

- 不自动投递。
- 不自动提交招聘网站表单。
- 不自动替用户发送简历。
- 不默认上传完整简历文件。
- 不把岗位族写死为某个用户的行业分类。
- 不承诺 AI 判断等同于真实录用概率。
- 不在 v0.3 做 DOCX / PDF 导出。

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
- 每个简历桶提供 `PNG` 和 `HTML` 下载按钮。

个人画像继续放在右上角入口，不占用主工作流 Tab。

## 11. 图片简历生成

### 11.1 简历 HTML

每个简历桶必须能生成一份独立 HTML 简历稿。

简历稿包含：

- 候选人名称。
- 目标方向。
- 简历摘要。
- 命中该桶的核心关键词。
- 用户已有技能和优势。
- 该桶对应的目标职位证据。

HTML 必须使用内联样式或可序列化样式，确保可以在 Chrome Extension popup 中稳定转成图片。

### 11.2 图片与 HTML 下载

v0.3 采用浏览器本地生成，不上传到服务器。

PNG 使用 Canvas 原生绘制简历画面，避免 Chrome Extension 中 `foreignObject` 导致的 tainted canvas。

HTML 使用完整文档下载，方便用户打开后自行打印成 PDF：

```text
Resume Data
↓
Canvas PNG / HTML Document
↓
Blob
↓
下载文件
```

输出约束：

- 默认 A4 竖版比例。
- 白色背景。
- 不依赖远程字体、远程图片或第三方 CDN。
- PNG 保留清晰文字。
- HTML 文件可直接打开，并通过浏览器打印为 PDF。

## 12. 验收标准

- 已分析职位可以生成 1 个或多个简历桶。
- 每个桶能解释为什么这些职位可共用一份简历。
- 每条职位都有 `batch | custom | skip` 简历策略。
- 重点定制职位有明确原因，而不是只给分数。
- UI 能展示“哪些职位适合共用同一份简历”。
- UI 能展示每个简历桶对应的职位，并提供打开职位链接。
- 每个简历桶可以生成 HTML 简历。
- 用户可以下载 PNG 图片简历。
- 用户可以下载 HTML 简历文件，用浏览器打印为 PDF。
- 下载动作在本地完成，不依赖服务器。
- 不自动投递，不自动提交申请。
