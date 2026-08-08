import { describe, expect, it } from 'vitest';
import {
  compareSemanticVersions,
  getBundledVersionContent,
  validateVersionManifest
} from '../../src/shared/services/version-content';
import manifest from '../../release-content/manifest.json';

describe('version content', () => {
  it('compares semantic versions instead of strings', () => {
    expect(compareSemanticVersions('0.10.0', '0.2.0')).toBeGreaterThan(0);
    expect(compareSemanticVersions('0.2.0', '0.2.0')).toBe(0);
    expect(compareSemanticVersions('0.1.9', '0.2.0')).toBeLessThan(0);
  });

  it('uses the 0.2.0 server content while keeping help matched to 0.1.0', () => {
    const content = getBundledVersionContent();
    expect(validateVersionManifest(manifest).latestVersion).toBe('0.2.0');
    expect(content.latestRelease.version).toBe('0.2.0');
    expect(content.releaseHistory.map((release) => release.version)).toEqual(['0.2.0', '0.1.0']);
    expect(content.currentHelp.version).toBe('0.1.0');
    expect(content.hasUpdate).toBe(true);
  });
});
