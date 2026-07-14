# 313 Resume Editor

最后更新：2026-07-14

## 功能目标

在简历工作台中提供受约束的富文本编辑器，让用户修改 AI 草稿并继续复用现有 HTML / PDF 模板链路。

## 开发前检查结果

- 已检查 901：扩展 310 Resume Strategy。
- 已检查 902：复用 ResumeDraft、ResumeViewModel、模板注册表和打印 PDF。
- 已检查 903：草稿到编辑文档、编辑文档到 ResumeDraft 的转换抽到 `src/resume/document.ts`。
- 涉及数据模型：新增 `ResumeDocument`。

## 编辑器范围

- Tiptap React 编辑器。
- 标题、正文、加粗、斜体、下划线、列表、撤销、重做。
- 自动保存、保存状态、恢复 AI 草稿。
- 禁止任意颜色、字体和绝对定位。

## 持久化

- key：`resumeDocumentsByBucket`。
- value：`Record<bucketId, ResumeDocument>`。
- 富文本正文保存为 Tiptap JSON。
- 模板选择继续使用 `selectedResumeTemplateId`。

## 验收

- AI 草稿可以初始化工作稿。
- 编辑内容可以自动保存并在重开窗口后恢复。
- 恢复 AI 草稿需要用户确认。
- HTML 预览和 PDF 使用编辑后的内容。

## 2026-07-14 验证记录

- 富文本工作稿恢复为 760 × 1075px 的白色 A4 纸张，并在画布内独立滚动。
- 工具栏、版本信息和章节检查器在编辑时保持可见。
- 导出前将 `ResumeDocument` 回写到草稿，确保使用用户编辑后的内容。
- 重新生成和恢复 AI 初稿均需要用户确认，避免静默覆盖当前工作稿。
