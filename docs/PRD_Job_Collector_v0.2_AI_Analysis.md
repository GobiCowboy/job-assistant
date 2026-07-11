# Job Collector AI 分析 PRD v0.2

## 1. 版本定位

v0.2 的目标不是继续增加招聘平台，而是先验证 Job Collector 的核心价值闭环：

```text
职位数据库
↓
AI 分析
↓
投递优先级
↓
用户决策
```

v0.1 已经证明“职位能被采集、去重、保存和导出”。v0.2 要证明“这些职位数据能帮助用户判断哪些值得投”。

## 2. 产品方向调整

原规划：

- v0.2：Boss Adapter
- v0.3：AI 分析

调整后：

- v0.2：AI 分析
- v0.3：Boss Adapter

原因：

- 当前最重要的风险不是平台数量，而是 AI 分析能否基于已采集职位产生有用判断。
- 如果分析闭环不成立，新增 Boss 只会增加更多未被使用的数据。
- 智联单平台已经足够验证职位分析、技能统计和投递排序。

## 3. 一句话目标

v0.2 让 Job Collector 从“职位采集器”变成“职位筛选和投递决策助手”。

## 4. 用户目标

用户打开本地职位库后，希望快速知道：

- 哪些职位最值得投。
- 这个职位主要要求什么。
- 自己匹配哪些要求。
- 自己缺哪些技能或经验。
- 这批职位里高频技能是什么。
- 下一步应该优先准备什么简历方向。

## 5. v0.2 范围

### 5.1 要做

- 新增用户画像 `CandidateProfile`。
- 新增单职位 AI 分析 `JobAnalysis`。
- 新增批量技能统计 `SkillInsight`。
- 支持对已采集职位手动触发分析。
- 支持批量分析当前职位库。
- 分析结果本地保存。
- Popup 展示分析摘要和推荐投递优先级。
- 导出 JSON / CSV 时可包含分析结果。

### 5.2 不做

- 不自动投递。
- 不自动填写表单。
- 不自动生成简历。
- 不自动生成求职信。
- 不接 Boss Adapter。
- 不做职位 CRM。
- 不做云同步。
- 不在没有用户确认的情况下把数据发送给 AI Provider。

## 6. 核心原则

### 6.1 AI 是分析层，不是采集层

AI 只处理已经进入本地 `jobs` 表的数据。

AI 不参与：

- 页面监听。
- 招聘网站请求。
- Parser。
- Merge。
- 自动 Hover。

### 6.2 结构化输出优先

v0.2 不把 AI 结果只保存为一段自然语言。

每次分析必须输出机器可读结构，类似 `career-ops` 的 `Machine Summary` 思路。

人看的解释可以有，但程序依赖结构化字段。

### 6.3 本地优先，可替换 Provider

AI Provider 必须可替换。

优先顺序：

1. 本地模型服务。
2. 用户显式配置的云端模型。

Chrome Extension 不直接硬编码任何 API Key。

### 6.4 用户确认原则

任何会把职位数据、简历数据或用户画像发送到外部模型服务的动作，都必须由用户主动触发。

默认不自动分析。

## 7. 用户流程

### 7.1 首次配置用户画像

```text
打开插件
↓
进入 AI 分析设置
↓
填写目标岗位、城市、薪资、技能、简历摘要
↓
保存 CandidateProfile
```

v0.2 的用户画像保持轻量，不要求用户上传完整简历。

### 7.2 单职位分析

```text
职位已入库
↓
用户点击“分析这个职位”
↓
生成 AI 请求
↓
AI 返回结构化 JobAnalysis
↓
保存到 IndexedDB
↓
Popup 展示评分、建议和缺口
```

### 7.3 批量分析

```text
职位库已有多条职位
↓
用户点击“分析全部未分析职位”
↓
按队列逐条分析
↓
保存每条 JobAnalysis
↓
生成 SkillInsight
↓
按推荐优先级展示职位
```

### 7.4 批量技能统计

```text
读取全部 Job + JobAnalysis
↓
统计高频技能
↓
统计缺口技能
↓
输出技能分布和准备建议
```

## 8. 数据模型

### 8.1 CandidateProfile

```ts
interface CandidateProfile {
  id: string
  name?: string
  profilePhotoDataUrl?: string
  age?: string
  phone?: string
  email?: string
  currentCity?: string
  targetRoles: string[]
  targetCities: string[]
  remotePreference: 'remote' | 'hybrid' | 'onsite' | 'any'
  salaryExpectation?: string
  skills: string[]
  strengths: string[]
  workExperiences: string[]
  projectExperiences: string[]
  educationExperiences: string[]
  avoidKeywords: string[]
  resumeSummary: string
  createdAt: string
  updatedAt: string
}
```

说明：

- `resumeSummary` 是 v0.2 的简历输入，不上传完整简历。
- `avoidKeywords` 用于过滤用户明确不想要的岗位，例如长期驻场、销售性质、外包等。

### 8.2 JobAnalysis

```ts
interface JobAnalysis {
  id: string
  jobId: string
  profileId: string
  scoreOverall: number
  recommendation: 'apply' | 'consider' | 'skip'
  roleType: string
  matchedSkills: string[]
  missingSkills: string[]
  hardStops: string[]
  softGaps: string[]
  strengths: string[]
  risks: string[]
  salaryFit: 'low' | 'ok' | 'good' | 'unknown'
  locationFit: 'match' | 'acceptable' | 'mismatch' | 'unknown'
  summary: string
  nextAction: string
  confidence: 'low' | 'medium' | 'high'
  provider: string
  model: string
  promptVersion: string
  analyzedAt: string
}
```

### 8.3 SkillInsight

```ts
interface SkillInsight {
  id: string
  profileId: string
  jobCount: number
  generatedAt: string
  topRequiredSkills: Array<{
    skill: string
    count: number
    percentage: number
  }>
  topMissingSkills: Array<{
    skill: string
    count: number
    percentage: number
  }>
  recommendedFocus: string[]
}
```

### 8.4 AnalysisRun

```ts
interface AnalysisRun {
  id: string
  profileId: string
  status: 'queued' | 'running' | 'completed' | 'failed' | 'cancelled'
  totalJobs: number
  completedJobs: number
  failedJobs: number
  startedAt: string
  finishedAt?: string
  error?: string
}
```

## 9. AI Prompt 输出协议

v0.2 的 Prompt 必须要求模型输出 JSON。

示例：

```json
{
  "scoreOverall": 4.2,
  "recommendation": "apply",
  "roleType": "AI 产品经理",
  "matchedSkills": ["产品设计", "AI 工具使用", "业务流程梳理"],
  "missingSkills": ["B 端增长经验"],
  "hardStops": [],
  "softGaps": ["缺少同类 SaaS 商业化案例"],
  "strengths": ["一线业务经验和独立交付能力匹配"],
  "risks": ["岗位可能更偏销售支持"],
  "salaryFit": "ok",
  "locationFit": "acceptable",
  "summary": "这个岗位适合作为 AI + 传统行业产品方向的投递目标。",
  "nextAction": "优先准备一版强调排单系统和业务流程数字化的简历。",
  "confidence": "medium"
}
```

规则：

- `scoreOverall` 范围为 0 到 5。
- `recommendation` 只能是 `apply`、`consider`、`skip`。
- 不允许编造用户没有的经历。
- 缺少信息时降低 `confidence`。
- 输出必须可被 `JSON.parse` 解析。

## 10. 系统架构增量

```text
Job
↓
AI Analysis Layer
Prompt Builder
↓
AI Provider Adapter
Local / Cloud
↓
JobAnalysis
↓
SkillInsight
↓
Popup / Export
```

新增模块：

- `Candidate Profile`
- `Prompt Builder`
- `AI Provider Adapter`
- `Analysis Queue`
- `Analysis Storage`
- `Insight Aggregator`

## 11. AI Provider 设计

Provider 接口：

```ts
interface AiProvider {
  id: string
  analyzeJob(input: AnalyzeJobInput): Promise<JobAnalysisResult>
}
```

v0.2 只要求先接通一个 Provider。

推荐优先级：

1. 本地 HTTP 模型服务，例如 `http://localhost:xxxx`。
2. 云端模型服务，作为后续可选配置。

配置要求：

- Provider 地址写入本地设置。
- API Key 不写死在代码中。
- Popup 必须明确告诉用户分析会使用哪个 Provider。

## 12. UI 设计

v0.2 Popup 不做复杂仪表盘，只增加必要入口。

```text
本地职位库

采集状态
已保存职位：152
详情完整：117
待补详情：35

AI 分析
已分析：42
推荐投递：12
可考虑：21
建议跳过：9

分析未分析职位
查看技能统计

职位预览
职位卡片：
- 推荐投递 / 可考虑 / 建议跳过
- 匹配分
- 缺口技能
```

## 13. 存储设计

IndexedDB 新增表：

| 表 | 主键 | 索引 |
|----|------|------|
| `candidateProfiles` | `id` | `updatedAt` |
| `jobAnalyses` | `id` | `jobId`, `profileId`, `recommendation`, `scoreOverall`, `analyzedAt` |
| `skillInsights` | `id` | `profileId`, `generatedAt` |
| `analysisRuns` | `id` | `profileId`, `status`, `startedAt` |

唯一性规则：

```text
jobId + profileId + promptVersion
```

同一职位、同一画像、同一 Prompt 版本，只保留最新分析结果。

## 14. 验收标准

### 14.1 单职位分析

- 能对一条已采集职位生成 `JobAnalysis`。
- 分析结果能保存并刷新后保留。
- 分析结果能展示在职位卡片上。
- 模型输出非法 JSON 时有错误提示，不污染数据。

### 14.2 批量分析

- 能批量分析未分析职位。
- 批量任务可取消。
- 单条失败不影响其他职位继续分析。
- 能统计已分析、失败、待分析数量。

### 14.3 技能统计

- 能输出高频岗位技能。
- 能输出高频缺口技能。
- 能按百分比展示。

### 14.4 边界

- 不自动投递。
- 不自动填写表单。
- 不主动采集新职位。
- 用户未点击分析前，不向 AI Provider 发送数据。

## 15. 和 career-ops 的借鉴关系

借鉴：

- 用户画像和系统规则分层。
- 结构化 `Machine Summary` 思路。
- 单职位分析先于批量模式分析。
- 分析结果既给人看，也给程序继续统计。

不借：

- 大型 CLI 工作流。
- PDF 简历生成。
- Playwright 求职流程。
- 完整 A-G 深度报告。
- 自动化申请流程。

Job Collector 的 v0.2 要更轻：

```text
先判断值不值得投
再决定是否生成简历
最后才进入投递管理
```

## 16. 后续版本关系

- v0.2：AI 分析闭环。
- v0.3：Boss Adapter，扩大职位来源。
- v0.4：AI 简历匹配与简历版本推荐。
- v0.5：职位 CRM 和投递状态管理。
- v0.6+：半自动投递辅助，但提交动作必须用户确认。
