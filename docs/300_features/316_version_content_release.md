# 316 版本内容与使用帮助

最后更新：2026-08-02

## 当前状态

工作台界面、版本内容后端和客户端更新检查链路均已完成。Employee 的 `release-content/` 是唯一内容源，Astro_Blog 承载对外的静态 HTTPS 内容。

## 本次范围

- 主导航增加「个人画像」和「API 设置」。
- 侧边栏底部统一为一个「使用说明与更新」入口，个人画像和 API 设置仍位于主导航区域。
- 「使用说明与更新」页面采用左侧目录，包含「使用帮助」「最新动态」「检查更新」和「意见反馈」四个入口。
- 使用帮助提供快速开始、采集职位、职位分析和常见问题内容；最新动态与检查更新保持独立职责。
- 意见反馈使用 GitHub Issues 入口，标题和内容会在用户点击后预填，不自动附加日志、媒体或私人文件。
- 使用帮助内容采用 JSON 结构驱动，React 只负责布局、图标、主题色和交互渲染。
- 最新动态会展示最新版本和历史发布记录；检查更新单独负责版本比较与下载跳转。
- 工作台加载完成后异步检查版本；新版本只自动提醒一次，支持「查看更新」和「稍后」。
- 版本清单、发布记录和匹配当前版本的帮助内容支持缓存、离线回退和 SHA-256 校验。
- 页面沿用工作台现有主题 token，不引入 Stitch 独立颜色体系。
- 反馈地址可通过 manifest 的 `feedbackURL` 配置，支持 `mailto:` 或 HTTPS 入口；链接只在用户主动点击后打开。
- 本地构建可通过被 `.gitignore` 忽略的 `.env.local` 中的 `VITE_FEEDBACK_URL` 覆盖公开默认入口，不需要修改源码。

## 内容服务

- 内容源：`release-content/`
- 对外地址：`https://gobicowboy.cn/projects/job-assistant/content/manifest.json`
- 静态发布目录：`/Users/jago/Documents/docker/project/Astro_Blog/public/projects/job-assistant/content/`
- 当前测试将 `manifest.json` 的 `latestVersion` 临时设为 `0.2.0`，用于验证自动更新提醒；正式上线前要改回实际已分发版本。
- 版本说明和使用帮助均为版本化 JSON，manifest 中使用 SHA-256 校验；不承载远程代码。

本地校验和同步：

```bash
npm run release:validate
npm run release:publish
```

`release:publish` 只同步到 Astro_Blog 的静态目录，不自动部署或修改线上环境。

## 代码路径

- `src/workbench/components/AppShell.tsx`
- `src/workbench/pages/HelpPage.tsx`
- `src/workbench/pages/UpdatesPage.tsx`
- `src/workbench/components/UpdatePrompt.tsx`
- `src/shared/services/version-content.ts`
- `src/workbench/styles-pages.css`
- `src/workbench/styles-responsive.css`
- `release-content/manifest.json`
- `release-content/releases/0.1.0.json`
- `release-content/help/0.1.0.json`
- `tools/validate-release-content.mjs`
- `tools/publish-release-content.mjs`

## 验收标准

- [x] 个人画像和 API 设置位于主导航区域。
- [x] 侧边栏底部只显示一个「使用说明与更新」入口。
- [x] 使用说明、最新动态、检查更新和意见反馈在同一页面左侧目录中切换。
- [x] 使用帮助页面可在工作台内打开。
- [x] 意见反馈通过预填邮件发送，不自动上传本地文件。
- [x] 版本更新页面沿用项目主题色。
- [x] 页面不包含自动下载安装或远程执行能力。
- [x] 版本内容源、静态发布目录和 HTTPS manifest 已建立。
- [x] 发布内容支持路径、版本、schema 和 SHA-256 校验。
- [x] 启动后异步检查新版本，并按版本只提醒一次。
- [x] 手动检查、缓存、离线回退和当前版本匹配的帮助内容已接入。
- [x] typecheck、test、build 通过。
