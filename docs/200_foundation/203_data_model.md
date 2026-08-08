# 203 数据模型

最后更新：2026-07-17

## 设计原则

- Job 是最终业务数据。
- RawCapture 是原始响应，便于回溯和重跑 Parser。
- ParsedRecord 是中间结果，便于调试和合并。
- Job 唯一性必须来自 `platform + platformJobId`。
- 缺失 `platformJobId` 的数据不得写入 Job 表。

## Job

最终统一职位模型。

```ts
interface Job {
  id: string
  platform: string
  platformJobId: string
  companyId?: string
  title: string
  company: string
  companySize?: string
  industry?: string
  salary: string
  city: string
  district: string
  education: string
  experience: string
  employmentType?: string
  jobType?: string
  recruitNumber?: number
  latitude?: string
  longitude?: string
  skills: string[]
  description: string
  welfare: string[]
  publishTime: string
  url: string
  detailCaptured: boolean
  firstCapturedAt: string
  lastUpdatedAt: string
  rawSummaryId?: string
  rawDetailId?: string
}
```

### Job 唯一键

```text
platform + platformJobId
```

智联招聘：

```text
platform = zhilian
platformJobId = positionNumber
```

`id` 建议由唯一键派生：

```text
zhilian:<positionNumber>
```

## RawCapture

原始响应记录。

```ts
interface RawCapture {
  id: string
  platform: string
  url: string
  method: string
  responseType: string
  responseBody: unknown
  capturedAt: string
  source: 'fetch' | 'xhr'
}
```

用途：

- 保留原始 JSON。
- Parser 出错时可回放。
- 平台字段变化时可排查。

## ParsedRecord

Parser 输出的中间记录。

```ts
type ParsedRecordType = 'job_summary' | 'job_detail'

interface ParsedRecord {
  id: string
  platform: string
  platformJobId: string
  type: ParsedRecordType
  rawCaptureId: string
  parsedAt: string
  payload: JobSummary | JobDetail
}
```

## JobSummary

列表页职位摘要。

```ts
interface JobSummary {
  platform: string
  platformJobId: string
  companyId?: string
  title: string
  company: string
  salary: string
  city: string
  district: string
  education: string
  experience: string
  employmentType?: string
  welfare: string[]
  publishTime: string
  url: string
}
```

## JobDetail

详情页职位信息。

```ts
interface JobDetail {
  platform: string
  platformJobId: string
  companyId?: string
  companySize?: string
  industry?: string
  title: string
  company: string
  salary: string
  city: string
  district: string
  education: string
  experience: string
  employmentType?: string
  jobType?: string
  recruitNumber?: number
  latitude?: string
  longitude?: string
  description: string
  skills: string[]
  welfare: string[]
  publishTime: string
  url: string
}
```

## 已确认的智联详情字段

根据 `position-detail-new` 实际响应，当前已确认并接入的字段包括：

- `positionNumber / number`
- `positionName / name`
- `companyName`
- `companyNumber`
- `companySize`
- `industryNameLevel`
- `salary60`
- `positionWorkCity / workCity`
- `positionCityDistrict / cityDistrict`
- `education`
- `positionWorkingExp / workingExp`
- `workType / emplType`
- `jobTypeLevelName`
- `recruitNumber`
- `latitude`
- `longitude`
- `skillLabel`
- `jobDescPC / jobDesc`
- `welfareLabel`
- `positionPublishTime / publishTime`
- `positionUrl`

当前说明：

- 详情字段已经按真实响应接入。
- 列表字段解析已经实现第一版启发式映射，并支持从 `search` 家族接口里按响应体内容识别职位列表。
- 后续仍以真实浏览抓到的列表样本继续校正字段映射为准。

## AutoHoverState

自动 Hover 运行状态。

```ts
interface AutoHoverState {
  enabled: boolean
  running: boolean
  total: number
  completed: number
  skipped: number
  failed: number
  startedAt?: string
  stoppedAt?: string
  stopReason?: string
}
```

## CandidateProfile

AI 分析使用的用户画像。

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

### ProfileModule

```ts
type ProfileModuleId =
  | 'personal'
  | 'work'
  | 'projects'
  | 'education'
  | 'skills'
  | 'summary'

type ProfileModuleStatus = 'pending' | 'in_progress' | 'completed'

interface ProfileModuleProgress {
  id: ProfileModuleId
  status: ProfileModuleStatus
  completedFields: number
  requiredFields: number
}
```

`ProfileModuleProgress` 是从 `CandidateProfileDraft` 计算的视图模型，不单独持久化，不接受用户手动勾选。

## ResumeDraft

AI 生成的结构化简历草稿，用于同一份内容渲染 HTML、PNG 和浏览器打印版 PDF。

AI 可以对已有经历做适当包装和语言美化，但不得编造不存在的公司、学历、证书、项目、任职时间、量化结果或工作成果。

```ts
interface ResumeDraft {
  id: string
  profileId: string
  bucketId: string
  title: string
  summary: string
  skillGroups: Array<{
    category: string
    items: string[]
  }>
  workExperiences: Array<{
    title: string
    subtitle?: string
    bullets: string[]
  }>
  projectExperiences: Array<{
    title: string
    subtitle?: string
    bullets: string[]
  }>
  educationExperiences: string[]
  targetJobs: string[]
  keywords: string[]
  generatedAt: string
  provider: string
  model: string
  promptVersion: string
}
```

当前持久化：

- `ResumeDraft` 暂存于 `chrome.storage.local.resumeDraftsByBucket`。
- key 为 `bucketId`。
- 保存画像不会删除旧草稿；只有明确的“清除数据”操作才允许删除职位、分析和简历持久化结果。

## AiSettings

```ts
interface AiSettings {
  providerId: string
  providerLabel: string
  baseUrl: string
  apiKey: string
  model: string
  activeMode?: 'official' | 'custom'
  officialProfile?: OfficialAiProfile
  customProfile?: AiProviderProfile
}
```

- 官方模式中 `model` 为空，模型由 Model API 托管。
- 自定义 Provider 模式中 `model` 必填。
- 官方和自定义配置分别持久化，切换 Tab 或启用其中一方不会清空另一方。
- `connectionStatus`、`lastTestedAt` 和 `lastTestError` 按 Profile 保存，重新进入页面仍保留测试状态。
- `OfficialAiProfile` 保存匿名 `accountId`、`keyPrefix`、`remainingCredits` 和余额更新时间。
- `apiKey` 只保存在 IndexedDB `settings` Store，不进入 Job、分析导出或日志。
- API Key 对应 Model API 的匿名钱包；插件只保存不具备登录能力的服务器 `accountId` 用于展示，不建立账号体系。

## 匿名体验本地状态

`chrome.storage.local` 保存以下非账号状态：

- `jobAssistantTrialInstallId`：首次生成的随机 UUID，用于服务端幂等恢复同一钱包；普通清空数据不删除。
- `jobAssistantTrialDenied`：同设备已经领取时停止自动重试。
- `jobAssistantTrialNextAttemptAt`：网络、IP配额或临时服务失败时的一小时退避时间。

设备信号仅在领取请求时临时构造，不落本地库。服务端只保存安装、设备和 IP 的 HMAC 摘要。该状态只属于 Job Collector，不与 SubForge 共享。

## 外部数据边界

| 数据 | 是否上传官方服务 | 说明 |
|------|------------------|------|
| API Key | 请求 Header | 只用于鉴权 |
| 随机安装 ID、轻量设备信号 | 首次体验领取时 | `/job-assistant/trial`；不包含用户业务内容 |
| 当前职位与画像 | 用户触发分析时 | `/job-analysis` |
| 简历桶、目标职位、画像、模板规划 | 用户触发生成时 | `/resume-generation` |
| 当前画像模块文本 | 用户触发润色时 | `/profile-enhancement` |
| RawCapture 和完整职位库 | 否 | 保持本地 |
| 用户编辑后的 ResumeDocument | 否 | 保持本地 |

## ResumeDocument

用户可编辑的简历工作稿。

```ts
interface ResumeDocument {
  id: string
  bucketId: string
  sourceDraftId: string
  templateId: string
  title: string
  content: Record<string, unknown>
  version: number
  createdAt: string
  updatedAt: string
}
```

当前持久化：

- `chrome.storage.local.resumeDocumentsByBucket`
- key 为 `bucketId`
- `content` 为受约束 Tiptap JSON
- 模板输出前通过转换层生成 `ResumeDraft`

## JobAnalysis

单个职位的 AI 分析结果。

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

唯一性建议：

```text
jobId + profileId + promptVersion
```

## SkillInsight

批量职位分析后的技能统计。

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

## AnalysisRun

批量分析任务状态。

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

## IndexedDB 建议表

| 表 | 主键 | 索引 |
|----|------|------|
| `rawCaptures` | `id` | `platform`, `capturedAt`, `source` |
| `parsedRecords` | `id` | `platform`, `platformJobId`, `type`, `rawCaptureId` |
| `jobs` | `id` | unique `platform + platformJobId`, `platform`, `detailCaptured`, `lastUpdatedAt` |
| `settings` | `key` | 无 |
| `candidateProfiles` | `id` | `updatedAt` |
| `jobAnalyses` | `id` | `jobId`, `profileId`, `recommendation`, `scoreOverall`, `analyzedAt` |
| `skillInsights` | `id` | `profileId`, `generatedAt` |
| `analysisRuns` | `id` | `profileId`, `status`, `startedAt` |

## 生命周期

```text
RawCapture
↓
ParsedRecord
↓
Job
↓
JobAnalysis
↓
Export JSON / CSV
```

## 数据异常处理

| 异常 | 处理 |
|------|------|
| 缺失 `platformJobId` | 不写入 Job，保留 RawCapture |
| Parser 无法识别 | 不生成 ParsedRecord |
| Summary 和 Detail 字段冲突 | 优先保留 Detail，更新 `lastUpdatedAt` |
| 重复 Job | 更新已有记录，不创建新记录 |
