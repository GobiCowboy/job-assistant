# 201 环境配置

最后更新：2026-07-03

## 当前状态

当前项目已完成基础工程初始化：

- `package.json` 已创建。
- 本地依赖已安装。
- `vite build` 已可产出 `dist/`。
- `vitest` 已可执行单元测试。

## 目标运行环境

| 项 | 要求 |
|----|------|
| 操作系统 | macOS / Windows |
| 浏览器 | Chrome |
| Node.js | `v26.0.0` |
| 包管理器 | `npm 11.12.1` |
| 扩展平台 | Chrome Extension Manifest V3 |

## 当前本地命令

```bash
npm install
npm run typecheck
npm run dev
npm run build
npm test
```

## 环境变量

v0.1 不需要 API Key。

原因：

- 不调用 AI。
- 不调用云服务。
- 不使用后端。
- 不主动请求第三方接口。

如果后续引入 AI 或云同步，必须单独更新本文件，并遵守环境变量和密钥管理规范。

## Chrome 扩展加载方式

当前流程：

```text
构建扩展
↓
打开 chrome://extensions
↓
启用开发者模式
↓
加载 dist/ 目录
↓
打开智联招聘页面验证
```

## 本地数据

v0.1 数据保存在浏览器 IndexedDB 中。

清理方式：

- 插件 UI 的清空数据按钮。
- Chrome DevTools Application 面板手动清理。

## 禁止事项

- 不把 API Key 写入代码。
- 不全局安装 npm 包，除非用户确认。
- 不引入后端服务来绕过 v0.1 范围。
- 不在文档阶段提前创建无关配置。
