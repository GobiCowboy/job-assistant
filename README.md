# Job助手

[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](./LICENSE)
[![Chrome Extension](https://img.shields.io/badge/Chrome-MV3-4285F4?logo=googlechrome&logoColor=white)](https://developer.chrome.com/docs/extensions)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.x-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![Vite](https://img.shields.io/badge/Vite-7-646CFF?logo=vite&logoColor=white)](https://vitejs.dev/)

面向求职场景的 **Chrome 扩展**：在你正常浏览招聘站时采集职位，本地做筛选与 AI 分析，再按「简历筒」批量准备简历、打开岗位页去投递。

> 目标不是自动海投，而是缩短「看 JD → 判断值不值得 → 改一版简历 → 点开去投」这条路径。

<p align="center">
  <img src="docs/assets/job-assistant-data-collection-latest.png" alt="数据采集工作台" width="32%" />
  <img src="docs/assets/job-assistant-analysis-latest.png" alt="职位分析工作台" width="32%" />
  <img src="docs/assets/job-assistant-resume-workbench-latest.png" alt="简历工作台（已脱敏）" width="32%" />
</p>

> 上图为当前工作台界面；简历工作台截图已对姓名、联系方式、城市和头像做脱敏处理。

## 功能概览

| 模块 | 说明 |
|------|------|
| **数据采集** | 观察式捕获当前页职位列表/详情；可选自动补全（需用户开启） |
| **职位分析** | 支持官方求职助手额度或自备 AI Provider，输出推荐 / 考虑 / 跳过与匹配说明 |
| **候选人画像** | 模块化维护经历、项目、技能等，供分析与简历生成使用 |
| **简历工作台** | 按策略分成「简历筒」；可折叠、全选、按筒批量生成 |
| **模板预览** | 单栏宽松 / 双栏紧凑等模板；预览可缩放；导出 HTML 打印 |
| **发送岗位** | 筒标题纸飞机：打开本筒**已勾选**岗位 URL（多标签，拉到浏览器前台） |
| **导出** | 职位数据 `JSON` / `CSV` 等 |

## 当前支持

- **浏览器**：Chrome / Chromium（Manifest V3）
- **系统**：macOS、Windows
- **招聘平台**：智联招聘、BOSS 直聘
- **AI**：官方模式只需支付后获得的 API Key，模型由服务端托管；也可自行填写兼容 OpenAI 风格的 `baseUrl` / `apiKey` / `model`

## 产品边界（请先读）

- **Observer，不是爬虫**：不主动伪造、批量刷招聘站接口
- **不自动投递**、不自动填申请表；纸飞机只负责打开职位链接
- 自动补全依赖页面内交互，且可被总开关关掉
- 职位主数据在本地 **IndexedDB**；不做本仓库内的账号云同步

## 仓库范围 vs 商业能力

| 在本仓库（开源） | 不在本仓库 |
|------------------|------------|
| Chrome 扩展、采集、分析 UI、简历策略与模板 | 支付、订单、商户回调、托管 API 计费网关 |
| 用户自备模型 Key | 闭源商业 API / 额度售卖服务 |

本扩展开源协议为 **MIT**。若后续提供托管 API 或付费额度，会以**独立闭源服务**形式存在，不会把支付密钥与计费核心放进本仓库。

## 使用方式

完整流程和当前界面操作说明见 [使用方式](docs/USAGE.md)。核心流程如下：

1. 构建并加载扩展，打开工作台。
2. 在「个人画像」补充经历、项目、技能和求职方向；在「API 设置」配置并测试官方或自定义 AI（可选）。
3. 在招聘网站正常浏览职位，打开「数据采集」并按需开启「自动补全」，采集结果会保存到本地。
4. 在「职位分析」选择职位并手动分析，查看匹配度、建议、优势和待补充内容。
5. 在「简历工作台」勾选职位，编辑简历筒内容，点击「按选择生成」，再导出/打印或打开原职位链接。

「打开原职位」只会打开岗位页面，投递和申请表填写仍由用户自行确认完成。

## 快速开始

### 环境

- Node.js 20+ 建议
- npm

### 安装与构建

```bash
npm install
npm run build
```

### 加载到 Chrome

1. 打开 `chrome://extensions`
2. 开启「开发者模式」
3. 「加载已解压的扩展程序」
4. 选择本项目的 **`dist/`** 目录

点击扩展图标会打开**独立工作台窗口**（半屏/最大化），便于边刷岗位边分析、改简历。

### 配置 AI（可选，分析/生成需要）

1. 工作台进入 **API 设置**。
2. 默认在「求职助手」Tab 使用官方凭证，也可切到「自定义」配置自备 Provider。
3. 在「职位分析」「简历」或画像润色中按需触发调用。

密钥只保存在你的浏览器扩展存储中，请勿把真实 Key 提交到 Git。

如需在本地使用自己的反馈入口，可在未提交的 `.env.local` 中设置 `VITE_FEEDBACK_URL`；不设置时默认打开仓库的 GitHub Issues。

## 开发

```bash
npm run typecheck   # 类型检查
npm run test        # 单元测试
npm run build       # 生产构建 → dist/
npm run dev         # 开发（Vite）
npm run dev:extension  # watch 构建扩展
```

主要目录：

```text
src/
  background/     # Service Worker
  content/        # 页面桥接 / 采集相关
  workbench/      # 工作台 React UI
  analysis/       # AI 分析
  resume/         # 简历分桶、模板、生成
  shared/         # 模型与消息类型
docs/             # 需求、架构与功能说明
public/           # manifest、图标、content-script
```

## 架构（简图）

```text
招聘站页面
  → Content Script / Page Bridge（观察式采集）
  → Background + IndexedDB
  → 工作台：分析 / 画像 / 简历筒 / 导出
  →（可选）用户配置的 AI Provider
```

## 文档

- [文档索引](docs/000_document_index.md)
- [使用方式](docs/USAGE.md)
- [产品需求](docs/100_requirements_architecture/101_product_requirements.md)
- [系统架构](docs/100_requirements_architecture/103_architecture.md)
- [数据模型](docs/200_foundation/203_data_model.md)
- [AI 分析](docs/300_features/309_ai_analysis.md)
- [简历策略](docs/300_features/310_resume_strategy.md)
- [简历编辑器](docs/300_features/313_resume_editor.md)
- [官方托管服务](docs/300_features/314_official_managed_service.md)

协作约定见 [AGENTS.md](./AGENTS.md)。

## 路线图

- [ ] 更多招聘平台适配
- [ ] 更稳的匹配与分桶策略
- [ ] 简历模板与导出体验
- [ ] 轻量投递进度（仍非自动提交）
- [ ] （商业，独立仓库）托管 API 与支付——**不在本开源范围**

## 贡献

欢迎 Issue / PR。提交前建议：

```bash
npm run typecheck && npm run test && npm run build
```

请勿在 PR 中提交 API Key、个人信息或真实投递数据。

## 隐私

- 职位与画像默认存本地
- 仅在你主动触发分析/生成时，相关内容会发往你配置的 AI 服务
- 本开源扩展不包含强制云账号或后台批量采集

## License

[MIT](./LICENSE) © 2026 Gobi cowboy

---

**仓库**：[github.com/GobiCowboy/job-assistant](https://github.com/GobiCowboy/job-assistant)
