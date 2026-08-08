# 102 用户流程

最后更新：2026-07-17

## 用户角色

当前只有一个角色：

- 求职用户：正常浏览招聘网站，希望自动沉淀职位数据。

## 主流程一：默认采集

```text
用户打开智联招聘
↓
搜索岗位
↓
浏览岗位列表
↓
插件监听 Fetch / XHR
↓
捕获职位列表 JSON
↓
解析为 JobSummary
↓
写入或更新 Job
```

## 主流程二：被动详情采集

```text
用户点击职位 / 打开详情页 / 手动 Hover
↓
网站返回详情数据
↓
插件捕获详情 JSON
↓
解析为 JobDetail
↓
根据 platform + platformJobId 合并到 Job
↓
detailCaptured = true
```

## 主流程三：自动 Hover 采集

```text
用户打开智联招聘列表页
↓
插件已采集列表职位
↓
用户在插件弹窗开启自动 Hover
↓
插件筛选当前可见且未采集详情的职位卡片
↓
按间隔依次模拟 Hover
↓
必要时自动向下滚动页面
↓
网站自然触发详情请求
↓
插件捕获并解析详情
↓
合并到已有 Job
↓
用户可随时停止
```

## 自动 Hover 暂停流程

触发条件：

- 用户移动鼠标。
- 用户滚动页面。
- 用户点击页面。
- 用户按键操作页面。
- 用户切换 Tab。
- 当前页面失焦。
- 用户点击停止。
- 自动滚动到当前结果页底部。

暂停结果：

- 停止继续 Hover。
- 保留已采集数据。
- 插件弹窗保留当前统计与开关状态。
- 滚到当前列表底部后暂停，直到页面刷新或内容变化。

## 主流程四：导出数据

```text
用户打开插件弹窗
↓
点击导出 JSON 或 CSV
↓
读取 IndexedDB 中的 Job 表
↓
生成导出文件
↓
用户保存到本地
```

导出要求：

- 允许存在 `detailCaptured = false` 的职位。
- 导出内容必须是统一 Job Model。
- 不导出 RawCapture，除非后续增加调试导出模式。

## 主流程五：清空数据

```text
用户打开插件弹窗
↓
点击清空数据
↓
二次确认
↓
清空 RawCapture、ParsedRecord、Job
↓
刷新统计
```

## 主流程六：AI 单职位分析

```text
用户打开插件弹窗
↓
选择一个已采集职位
↓
点击分析这个职位
↓
读取 Job 和 CandidateProfile
↓
调用 AI Analysis Layer
↓
保存 JobAnalysis
↓
展示匹配分、投递建议、匹配技能、缺口技能
```

## 主流程七：AI 批量分析

```text
用户打开插件弹窗
↓
点击分析未分析职位
↓
创建 AnalysisRun
↓
按队列逐条分析 Job
↓
保存 JobAnalysis
↓
生成 SkillInsight
↓
按推荐投递 / 可考虑 / 建议跳过展示职位
```

## AI 分析边界

- 用户未主动触发分析前，不向 AI Provider 发送职位或画像数据。
- AI 分析只处理本地 `jobs` 表中已有职位。
- AI 分析不采集新职位。
- AI 分析不自动投递、不自动填写表单。

## 主流程十：购买并使用官方额度

```text
用户在设置页点击购买
↓
直接打开构建配置中的 Billing `/employee/` 入口并携带扩展 ID
↓
创建订单并在支付宝完成支付
↓
Billing 在付款前把 pending API Key 写入插件并等待保存确认
↓
Billing 异步回调发放 job.assistant.credit
↓
插件内已保存的 API Key 自动激活，成功页仅自动补写兜底
↓
插件直接调用构建配置中的 Model API
```

Billing 不参与后续职位分析或简历生成。

## 官方业务接口流程

- 单职位分析：发送 `job + profile` 到 `/v1/job-analysis`，不发送模型名，成功扣 1 次。
- 简历生成：发送 `bucket + jobs + profile + template` 到 `/v1/resume-generation`，成功扣 3 次。
- 画像润色：发送 `text + moduleId?` 到 `/v1/profile-enhancement`，成功扣 1 次。
- 同一职位与画像快照生成稳定 `X-Request-Id`，超时重试不重复扣费；新快照使用新 ID。
- 模型请求、Background 和 UI 分别使用 90 / 95 / 100 秒超时，保证内层先返回可读错误。
- 上游失败由 Model API 返还预扣额度。

## 主流程八：模块化个人画像

```text
用户进入个人画像
↓
查看六个模块及自动完成状态
↓
点击某个模块
↓
填写该模块事实（本地编辑状态）
↓
用户可选点击 AI 润色
↓
只发送当前模块事实
↓
用户采用或丢弃润色结果
↓
用户点击“保存画像”持久化当前画像
↓
系统重新计算 pending / in_progress / completed
```

AI 润色失败时保留原始输入；采用润色结果只更新本地编辑内容，不自动保存；模块完成状态不依赖 AI。

## 主流程九：简历工作台选择与生成

```text
用户进入简历工作台
↓
所有目标职位默认不选，显示 0 / N
↓
用户主动勾选单个职位、简历筒或“全选”
↓
按选择生成（N 筒）
```

简历工作台不得因为进入页面、刷新目标职位或重新计算简历筒而自动选中职位；只有用户主动点击选择控件后才进入生成队列。

## 主流程十：富文本简历编辑

```text
用户生成某个简历桶的 AI 草稿
↓
创建 ResumeDocument 工作稿
↓
用户在富文本编辑器修改
↓
自动保存富文本 JSON
↓
ResumeDocument 转为 ResumeDraft / ResumeViewModel
↓
预览 HTML 或浏览器打印 PDF
```

恢复 AI 初稿必须由用户确认，不静默覆盖编辑内容。

## 工作台窗口流程

```text
用户点击扩展图标
↓
打开或聚焦独立工作台
↓
默认右侧半屏
↓
用户可切换最大化
↓
关闭前保存普通窗口尺寸和位置
```

## 异常流程

### 缺失平台职位 ID

```text
捕获 Raw JSON
↓
Parser 无法提取 platformJobId
↓
不写入 Job 表
↓
写入 RawCapture 或异常记录
↓
等待后续排查 Parser
```

### Parser 无法识别响应

```text
捕获 Raw JSON
↓
Parser 判断不是职位列表或详情
↓
不生成 ParsedRecord
↓
RawCapture 可按采集策略保留或丢弃
```

## 交互原则

- v0.4 主 UI 使用半屏 / 最大化工作台，小窗不再承载完整业务流。
- 自动 Hover 默认关闭。
- 用户必须能停止自动 Hover。
- 不用复杂仪表盘替代核心采集能力。
