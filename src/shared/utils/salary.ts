/**
 * BOSS 直聘 / 其他招聘网站对部分文字（主要是薪资）用字符级水印遮罩：
 * 每个字符一个 span + 内联 / 外部 CSS 把真字符隐藏。
 * 这里集中识别这些"被水印 / 乱码"的薪资字符串，让上层把列表里
 * 第一次抓到的那条干净值留下来。
 *
 * 注意：'面议'、'保密'、'未公开'、'登录查看后可见' 这些是 BOSS 真实的
 * 薪资格式（语义化占位），不算乱码，不能误清空。
 */

const BLOCK_CHAR_PATTERN = /[▀-▯▰-▽▾-▿◀-◁◂-◃◄-◅◆-◈◊-○◌-◍◎-◐◑-◒◓-◔◕-◖◗◘-◙◚-◛◜-◝◞-◟◠-◡◢-◣◤-◥◦-◧◨-◩◪-◫◬-◭◮-◯◰-◱◲-◳◴-◵◶-◷◸-◹◺-◻◼-◽◾-◿☀-♿✀-➿⤀-⥿─━│┃]{2,}/;
const FILLER_STARS_PATTERN = /\*{3,}/;
const FILLER_DOTS_PATTERN = /[·・•]{3,}/;

export function looksLikeCorruptedSalary(value: unknown): boolean {
  if (typeof value !== 'string') return false;
  const trimmed = value.trim();
  if (!trimmed) return true;

  if (BLOCK_CHAR_PATTERN.test(trimmed)) return true;
  if (FILLER_STARS_PATTERN.test(trimmed)) return true;
  if (FILLER_DOTS_PATTERN.test(trimmed)) return true;

  return false;
}