# 103 系统架构

最后更新：2026-07-17

## 总体架构

```text
Chrome Extension
        │
        ▼
Capture Layer
Fetch / XHR 监听
        │
        ▼
RawCapture
原始响应保存
        │
        ▼
Parser Layer
平台 Adapter + Parser
        │
        ▼
ParsedRecord
JobSummary / JobDetail
        │
        ▼
Merge Layer
platform + platformJobId 合并
        │
        ▼
Storage Layer
IndexedDB
        │
        ▼
AI Analysis Layer
JobAnalysis / SkillInsight
        │
        ▼
Export Layer
JSON / CSV
```

## 分层职责

### Workbench UI Layer

职责：

- React 工作台外壳和页面导航。
- 数据采集、职位分析、简历、个人画像和 API 设置页面。
- 半屏 / 最大化窗口控制。
- 通过 Runtime Client 调用 Background，不直接访问 Parser、Merge 和 IndexedDB。

### Profile Layer

- 定义六个画像模块。
- 计算模块完成状态和整体进度。
- 构造当前模块的 AI 润色输入并合并用户采用的结果。

### Resume Document Layer

- `ResumeDraft` 与 `ResumeDocument` 相互转换。
- 保存受约束富文本 JSON。
- 保持 AI 原始快照和用户工作稿分离。

### Extension Shell

职责：

- Manifest 配置。
- 权限声明。
- Background / Content Script / Popup 组合。
- Page Bridge 注入。
- 消息通信。

边界：

- 不放业务解析逻辑。
- 不直接操作职位字段。

### Capture Layer

职责：

- 在页面上下文注入 Page Bridge。
- 监听 `fetch`。
- 监听 `XMLHttpRequest`。
- 捕获用户浏览过程中已经返回的 JSON。
- 生成 RawCapture。

边界：

- 不解析业务字段。
- 不判断列表或详情。
- 不主动请求招聘网站接口。

当前实现说明：

- `Content Script` 负责注入 `page-bridge.js`。
- `Page Bridge` 运行在页面上下文，真正拦截招聘网站页面自己的 `fetch / XHR`。
- 捕获结果通过 `window.postMessage` 传回扩展，再由 Background 处理。
- 智联当前先保留 `/c/i/search/*` 与详情接口，再由 Parser 基于响应体识别列表或详情。

### Parser Layer

职责：

- 判断 RawCapture 是否属于支持平台。
- 判断响应类型：列表或详情。
- 将平台字段转换为 JobSummary / JobDetail。
- 通过 `PlatformAdapter` 注册表选择平台，不让 Background 和核心 Parser 依赖某一个招聘网站。

边界：

- 不负责存储。
- 不负责跨请求合并。
- 不负责 UI 状态。

### Merge Layer

职责：

- 根据 `platform + platformJobId` 合并 Summary 和 Detail。
- 避免重复 Job。
- 维护 `detailCaptured`、`firstCapturedAt`、`lastUpdatedAt`。

硬规则：

- 不用标题、公司、薪资等文本字段判断唯一性。
- 缺失 `platformJobId` 的记录不得写入 Job 表。

### Storage Layer

职责：

- 使用 IndexedDB 保存 RawCapture、ParsedRecord、Job。
- 为 `platform + platformJobId` 建唯一索引。
- 提供读写、更新、清空、统计接口。

边界：

- 不包含平台解析逻辑。
- 不包含 UI 逻辑。

### Auto Hover Controller

职责：

- 在用户开启后扫描当前可见职位卡片。
- 跳过已采集详情的职位。
- 按间隔触发页面内 Hover。
- 在用户操作页面时暂停。

边界：

- 不自动翻页。
- 不直接调用详情接口。
- 不绕过登录、验证码或风控。

### Export Layer

职责：

- 从 Job 表读取数据。
- 导出 JSON / CSV。

边界：

- v0.1 不导出 RawCapture。

### AI Analysis Layer

职责：

- 读取本地 `Job` 和 `CandidateProfile`。
- 官方模式构造结构化业务请求；自带 Provider 模式构造 AI Prompt。
- 调用可替换的 AI Provider。
- 保存 `JobAnalysis`。
- 汇总生成 `SkillInsight`。

边界：

- 不参与 Capture、Parser、Merge。
- 不主动请求招聘网站接口。
- 不自动投递。
- 用户未主动触发分析前，不发送职位或画像数据。

## 消息流

```text
Page Bridge 捕获响应
↓
Content Script 转发 RawCapture
↓
发送 RawCapture 到 Background
↓
Background 调用 Parser
↓
Parser 返回 ParsedRecord
↓
Merge Layer 生成或更新 Job
↓
Storage Layer 写入 IndexedDB
↓
Popup 读取统计和导出数据
```

## AI 分析流

```text
Popup 触发分析
↓
读取 Job + CandidateProfile
↓
Business Capability Adapter / Prompt Builder
↓
官方 Model API / 自带 AI Provider
↓
结构化 JSON
↓
JobAnalysis 入库
↓
SkillInsight 聚合
↓
Popup 展示投递建议
```

## 外部服务架构

```text
Employee Extension
├── 首次体验 ─────────────► Model API（Job Collector专属策略）
├── 购买页面 ─────────────► Billing
│                              │ 支付成功发放权益
│                              ▼
└── 业务 API + local API Key ► Model API ─► Aliyun
```

- Employee 保存本地业务数据和 API Key，不保存支付私钥或云模型 Key。
- Billing 只负责商品、订单、支付宝和权益履约。
- Model API 负责匿名钱包、余额、幂等计量、系统 Prompt 和云模型路由。
- Model API 的通用匿名体验基础设施按应用显式注册；Employee 只接入 Job Collector 30 次策略，不触碰 SubForge 的 Apple 体验逻辑。
- 官方模式请求体按业务接口定制；自定义 Provider 模式仍调用用户配置的 OpenAI-compatible API。

## v0.4 工作台数据流

```text
React Workbench
↓ Runtime Message
Background Orchestrator
↓
Storage / Analysis / Resume / Profile
↓
Structured Runtime Response
↓
Workbench State + Local Editor State
```

## 平台扩展方式

新增平台时，不改核心数据流。

只新增：

- Adapter 配置。
- Parser。
- DOM 选择器。
- 平台字段映射。

示例：

```text
adapters/
  zhilian/
  boss/
  liepin/
```

当前已接入 `zhilian` 和 `boss`。新增平台只需实现 `matches(url, responseBody)` 与 `parse(capture)`，并注册到 `src/adapters/index.ts`；唯一键仍统一使用 `platform + platformJobId`。

## 风险边界

- 页面 DOM 改版会影响自动 Hover。
- 平台响应字段变化会影响 Parser，但当前已从固定路径识别升级为“候选接口 + 响应体识别”。
- Capture 监听能力受浏览器扩展机制限制。
- v0.1 已验证智联主路径并接入 BOSS；后续平台仍必须通过 Adapter 注册，不得把平台分支散落到核心链路。
