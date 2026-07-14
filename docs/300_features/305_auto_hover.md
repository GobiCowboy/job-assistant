# 305 Auto Hover

最后更新：2026-07-03

## 功能目标

在用户主动开启的前提下，对智联当前结果页内可见且未补全详情的职位卡片依次触发 Hover，借用页面自身交互加载详情数据。

## 当前状态

已验收。

## 当前行为

- 默认关闭，由用户在 Popup 中手动开启。
- 仅在智联搜索结果页运行。
- 仅处理当前页面可见职位。
- 对 `.jobinfo__name-row` 中的职位链接直接触发 Hover 相关事件。
- Hover 触发详情请求后约 140ms 主动 `mouseleave`，并隐藏含「立即投递 / 职位描述」的悬浮预览弹层，避免遮挡页面。
- 已完成详情采集的职位会自动跳过。
- 页面存在更多可见职位时，会自动向下滚动继续补全。
- 滚动到当前结果页底部后暂停，直到页面刷新、翻页或列表内容变化。
- 刷新页面后会记住开启状态，并在同类结果页继续运行。

## 暂停条件

- 用户移动鼠标。
- 用户滚动页面。
- 用户点击页面。
- 用户使用键盘操作页面。
- 当前标签页失焦或页面隐藏。
- 用户手动关闭自动补全。
- 用户关闭「采集」开关（会同步关闭自动补全，并停止页面 Hover）。
- 当前结果页已经滚动到底部。

## 与采集开关的关系

- 自动补全仅在「采集」开启时允许运行。
- 关闭采集时，存储层会把 `autoHoverEnabled` 一并置为 `false`。
- Content Script 同时监听 `captureEnabled` 与 `autoHoverEnabled`；任一关闭都会停止自动 Hover。

## 边界

- 不主动请求职位详情接口。
- 不自动翻页。
- 不处理验证码、登录限制或平台风控。
- 不在非智联页面运行。

## 文件位置

- [content-script.js](/Users/jago/Documents/docker/project/Employee/public/content-script.js)
- [popup main.ts](/Users/jago/Documents/docker/project/Employee/src/popup/main.ts)
- [messages.ts](/Users/jago/Documents/docker/project/Employee/src/shared/types/messages.ts)

## 当前限制

- 依赖智联当前页面 DOM 结构，页面改版后可能需要更新选择器。
- 当前不展示逐条进度，只展示总体统计和运行状态。
