# 311 Workbench Shell

最后更新：2026-07-13

## 功能目标

把当前 420 × 680 的独立小窗口重构为半屏 / 最大化桌面工作台，并统一数据采集、职位分析、简历、画像和 API 设置的应用外壳。

## 开发前检查结果

- 已检查 901：复用 306 Popup UI，作为替代式升级，不保留两套并行主 UI。
- 已检查 902：复用 Extension Shell、Runtime Message、Storage、Export 和 Resume Template Renderer。
- 已检查 903：当前 `src/popup/main.ts`、`render.ts` 和 `styles.css` 已超过复杂度阈值，本期拆分页面、组件、服务和样式层。
- 涉及产品边界：是，更新 v0.4 PRD、101、102、103、104。
- 涉及数据模型：仅窗口偏好，不进入 Job 表。

## 页面与交互

- 左侧导航固定主流程，底部放个人画像和 API 设置。
- 顶栏展示搜索、采集状态、刷新、半屏 / 最大化和用户入口。
- 页面内容在同一窗口内切换，不重复初始化业务层。
- 工作台窗口位置和普通尺寸写入 `chrome.storage.local`。

## 技术方案

- React + TypeScript 页面层。
- Runtime Client 统一封装 `chrome.runtime.sendMessage`。
- CSS Token 定义统一颜色、间距、圆角、字体和状态。
- Phosphor Icons 提供一致的标准图标。

## 验收

- 半屏和最大化可切换。
- 主页面导航可用。
- 采集、分析、导出、设置和简历入口保持功能可用。
- 目标宽度无关键控件裁切。

