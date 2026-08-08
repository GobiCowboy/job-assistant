# 316 版本内容与使用帮助

最后更新：2026-08-02

## 当前状态

已完成工作台界面接入，远程内容中心和真实下载地址待后续接入。

## 本次范围

- 主导航增加「个人画像」和「API 设置」。
- 侧边栏底部只保留「使用帮助」和「版本更新」。
- 新增「使用帮助」页面，提供快速开始、采集职位、职位分析和常见问题目录。
- 新增「版本更新」页面，展示当前版本、最新版本、更新亮点和去更新入口。
- 页面沿用工作台现有主题 token，不引入 Stitch 独立颜色体系。

## 当前边界

- 当前版本信息暂时由页面常量提供。
- 「去更新」暂时提示正式下载页尚未配置，不执行安装或远程代码加载。
- 远程 manifest、版本化帮助内容、本地内容缓存和 SHA-256 校验按 123 号规范作为下一阶段实现。

## 代码路径

- `src/workbench/components/AppShell.tsx`
- `src/workbench/pages/HelpPage.tsx`
- `src/workbench/pages/UpdatesPage.tsx`
- `src/workbench/styles-pages.css`
- `src/workbench/styles-responsive.css`

## 验收标准

- [x] 个人画像和 API 设置位于主导航区域。
- [x] 侧边栏底部只显示使用帮助和版本更新。
- [x] 使用帮助页面可在工作台内打开。
- [x] 版本更新页面沿用项目主题色。
- [x] 页面不包含自动下载安装或远程执行能力。
- [x] typecheck、test、build 通过。
