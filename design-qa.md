# Design QA — 工作 / 项目经历统一文本框

- Source visual truth: `/var/folders/0h/k8nffn9j7j334rfb7hy768c80000gn/T/TemporaryItems/NSIRD_screencaptureui_7iBaHF/Screenshot 2026-07-30 at 12.40.07.png`
- Implementation screenshot: `/tmp/employee-profile-unified-field.png`
- Combined comparison: `/tmp/employee-profile-unified-comparison.png`
- Source pixels: 1132 × 1044
- Implementation pixels / viewport: 1280 × 720, device scale factor 1
- Normalization: source proportionally resized to 720 px height and placed beside the full application capture
- State: 个人画像 → 项目经历；工作经历另行完成 DOM 与控制台检查

## Full-view comparison

The existing application shell, profile module navigation, two-column comparison layout, typography, border treatment, colors and action placement remain unchanged. The requested product change is visible: the structured project card and “新增项目” control are removed, and the left pane is occupied by one full-height freeform textarea.

## Focused region comparison

The project editor region was inspected at readable scale in the combined comparison. The implementation contains no project number, project name, project time, role fields or add button. The same component path renders exactly one “完整工作经历” textbox for the work module. No separate focused crop was needed because all changed controls are legible in the full comparison.

## Fidelity surfaces

- Fonts and typography: existing product font stack, weights, labels and hierarchy are preserved.
- Spacing and layout rhythm: the unified textarea fills the former card area without adding gaps or causing overflow.
- Colors and visual tokens: existing surface, border, muted-label and primary-action tokens are unchanged.
- Image quality and assets: no image assets are involved in this change; existing Phosphor icons remain unchanged.
- Copy and content: structured-field labels and add controls are removed; placeholder copy explicitly accepts the complete pasted text without requiring semantic splitting.

## Interaction and runtime checks

- Project module exposes exactly one “完整项目经历” textbox.
- Work module exposes exactly one “完整工作经历” textbox.
- “新增项目” and “新增工作经历” controls are absent.
- Old multi-element arrays are covered by unit tests and merge into the single field with blank lines.
- Browser console errors: none.

## Findings

No actionable P0, P1 or P2 mismatch remains. The differences from the source screenshot are the requested product correction.

## Comparison history

- Initial source: structured fields and an add button incorrectly implied reliable project-boundary recognition.
- Fix: replaced the structured cards with one unified freeform field for each module and removed all entry-management controls.
- Post-fix evidence: combined comparison and live DOM checks confirm the simplified structure with no overflow or console errors.

final result: passed
