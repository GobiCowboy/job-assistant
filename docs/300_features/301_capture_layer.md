# 301 Capture Layer

最后更新：2026-07-03

## 功能目标

在不主动请求招聘网站接口的前提下，观察用户正常浏览过程中产生的职位相关网络响应，并将其转为 `RawCapture`。

## 当前状态

已实现第一版。

## 实现方式

- `Content Script` 注入 `page-bridge.js`。
- `Page Bridge` 运行在页面上下文，拦截招聘网站页面自己的 `fetch / XHR`。
- 命中智联职位列表或详情接口后，将响应体通过 `window.postMessage` 发回扩展。
- `Content Script` 将观察结果转发给 Background。

## 为什么要用 Page Bridge

Chrome Extension 的 content script 运行在隔离环境里，不能可靠拦截页面脚本自己发起的原生 `fetch / XHR`。

所以当前采用：

```text
Page Context
↓
page-bridge.js 拦截
↓
window.postMessage
↓
content script
↓
chrome.runtime.sendMessage
↓
background
```

## 当前已接入的智联接口

- `/c/i/search/positions`
- `/c/i/jobs/position-detail-new`

## 文件位置

- [content index.ts](/Users/jago/Documents/docker/project/Employee/src/content/index.ts)
- [page-bridge.ts](/Users/jago/Documents/docker/project/Employee/src/content/page-bridge.ts)
- [manifest.json](/Users/jago/Documents/docker/project/Employee/public/manifest.json)

## 边界

- 只观察已返回响应。
- 不构造请求。
- 不修改响应。
- 不自动翻页。

## 后续工作

- 为自动 Hover 预留页面内交互控制。
- 为更多平台增加 URL 命中规则。
- 增加采集调试视图。
