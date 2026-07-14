import { describe, expect, it } from 'vitest';
import { analysisScoreToPercent } from '../../src/workbench/utils/score';

describe('analysisScoreToPercent', () => {
  it('converts the documented 0-5 analysis score to a percentage', () => {
    expect(analysisScoreToPercent(4.2)).toBe(84);
    expect(analysisScoreToPercent(2.5)).toBe(50);
  });

  it('clamps out-of-range values and preserves missing scores', () => {
    expect(analysisScoreToPercent(8)).toBe(100);
    expect(analysisScoreToPercent(-1)).toBe(0);
    expect(analysisScoreToPercent(undefined)).toBeNull();
  });
});
