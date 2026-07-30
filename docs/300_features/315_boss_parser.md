# 315 BOSS 直聘 Parser

状态：已验收

最后更新：2026-07-30

## 功能目标

在用户正常浏览 BOSS 直聘搜索结果或职位详情时，优先观察页面已经返回的 JSON；详情接口不可见时，读取当前职位详情页已经显示的 DOM 文本，解析为统一的 `JobSummary` / `JobDetail`，并复用现有 Merge、Storage 和简历工作台链路。

## 实现范围

- 识别 `zhipin.com/wapi/zpgeek/` 下的职位列表和详情候选响应。
- 解析 `zpData.jobList`、`zpData.jobCard`、`zpData.jobInfo` 等常见响应容器。
- 使用 `encryptJobId` 作为 `platformJobId`，缺失时丢弃记录。
- 将列表缺失的职位地址规范化为 `https://www.zhipin.com/job_detail/<encryptJobId>.html`。
- 详情描述清理 HTML，标签和福利统一为字符串数组。
- BOSS 独立详情页和搜索页右侧详情面板增加 DOM 可见内容兜底：不主动请求接口，只在页面已经渲染出职位标题及至少一项详情时采集。
- 复用“发送简历”入口：用户勾选职位后打开已保存的职位 URL；不自动填写、不自动提交。

## 平台抽象

`src/adapters/types.ts` 定义 `PlatformAdapter`，`src/adapters/index.ts` 维护适配器注册表。核心 Parser 和 Background 只依赖注册表，不依赖 BOSS 或智联的具体字段。

## Observer 边界

- 不主动请求 BOSS 接口。
- 不绕过登录、验证码、风控或聊天限制。
- Page Bridge 只读取页面已有的 Fetch / XHR JSON 响应。
- BOSS DOM 兜底只读取当前页面可见内容，不绕过登录、验证码、风控或聊天限制。
- BOSS 接入现有「自动补全」开关：依次点击当前屏幕左侧可见职位卡片，采集右侧动态详情；用户负责滚动，扩展不自动滚动。

## 验收

- [x] 列表响应可产生 `job_summary`。
- [x] 详情响应可产生 `job_detail`。
- [x] BOSS 独立详情页和搜索页右侧详情面板的可见内容可产生 `job_detail`，不要求提供接口或接口响应。
- [x] 缺少 `encryptJobId` 的记录不会进入 Job 表。
- [x] BOSS 职位 URL 可在简历工作台的“发送简历”按钮中打开。
- [x] 单元测试覆盖列表、详情、HTML 清理和 URL 规范化。

代码：`src/adapters/boss/`、`src/adapters/index.ts`、`public/boss-dom-capture.js`、`src/parser/`、`src/background/`、`tests/unit/boss-parser.test.ts`。
