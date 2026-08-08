# 315 BOSS 直聘 Parser

状态：已验收

最后更新：2026-07-31

## 功能目标

在用户正常浏览 BOSS 直聘搜索结果或职位详情时，优先观察页面已经返回的 JSON；详情接口不可见时，读取当前职位详情页已经显示的 DOM 文本，解析为统一的 `JobSummary` / `JobDetail`，并复用现有 Merge、Storage 和简历工作台链路。

## 实现范围

- 识别 `zhipin.com/wapi/zpgeek/` 下的职位列表和详情候选响应。
- 解析 `zpData.jobList`、`zpData.jobCard`、`zpData.jobInfo` 等常见响应容器。
- 使用 `encryptJobId` 作为 `platformJobId`，缺失时丢弃记录。
- 将列表缺失的职位地址规范化为 `https://www.zhipin.com/job_detail/<encryptJobId>.html`。
- 详情描述清理 HTML，标签和福利统一为字符串数组。
- BOSS 独立详情页和搜索页右侧详情面板增加 DOM 可见内容兜底：不主动请求接口，只在页面已经渲染出职位标题及至少一项详情时采集。
- 复用"发送简历"入口：用户勾选职位后打开已保存的职位 URL；不自动填写、不自动提交。

## 薪资字段策略

BOSS 直聘详情面板的薪资节点会被字符级水印（`████K` / `██─██K` / `▆▆K` 等）遮罩，即使使用 inline style / 字符水印清洗也难以稳定还原。因此：

- 列表 API 路径：`salaryDesc` 原样保留为 `JobSummary.salary`，不做乱码清洗；让数据进入 storage 即可让 UI 展示。
- 详情路径（API 与 DOM 抓取）：`toJobDetail` 显式把 `salary` 字段置空，spread summary 后再覆盖；不读 DOM 中的薪资节点。
- Merge 兜底：`mergeDetail` 通过 `pickSalary(payload, fallback)` 守护，payload 是脏值（block / box-drawing 字符、星号填充）时回退到列表里那条干净值。

这样确保 Workbench 表格里的薪资列始终使用「列表 API 第一次抓到的那条」，不受详情路径污染。

## 描述清洗

BOSS 详情面板「职位描述」区域周围的反爬话术和侧边栏会被混入描述：

- `sanitizeDescription` 移除举报 / 扫码分享 / 登录查看完整内容 / 联系方式 / 工作地址等占位文段。
- 移除「BOSS直聘」「kanzhun」「看准网」等被 inline 嵌入的品牌词。
- 移除「今日活跃」「去App与BOSS随时沟通」「前往App与BOSS随时沟通」「与BOSS随时沟通」「招聘经理」「人事经理」等招聘经理 / HR 模块话术。
- 移除随机 6-12 位 class 名 + `display:inline-block` 段落的 CSS 噪音（`.mDfEmdZiF { ... }`）。
- 去除 BOSS DOM 中常见的字符水印 span（`font-size:0` / `visibility:hidden` / `width:1em` 等内联样式）；通过 `stripInlineWatermarks` 克隆节点再读 textContent。

## 描述选择器

- 首选 `.job-sec-text` / `.job-description`。
- 备选 `.job-detail-section .job-sec-text` / `.job-detail-section .job-description`（详情区域内的描述节点）。
- 已移除过宽的 `[class*="job-sec"]`（会匹配福利 / 标签容器）和 `[class*="job-description"]`（会命中详情面板的 wrapper，从而带入招聘经理模块）。

## 平台抽象

`src/adapters/types.ts` 定义 `PlatformAdapter`，`src/adapters/index.ts` 维护适配器注册表。核心 Parser 和 Background 只依赖注册表，不依赖 BOSS 或智联的具体字段。

## Observer 边界

- 不主动请求 BOSS 接口。
- 不绕过登录、验证码、风控或聊天限制。
- Page Bridge 只读取页面已有的 Fetch / XHR JSON 响应。
- BOSS DOM 兜底只读取当前页面可见内容，不绕过登录、验证码、风控或聊天限制。
- BOSS 接入现有「自动补全」开关：依次点击当前屏幕左侧可见职位卡片，采集右侧动态详情；30 条会话上限后停下；用户主动滚动列表再续 30 条。

## 验收

- [x] 列表响应可产生 `job_summary`，`salary` 字段原样保留。
- [x] 详情响应可产生 `job_detail`，`salary` 字段永远是空字符串，由 merge 用列表值兜底。
- [x] BOSS 独立详情页和搜索页右侧详情面板的可见内容可产生 `job_detail`，不要求提供接口或接口响应。
- [x] 缺少 `encryptJobId` 的记录不会进入 Job 表。
- [x] BOSS 职位 URL 可在简历工作台的"发送简历"按钮中打开。
- [x] 描述清洗掉举报 / 扫码分享 / 招聘经理 / 品牌词 / CSS 噪音等混入内容。
- [x] 单元测试覆盖列表、详情、HTML 清理、URL 规范化和薪资字段策略。

代码：`src/adapters/boss/`、`src/adapters/index.ts`、`public/boss-dom-capture.js`、`src/parser/`、`src/background/`、`tests/unit/boss-parser.test.ts`、`src/shared/utils/salary.ts`、`src/merge/`。