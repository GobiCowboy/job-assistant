# 201 环境配置

最后更新：2026-07-17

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

## AI 配置

运行时 AI 设置保存在扩展 IndexedDB `settings/aiSettings`，不写入仓库环境变量。

官方模式：

```text
providerId = official
baseUrl = 构建时注入的官方 Model API 地址
apiKey = 支付后获得的本地凭证
model = 空；由服务器托管
```

自定义模式仍需要 `baseUrl + apiKey + model`。

构建时需要提供以下环境变量（可参考仓库根目录 `.env.example`）：

```text
VITE_OFFICIAL_MODEL_BASE_URL=https://<your-model-api>/v1
VITE_OFFICIAL_BILLING_ORIGIN=https://<your-billing-site>
```

Vite 会根据这两个变量生成 `dist/manifest.json`。生产地址只存在于本地构建配置和构建产物，不写入源码；API Key 只保存在扩展本地。

API Key 只能保存在扩展本地，不写代码、日志、导出文件或截图。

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

- 不把 API Key 写入代码、文档、日志或导出数据。
- 不全局安装 npm 包，除非用户确认。
- 不让 Billing 代理模型调用，也不让插件持有官方云模型 Key。
- 不在文档阶段提前创建无关配置。
