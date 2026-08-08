# 205 构建发布

最后更新：2026-08-02

## 当前状态

当前已完成基础构建链路：

- `npm run typecheck` 通过。
- `npm run test` 通过。
- `npm run build` 通过。
- `dist/manifest.json`、`dist/background.js`、`dist/content-script.js`、`dist/popup.html` 已产出。
- `dist/page-bridge.js` 已产出。

版本内容后端：

- 唯一源文件：`release-content/`
- 对外 manifest：`https://gobicowboy.cn/projects/job-assistant/content/manifest.json`
- 静态发布目标：`/Users/jago/Documents/docker/project/Astro_Blog/public/projects/job-assistant/content/`
- 当前测试将 `latestVersion` 临时设为 `0.2.0`，用于验证启动更新提醒；正式发布前必须恢复为实际已分发版本。
- 扩展需要在 `host_permissions` 中允许内容域名，才能从 `https://gobicowboy.cn` 请求版本清单。

## 计划构建产物

v0.1 构建产物：

```text
dist/
```

`dist/` 应包含 Chrome Extension 可加载文件：

- `manifest.json`
- background 脚本
- content 脚本
- popup 页面
- React 工作台资源和富文本编辑器依赖 chunk
- 相关静态资源

## 当前命令

```bash
npm run build
npm run release:validate
npm run release:publish
```

类型检查命令：

```bash
npm run typecheck
```

测试命令：

```bash
npm test
```

视觉验收前使用 Vite 开发服务打开 `popup.html` 的开发预览模式；正式扩展行为仍以 `dist/` 开发者模式加载为准。

## 版本号规则

PRD 版本：

```text
v0.1
```

Chrome Extension 版本建议：

```text
0.1.0
```

规则：

- `0.1.x`：智联 v0.1 修复版本。
- `0.2.0`：新增 AI 分析。
- `0.3.0`：新增 Boss Adapter。
- `1.0.0`：职位数据库和分析链路稳定。

## 发布方式

v0.1 只做本地开发者模式加载。

暂不发布到 Chrome Web Store。

## 发布检查

- [x] 构建成功。
- [x] `dist/` 可被 Chrome 加载。
- [x] 智联列表采集成功。
- [x] 自动 Hover 可停止。
- [x] JSON / CSV 导出成功。
- [x] 插件没有主动请求招聘网站接口。

## 回滚方式

开发阶段回滚：

- 使用 git 回退代码改动。
- Chrome 扩展重新加载上一个稳定 `dist/`。

数据回滚：

- v0.1 暂不提供数据版本回滚。
- 用户可先导出 JSON 备份。
