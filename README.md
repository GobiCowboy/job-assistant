# Job助手

Job助手 是一个面向求职场景的 Chrome 扩展，目标很直接：

帮你更快判断哪些岗位值得投，并尽量减少投递前的准备动作。

它会在你正常浏览招聘网站时读取页面已经产生的职位数据，做本地筛选、AI 分析和简历策略整理，让你少花时间反复看 JD、反复改简历，把精力留给真正的点击投递。

<p align="center">
  <img src="docs/assets/job-assistant-1.png" alt="Job助手截图 1" width="33%" />
  <img src="docs/assets/job-assistant-2.png" alt="Job助手截图 2" width="33%" />
  <img src="docs/assets/job-assistant-3.png" alt="Job助手截图 3" width="33%" />

</p>

## 它能做什么

- 在用户正常浏览页面时捕获职位列表和职位详情
- 自动判断哪些岗位更值得投，哪些可以跳过
- 基于候选人画像输出 `推荐 / 考虑 / 跳过` 的投递建议
- 汇总岗位关键词、技能缺口和重点关注项
- 根据目标岗位快速生成一版可用的简历策略
- 支持导出 `JSON` / `CSV`
- 提供可打印 PDF 简历能力，当前更适合作为“够用版”快速产物

## 当前支持

- 浏览器：Chrome / Chromium
- 操作系统：macOS、Windows
- 招聘平台：智联招聘
- 扩展形态：Chrome Extension Manifest V3

## 产品边界

- 默认是 observer，不是 spider
- 不主动伪造、批量构造招聘网站接口请求
- 自动补全依赖页面内交互，不绕过网站正常使用路径
- AI 分析和简历策略建立在当前浏览过程中获取到的职位信息之上
- 不自动投递、不自动填写申请表单

## 快速开始

### 1. 安装依赖

```bash
npm install
```

### 2. 本地构建

```bash
npm run build
```

### 3. 加载扩展

1. 打开 Chrome 的扩展管理页 `chrome://extensions`
2. 开启“开发者模式”
3. 选择“加载已解压的扩展程序”
4. 选择项目下的 `dist/` 目录

加载完成后，点击扩展图标会打开一个独立小窗口，方便在浏览职位时持续筛选岗位、生成分析结果和准备简历。

## 开发命令

```bash
npm run typecheck
npm run test
npm run build
```

开发时也可以使用：

```bash
npm run dev
```

它会在本地持续 watch，并重新产出扩展构建结果。

## 核心架构

```text
Chrome Extension
  -> Capture Layer
  -> Parser Layer
  -> Merge Layer
  -> IndexedDB Storage
  -> AI Analysis
  -> Resume Strategy
  -> Export
```

项目当前采用：

- `TypeScript`
- `Vite` 多入口构建
- `Manifest V3`
- `IndexedDB`
- `Content Script + Page Bridge`
- 原生 HTML / CSS / TypeScript Popup UI

## 为什么开源

这个项目适合下面几类人参考：

- 想做 AI 求职助手或投递前筛选工具的人
- 想做浏览器插件里的 AI 分析工作流的人
- 想看 `Content Script + Page Bridge + IndexedDB` 这条链路怎么落地的人
- 想做“职位筛选 -> AI 分析 -> 简历策略 -> 投递准备”闭环原型的人

## 隐私与安全

- 职位数据默认保存在本地浏览器环境
- 只有在用户主动触发 AI 分析或简历生成时，相关职位与画像信息才会发送给配置的 AI Provider
- 当前不做账号系统、云同步或后台批量采集

## 路线图

- 扩展更多招聘平台适配
- 优化推荐 / 考虑 / 跳过的筛选准确度
- 缩短从岗位筛选到简历生成的路径
- 强化简历模板与 PDF 导出体验
- 增加更轻量的投递进度管理能力

## 文档

- [文档索引](docs/000_document_index.md)
- [产品需求](docs/100_requirements_architecture/101_product_requirements.md)
- [系统架构](docs/100_requirements_architecture/103_architecture.md)
- [数据模型](docs/200_foundation/203_data_model.md)
- [AI 分析](docs/300_features/309_ai_analysis.md)
- [简历策略](docs/300_features/310_resume_strategy.md)
