# Workbench Design QA

Date: 2026-07-14

## Comparison target

- Source visual truth:
  - `docs/assets/workbench/data-collection.png`
  - `docs/assets/workbench/job-analysis.png`
  - `docs/assets/workbench/resume-workbench.png`
  - `docs/assets/workbench/candidate-profile-modular.png`
  - `docs/assets/workbench/api-settings.png`
- User-reported pre-fix screenshots:
  - `/Users/jago/.codex/visualizations/2026/07/13/019f5b60-a685-7970-a278-da399de9d7c6/workbench-audit-2026-07-14/`
- Browser-rendered implementation screenshots:
  - `/Users/jago/.codex/visualizations/2026/07/13/019f5b60-a685-7970-a278-da399de9d7c6/workbench-design-qa/01-capture.png`
  - `/Users/jago/.codex/visualizations/2026/07/13/019f5b60-a685-7970-a278-da399de9d7c6/workbench-design-qa/02-analysis.png`
  - `/Users/jago/.codex/visualizations/2026/07/13/019f5b60-a685-7970-a278-da399de9d7c6/workbench-design-qa/03-resume.png`
  - `/Users/jago/.codex/visualizations/2026/07/13/019f5b60-a685-7970-a278-da399de9d7c6/workbench-design-qa/04-profile-final.png`
  - `/Users/jago/.codex/visualizations/2026/07/13/019f5b60-a685-7970-a278-da399de9d7c6/workbench-design-qa/05-settings.png`
  - `/Users/jago/.codex/visualizations/2026/07/13/019f5b60-a685-7970-a278-da399de9d7c6/workbench-design-qa/06-resume-half-960.png`
  - `/Users/jago/.codex/visualizations/2026/07/13/019f5b60-a685-7970-a278-da399de9d7c6/workbench-design-qa/iteration-3/capture.png`
  - `/Users/jago/.codex/visualizations/2026/07/13/019f5b60-a685-7970-a278-da399de9d7c6/workbench-design-qa/iteration-3/analysis.png`
  - `/Users/jago/.codex/visualizations/2026/07/13/019f5b60-a685-7970-a278-da399de9d7c6/workbench-design-qa/iteration-3/profile.png`
  - `/Users/jago/.codex/visualizations/2026/07/13/019f5b60-a685-7970-a278-da399de9d7c6/workbench-design-qa/iteration-3/settings.png`
- Full-view comparison evidence:
  - `/Users/jago/.codex/visualizations/2026/07/13/019f5b60-a685-7970-a278-da399de9d7c6/workbench-design-qa/comparisons/01-capture-compare.png`
  - `/Users/jago/.codex/visualizations/2026/07/13/019f5b60-a685-7970-a278-da399de9d7c6/workbench-design-qa/comparisons/02-analysis-compare.png`
  - `/Users/jago/.codex/visualizations/2026/07/13/019f5b60-a685-7970-a278-da399de9d7c6/workbench-design-qa/comparisons/03-resume-compare.png`
  - `/Users/jago/.codex/visualizations/2026/07/13/019f5b60-a685-7970-a278-da399de9d7c6/workbench-design-qa/comparisons/04-profile-compare.png`
  - `/Users/jago/.codex/visualizations/2026/07/13/019f5b60-a685-7970-a278-da399de9d7c6/workbench-design-qa/comparisons/05-settings-compare.png`
- Focused comparison evidence:
  - `comparisons/focus-analysis-inspector.png`
  - `comparisons/focus-resume-paper.png`
  - `comparisons/focus-profile-editor.png`

## Viewports and states

- Full workbench: 1707 × 1067 CSS pixels.
- Minimum half-screen acceptance: 960 × 820 CSS pixels.
- States checked: data capture, selected analyzed job, generated resume document, selected project profile module, configured provider form.
- Primary interactions checked: navigation between all pages, resume generation fallback, profile module selection, 960px collapsed navigation.
- Browser console: no warnings or errors.

## Comparison history

### Iteration 1 — user screenshots

- P1: the page shell and content scrolled together, hiding page context and primary actions.
- P1: analysis scores used `score * 100` even though the documented scale is 0–5, producing 250% and 350%.
- P1: resume editor had no A4 paper boundary and did not establish a one-page resume workspace.
- P1: all cards had similar weight, so capture, analysis, profile and settings lacked a single primary task.
- P2: profile used one generic textarea and did not compare original facts with the AI result.
- P2: settings omitted the provider selection step from the Stitch reference.

### Fixes applied

- Locked the application shell to the viewport and moved scrolling into tables, inspectors, editors and settings panels.
- Added `analysisScoreToPercent()` for the documented 0–5 score scale, with clamping tests.
- Restored a white A4 resume paper, fixed toolbar, document outline and target keyword inspector.
- Added one primary task and one primary action per page.
- Added compact profile module navigation, structured project fields and side-by-side original/AI panes.
- Restored provider cards and an explicit connection state to API settings.
- Added accessible names to icon-only collapsed navigation.

### Iteration 2 — post-fix browser evidence

- No document-level vertical or horizontal overflow at 1707 × 1067.
- No document-level horizontal or vertical overflow at 960 × 820.
- Resume canvas scrolls independently (`819px` client height, `1123px` scroll height); the A4 paper remains `760 × 1075px` at full width.
- Analysis list and inspector use independent `overflow: auto` regions.
- Analysis scores render as 86% for 4.3/5 and 74% for 3.7/5.
- The collapsed 72px sidebar retains accessible names for all navigation controls.

### Iteration 3 — focused workflow verification

- Capture status is controlled by a page-level Switch; the recent jobs table includes a URL column.
- Analysis supports select all, per-row selection, per-row analysis and batch analysis; the inspector orders analysis above job details.
- Profile work-history input preserved leading spaces, a blank line and three newline characters through polish and confirmed replacement.
- Profile save, profile polish, API save, incomplete configuration and successful connection test all produced visible Toast feedback.
- API connection testing uses a real runtime request in the extension; local browser QA uses the runtime mock to avoid sending test credentials.

## Required fidelity surfaces

- Fonts and typography: hierarchy now matches the compact tool-like Stitch direction; resume body deliberately uses a print-oriented serif stack within the paper only.
- Spacing and layout rhythm: 4px-based spacing, 4–8px radii and restrained one-level surfaces are consistent; content is constrained to 1680px.
- Colors and tokens: white, neutral gray and `#6C4CF1` remain the only primary visual system; semantic green and amber are limited to states.
- Image and asset fidelity: the supplied brand mark and Phosphor icon set are used; no placeholder or hand-drawn image assets were introduced.
- Copy and content: technical section kinds were translated to Chinese, the capture URL was moved to a disclosure, and each page now states the next user task.

## Remaining P3 polish

- The resume bundle remains large because Tiptap is part of the main UI chunk; this is a performance follow-up, not a visual blocker.
- Source Stitch captures use a different aspect ratio from the live full-screen viewport; comparisons were letterboxed without distorting either image.

## Final result

final result: passed
