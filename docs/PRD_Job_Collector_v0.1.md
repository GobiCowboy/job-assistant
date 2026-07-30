# Job Collector 职位采集器 PRD v0.1

## 1. 产品名称

Job Collector

中文名：职位采集器

## 2. 一句话定位

Job Collector 是一个职位数据采集器。它在用户正常浏览招聘网站时，捕获职位数据，并转换为统一职位模型，形成个人职位数据库，为后续 AI 分析、简历匹配和投递管理提供数据基础。

## 3. 产品背景

### 3.1 问题

当前招聘网站存在以下问题：

- 岗位数量巨大，用户难以统一管理。
- 不同平台的数据结构不同，无法直接横向比较。
- JD 不能批量沉淀、检索和分析。
- 技能要求、岗位趋势、薪资分布无法系统统计。
- 职位数据无法稳定输入给 AI，用于简历匹配、岗位分析和投递决策。

用户真正需要的第一步不是自动投递，而是建立自己的职位数据库。

### 3.2 核心判断

招聘网站是职位数据来源，但不是用户自己的数据库。

Job Collector 的核心价值是把用户浏览过程中看到的职位，沉淀成可保存、可导出、可分析、可扩展的结构化数据资产。

## 4. 产品目标

v0.1 只解决一个问题：

采集职位数据，并保存为统一格式。

### 4.1 v0.1 目标

- 支持智联招聘和 BOSS 直聘职位列表数据采集。
- 支持智联招聘和 BOSS 直聘职位详情数据采集。
- 支持自动合并列表数据和详情数据。
- 支持本地保存职位数据。
- 支持导出 JSON / CSV。
- 支持可配置的自动 Hover，用于提高详情采集效率。

### 4.2 v0.1 非目标

v0.1 不做以下能力：

- AI 分析。
- 简历生成。
- 简历匹配。
- 自动投递。
- 自动聊天。
- 职位 CRM。
- 云同步。
- 账号系统。
- 多平台统一看板。
- 自动翻页。
- 后台主动补全详情接口调用。
- 后台批量抓取。

## 5. 产品原则

### 5.1 最高原则

Job Collector 的第一阶段实现形态是浏览器插件，但产品本体不是浏览器插件，而是职位数据采集与标准化系统。

Chrome Extension 只是 v0.1 的载体。

### 5.2 Observer 优先原则

插件默认是 Observer，而不是 Spider。

插件默认只做两件事：

1. 监听用户正常浏览过程中产生的网络请求。
2. 保存和解析已经返回到浏览器的数据。

### 5.3 不主动请求原则

插件本身不主动构造、伪造或批量请求招聘网站接口。

具体约束：

- 不主动调用招聘网站职位列表接口。
- 不主动调用招聘网站职位详情接口。
- 不绕过登录、验证码、风控或平台访问限制。
- 不在用户未打开页面的情况下后台采集招聘网站数据。

### 5.4 自动 Hover 辅助原则

v0.1 允许用户主动开启自动 Hover。

自动 Hover 的定义：

插件在当前用户已打开的招聘网站页面内，按顺序模拟鼠标 Hover 当前可见职位卡片，触发网站自身的详情加载逻辑。

自动 Hover 不是直接请求接口，而是页面内交互辅助。

自动 Hover 必须满足以下边界：

- 默认关闭，需要用户手动开启。
- 只处理当前页面可见职位。
- 不自动翻页。
- 不主动请求招聘网站接口。
- 不处理验证码、登录限制或风控拦截。
- 不对已经采集过详情的职位重复 Hover。
- 用户移动鼠标、滚动页面、切换标签页时自动暂停。
- 用户可以随时停止。
- 每个职位之间必须有采集间隔，避免高频触发页面请求。

### 5.5 数据优先原则

v0.1 优先保证：

- 数据能采集。
- 数据能合并。
- 数据能保存。
- 数据能导出。
- 数据可回溯。

v0.1 不追求：

- 详情 100% 完整。
- UI 复杂度。
- AI 能力。
- 多平台覆盖。

## 6. 第一阶段实现形态

第一阶段实现为 Chrome Extension。

用户正常打开招聘网站，插件在后台完成职位数据捕获、解析、合并、保存和导出。

## 7. 第一版支持平台

 v0.1 当前支持：

- 智联招聘
- BOSS 直聘

后续通过 Adapter 扩展：

- 猎聘
- 拉勾

## 8. 用户流程

### 8.1 默认流程

```text
打开智联招聘
↓
搜索岗位
↓
浏览岗位列表
↓
插件自动采集列表数据
↓
用户自然浏览、点击或 Hover 职位
↓
插件捕获详情数据
↓
自动合并
↓
保存到本地数据库
↓
导出 JSON / CSV
```

### 8.2 自动 Hover 流程

```text
打开智联招聘
↓
搜索岗位
↓
浏览岗位列表
↓
插件自动采集列表数据
↓
用户开启自动 Hover
↓
插件依次 Hover 当前可见职位卡片
↓
网站自然触发详情请求
↓
插件捕获详情数据
↓
自动合并
↓
保存到本地数据库
↓
导出 JSON / CSV
```

## 9. 详情采集模式

### 9.1 仅列表模式

只采集职位列表数据，不采集详情。

适用场景：

- 快速浏览大量岗位。
- 用户暂时只需要岗位标题、公司、薪资、城市等摘要信息。

### 9.2 被动观察模式

默认模式。

用户正常点击、打开详情或手动 Hover 时，如果页面产生职位详情请求，插件自动捕获。

适用场景：

- 用户希望插件尽量无感。
- 用户不希望插件自动操作页面。

### 9.3 自动 Hover 模式

可配置模式。

用户主动开启后，插件按顺序 Hover 当前页面可见职位卡片，触发详情请求。

适用场景：

- 用户希望提高详情采集效率。
- 当前招聘网站通过 Hover 加载职位详情。

### 9.4 详情页捕获模式

用户打开职位详情页时，插件捕获详情接口或页面内可解析数据。

适用场景：

- 招聘网站详情数据只能在详情页加载。
- Hover 不触发详情请求。

## 10. 自动 Hover 规则

### 10.1 开启方式

插件弹窗提供开关：

```text
自动 Hover：关闭 / 开启
```

默认值：关闭。

### 10.2 运行范围

自动 Hover 只在以下范围内运行：

- 当前浏览器 Tab。
- 当前用户打开的招聘网站页面。
- 当前页面已渲染的职位卡片。
- 当前可见列表区域内的职位。

### 10.3 暂停条件

出现以下情况时，自动 Hover 暂停：

- 用户移动鼠标。
- 用户滚动页面。
- 用户点击页面。
- 用户按键操作页面。
- 用户切换 Tab。
- 当前页面失焦。
- 当前结果页滚动到底部。
- 用户点击停止。

### 10.4 速度限制

自动 Hover 每个职位之间必须有间隔。

建议默认间隔：

```text
220ms
```

后续可在设置中开放：

```text
慢速：1200ms
标准：800ms
快速：400ms
```

v0.1 建议只提供一个默认速度，不做复杂配置。

### 10.5 去重逻辑

自动 Hover 前先判断当前职位是否已经采集详情。

如果 `detailCaptured = true`，跳过。

如果 `detailCaptured = false`，进入 Hover 队列。

### 10.6 状态展示

插件弹窗需要展示自动 Hover 状态和基础统计：

```text
自动补全详情：运行中 / 未开启
已保存职位：152
详情完整：117
待补详情：35
停止自动补全
```

## 11. 整体架构

```text
Chrome Extension
        │
        ▼
Capture Layer
监听 Fetch / XMLHttpRequest
        │
        ▼
Raw Capture
保存原始响应
        │
        ▼
Parser Layer
智联招聘 Parser
        │
        ▼
Job Model
统一职位模型
        │
        ▼
Merge Layer
列表 + 详情合并
        │
        ▼
Local Database
IndexedDB
        │
        ▼
Export
JSON / CSV
```

## 12. 模块设计

### 12.1 Capture Layer

职责：

- 监听 `fetch`。
- 监听 `XMLHttpRequest`。
- 识别疑似职位相关 JSON 响应。
- 保存原始 Response。

边界：

- Capture Layer 不解析业务字段。
- Capture Layer 不判断列表或详情。
- Capture Layer 不生成 Job。
- Capture Layer 不主动请求接口。

输出：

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

### 12.2 Parser Layer

职责：

- 判断 Raw JSON 是列表数据还是详情数据。
- 将平台原始字段转换为中间模型。
- 屏蔽不同平台字段差异。

智联招聘 Parser 输出：

- `JobSummary`
- `JobDetail`

Parser 不负责：

- 数据持久化。
- 跨请求合并。
- UI 展示。

### 12.3 Merge Layer

职责：

- 根据平台职位 ID 合并 Summary 和 Detail。
- 避免重复职位。
- 更新已有职位详情。

### 12.3.1 职位唯一性规则

职位去重必须优先使用招聘平台 JSON 返回的职位唯一 ID。

智联招聘优先使用：

```text
positionNumber
```

Job Collector 内部统一映射为：

```text
platformJobId
```

全局唯一键为：

```text
platform + platformJobId
```

去重规则：

- 不允许仅用职位标题、公司名称、薪资、城市等文本字段判断唯一性。
- 同一平台内，同一个 `platformJobId` 只能对应一条 Job。
- 不同平台即使 `platformJobId` 相同，也视为不同职位。
- 如果某条数据缺失平台职位 ID，不进入最终 Job 表，先保存在 RawCapture 或异常记录中等待排查。
- Storage Layer 必须为 `platform + platformJobId` 建立唯一约束或唯一索引。

合并规则：

- Summary 先到，创建 `Job`，`detailCaptured = false`。
- Detail 后到，根据 `platformJobId` 合并，`detailCaptured = true`。
- Detail 先到，也允许先创建 Job，再等待 Summary 补充。
- 已存在同一 `platform + platformJobId` 时，只更新原 Job，不创建新 Job。
- 新数据到达时更新 `lastUpdatedAt`。

### 12.4 Storage Layer

建议使用 IndexedDB。

原因：

- 适合保存大量 JSON。
- 支持本地持久化。
- 浏览器插件内可用。
- 后续迁移 SQLite 或 Electron 时，结构清晰。

建议保存三类数据：

- RawCapture：原始响应，便于回溯。
- ParsedRecord：解析后的中间结果，便于调试 Parser。
- Job：最终统一职位模型，便于导出和后续 AI 分析。

### 12.5 Export Layer

v0.1 支持：

- JSON
- CSV

后续支持：

- SQLite
- Excel
- Notion

v0.1 优先保证 JSON / CSV 都能稳定导出，且 JSON 可被后续脚本直接读取。

## 13. 统一数据模型

```ts
interface Job {
  id: string
  platform: string
  platformJobId: string
  title: string
  company: string
  salary: string
  city: string
  district: string
  education: string
  experience: string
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

字段说明：

- `id`：Job Collector 内部 ID，建议由 `platform + platformJobId` 派生生成。
- `platform`：平台名称，例如 `zhilian`。
- `platformJobId`：平台原始职位 ID，例如智联 `positionNumber`。
- `title`：职位名称。
- `company`：公司名称。
- `salary`：薪资文本。
- `city`：城市。
- `district`：区县或商圈。
- `education`：学历要求。
- `experience`：经验要求。
- `skills`：技能标签。
- `description`：职位描述。
- `welfare`：福利标签。
- `publishTime`：发布时间。
- `url`：职位链接。
- `detailCaptured`：是否已采集详情。
- `firstCapturedAt`：首次采集时间。
- `lastUpdatedAt`：最后更新时间。
- `rawSummaryId`：对应列表原始响应 ID。
- `rawDetailId`：对应详情原始响应 ID。

## 14. 插件页面

v0.1 插件页面保持简单。

```text
职位采集器

已保存职位：152
详情完整：117
待补详情：35

自动补全详情：未开启

职位预览
导出 JSON
导出 CSV
清空本地数据
```

自动 Hover 开启时：

```text
职位采集器

已保存职位：152
详情完整：117
待补详情：35

自动补全详情：已开启
停止自动补全

职位预览
导出 JSON
导出 CSV
清空本地数据
```

v0.1 不做复杂仪表盘。

## 15. 数据流程

### 15.1 列表数据流程

```text
用户搜索岗位
↓
招聘网站返回职位列表 JSON
↓
Capture Layer 捕获 Raw JSON
↓
Parser 判断为职位列表
↓
List Parser 转换为 JobSummary
↓
Merge Layer 创建或更新 Job
↓
Storage Layer 保存
```

### 15.2 详情数据流程

```text
用户点击 / Hover / 自动 Hover 职位
↓
招聘网站返回职位详情 JSON
↓
Capture Layer 捕获 Raw JSON
↓
Parser 判断为职位详情
↓
Detail Parser 转换为 JobDetail
↓
Merge Layer 根据 platformJobId 合并
↓
Storage Layer 更新 Job
```

## 16. MVP 范围

v0.1 必须完成：

- 监听 Fetch。
- 监听 XMLHttpRequest。
- 捕获智联职位列表数据。
- 捕获智联职位详情数据。
- 支持被动观察模式。
- 支持自动 Hover 模式。
- 自动 Merge。
- 本地保存。
- 导出 JSON / CSV。

做到这里停止开发。

## 17. MVP 验收标准

### 17.1 数据采集验收

- 在智联招聘搜索结果页浏览时，能够捕获职位列表数据。
- 用户打开详情、手动 Hover 或开启自动 Hover 时，能够捕获详情数据。
- 至少连续采集 100 条智联职位后，数据结构稳定。
- 重复刷新页面不会产生重复职位。
- 同一职位可以根据 `platformJobId` 正确合并。
- Job 表必须以 `platform + platformJobId` 作为唯一键。
- 缺失 `platformJobId` 的记录不得写入最终 Job 表。

### 17.2 自动 Hover 验收

- 自动 Hover 默认关闭。
- 用户开启后，只 Hover 当前页面可见职位卡片。
- 已采集详情的职位会跳过。
- 用户移动鼠标、滚动页面或切换 Tab 时自动暂停。
- 刷新页面、切换到新结果页或列表内容变化后会自动恢复。
- 用户可以手动停止。
- 自动 Hover 不自动翻页。
- 自动 Hover 不直接请求招聘网站接口。

### 17.3 存储验收

- 刷新页面后，已采集职位仍然存在。
- 关闭并重新打开浏览器后，已采集职位仍然存在。
- 每条 Job 至少能追溯到对应 RawCapture。

### 17.4 导出验收

- 可以导出 JSON / CSV。
- JSON / CSV 中包含完整 Job 数组字段。
- 允许部分职位 `detailCaptured = false`。
- 导出的 JSON 可以被后续脚本直接读取。

### 17.5 边界验收

- 插件不主动构造职位列表请求。
- 插件不主动构造职位详情请求。
- 插件不自动翻页。
- 插件不绕过登录、验证码或风控。

## 18. 指标

v0.1 关注以下指标：

- 今日采集职位数。
- 已采集详情数。
- 缺失详情数。
- 详情完整率。
- 重复职位数。
- JSON 导出成功率。

v0.1 不关注：

- AI 匹配准确率。
- 投递转化率。
- 简历优化效果。
- 多平台覆盖率。

## 19. 风险与限制

### 19.1 平台接口变化

智联招聘接口字段可能变化，Parser 需要具备可维护性。

### 19.2 页面交互差异

不同页面可能有不同的数据加载方式：

- 列表页直接返回详情。
- Hover 后返回详情。
- 点击后返回详情。
- 新页面加载详情。

v0.1 先覆盖最常见路径。

### 19.3 详情不完整

v0.1 不要求详情 100% 完整。

如果职位只有列表数据，仍然保存为 Job，并标记：

```ts
detailCaptured: false
```

### 19.4 自动 Hover 可靠性

自动 Hover 依赖页面 DOM 结构。

如果招聘网站改版，自动 Hover 可能失效，但不应影响被动采集和已保存数据。

### 19.5 合规边界

Job Collector 必须坚持：

- 不主动请求。
- 不自动翻页。
- 不绕过限制。
- 不批量后台抓取。
- 不替代用户登录或访问权限。

## 20. 后续版本规划

### v0.2 AI 分析

基于职位数据库做技能统计。

示例：

```text
Python 78%
FastAPI 56%
Docker 43%
SQL 38%
```

同时新增单职位投递建议：

- 推荐投递
- 可考虑
- 建议跳过
- 匹配技能
- 缺口技能
- 下一步动作

### v0.3 Boss Adapter

新增 Boss 直聘支持。

目标：

- 复用 Capture Layer。
- 新增 Boss Parser。
- 转换为统一 Job Model。

### v0.4 AI 简历匹配

分析岗位要求，推荐最适合的简历版本。

输出：

- 匹配度。
- 缺失技能。
- 简历修改建议。

### v0.5 职位 CRM

新增职位状态管理。

状态示例：

- 已浏览
- 已收藏
- 已投递
- 一面
- 二面
- Offer
- 拒绝

### v1.0 个人求职数据系统

最终目标：

```text
招聘网站
↓
Job Collector
↓
统一职位数据库
↓
AI 分析
↓
技能统计
↓
简历生成
↓
投递管理
↓
Offer 分析
```

Job Collector 不只是插件，而是个人求职数据系统的采集入口。
