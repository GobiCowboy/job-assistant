# 202 项目结构

最后更新：2026-07-13

## 当前结构

```text
Employee/
  AGENTS.md
  README.md
  package.json
  package-lock.json
  tsconfig.json
  vite.config.ts
  popup.html
  manifest.config.json
  public/
    page-bridge.js
  docs/
    000_document_index.md
    PRD_Job_Collector_v0.1.md
    100_requirements_architecture/
    200_foundation/
    300_features/
    900_project_memory/
  src/
    adapters/
      boss/
      zhilian/
    background/
    capture/
    content/
      page-bridge.ts
    export/
    logging/
    merge/
    popup/              # 旧 UI，v0.4 迁移完成后停止作为入口
    workbench/
      components/
      pages/
      services/
      styles/
    profile/
    parser/
    shared/
      models/
      types/
      utils/
    storage/
  tests/
    unit/
```

## 当前代码结构

当前已采用：

```text
Employee/
  src/
    background/
    content/
    popup/
    adapters/
      zhilian/
    capture/
    parser/
    merge/
    storage/
    export/
    logging/
    shared/
      models/
      types/
      utils/
  manifest.config.json
  public/
    page-bridge.js
  tests/
    unit/
  docs/
  package.json
  tsconfig.json
  vite.config.ts
```

## 目录职责

| 目录 | 职责 |
|------|------|
| `src/background/` | Background service worker、消息编排 |
| `src/content/` | 页面注入、Fetch/XHR 监听、DOM Hover 控制 |
| `src/popup/` | 插件弹窗 UI |
| `src/workbench/` | v0.4 React 工作台、页面、组件、服务和样式 |
| `src/profile/` | 画像模块定义、完成状态和模块润色转换 |
| `src/adapters/` | 平台适配器，例如智联、Boss、猎聘 |
| `src/capture/` | RawCapture 生成和传输 |
| `src/parser/` | RawCapture 到 ParsedRecord 的转换 |
| `src/merge/` | Summary / Detail 到 Job 的合并 |
| `src/storage/` | IndexedDB 读写、索引、迁移 |
| `src/export/` | JSON 导出 |
| `src/logging/` | 统一日志 |
| `src/shared/` | 公共类型、模型、工具函数 |
| `tests/fixtures/` | 平台响应样例 |
| `tests/unit/` | Parser、Merge、Storage 单元测试 |
| `tests/integration/` | 扩展和页面交互测试 |

当前已落地但尚未补全的目录：

- `tests/fixtures/`
- `tests/integration/`

## 文件放置规则

- 平台字段映射放在 `src/adapters/<platform>/`。
- 通用 Job Model 放在 `src/shared/models/`。
- Parser 不写在 Content Script 里。
- 页面原生 `fetch / XHR` 拦截逻辑放在 `src/content/page-bridge.ts`。
- `manifest.config.json` 是源模板，官方服务端点在 Vite 构建时从环境变量注入到 `dist/manifest.json`；生产地址和凭证不提交到仓库。
- IndexedDB 逻辑不写在 Popup 里。
- React 页面不得直接调用 IndexedDB；统一通过 Runtime Client 和 Background。
- 富文本转换放在 `src/resume/document.ts`，不得写在页面组件中。
- 自动 Hover DOM 选择器属于 Adapter，不写死在通用控制器里。

## 禁止事项

- 禁止把 Capture、Parser、Merge、Storage 混在一个文件。
- 禁止用页面文本字段做 Job 唯一性判断。
- 禁止在业务模块中直接散落 `console.log`。
- 禁止把后续 AI、CRM、云同步提前塞进 v0.1 代码结构。

## 文档结构规则

- 产品和架构文档放在 `docs/100_requirements_architecture/`。
- 基础配置和数据模型放在 `docs/200_foundation/`。
- 功能设计放在 `docs/300_features/`。
- 功能索引、问题索引、抽象索引放在 `docs/900_project_memory/`。
