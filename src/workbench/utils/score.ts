export function analysisScoreToPercent(score: number | undefined): number | null {
  if (score == null || Number.isNaN(score)) {
    return null;
  }

  return Math.round(Math.max(0, Math.min(5, score)) * 20);
}
