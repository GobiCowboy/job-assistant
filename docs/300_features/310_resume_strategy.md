# 310 Resume Strategy

最后更新：2026-07-04

## 功能目标

在职位完成 AI 分析后，进一步判断“哪些职位可以共用同一份简历”和“哪些职位值得单独定制”。

该功能服务于所有用户，不能写死某个行业或个人的岗位族。

最终用户应该可以从某个简历桶直接下载图片简历，图片格式只保留 PNG；同时提供 HTML 下载，方便用户自行打印成 PDF。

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
- 每个桶的共用关键词、简历主卖点和解释
- 重点定制职位列表
- 每个桶对应的一份 HTML 简历稿
- HTML 简历稿导出的 PNG 文件
- 可直接打开和打印的 HTML 简历文件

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

## UI 草案

已新增 `简历策略` 主工作流页。

页面结构：

- Hero：简历桶数量、可批量投数量、重点定制数量。
- 简历桶列表：展示桶名、职位数、共用关键词、主卖点。
- 重点定制列表：展示职位名、公司、定制理由、优先级。
- 桶详情：展示可共用职位、建议简历标题、摘要方向、关键词。
- 每个桶提供 `PNG` 和 `HTML` 两个下载按钮。

## 图片与 HTML 下载

图片导出必须在本地完成。

PNG 导出不使用 `foreignObject`，避免 Chrome Extension 中出现 tainted canvas。当前采用 Canvas 原生绘制同版简历视觉稿。

HTML 下载链路：

```text
简历 HTML
↓
完整 HTML 文档
↓
浏览器下载
```

约束：

- 不依赖远程字体。
- 不依赖远程图片。
- 不调用服务器生成截图。
- 默认 A4 竖版比例。
- PNG 文件名包含简历桶名称。
- HTML 文件名包含简历桶名称，用户可打开后使用浏览器打印为 PDF。

## 非目标

- 不自动投递。
- 不自动提交招聘网站表单。
- 不自动替用户发送简历。
- 不默认上传完整简历文件。
- 不把 AI 分桶结果当成绝对判断。
- 不做 DOCX / PDF 导出。

## 验收标准

- 能基于已分析职位生成简历桶。
- 能识别可共用同一份简历的职位集合。
- 能识别重点定制职位。
- 每个桶和重点定制结论都有自然语言解释。
- 每个桶能生成 HTML 简历。
- 每个桶可以下载 PNG 图片简历。
- 每个桶可以下载 HTML 简历文件，用于浏览器打印 PDF。
- 个人画像入口仍在右上角，不占用主工作流 Tab。
