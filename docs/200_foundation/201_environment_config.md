# 201 环境配置

最后更新：2026-07-03

## 当前状态

当前项目处于文档搭建阶段，尚未初始化前端工程和依赖。

## 目标运行环境

| 项 | 要求 |
|----|------|
| 操作系统 | macOS |
| 浏览器 | Chrome |
| Node.js | 待项目初始化时锁定 |
| 包管理器 | npm / pnpm，待初始化时确认 |
| 扩展平台 | Chrome Extension Manifest V3 |

## 计划中的本地命令

正式初始化代码后补齐：

```bash
npm install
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

计划流程：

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
