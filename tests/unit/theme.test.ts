import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const workbench = readFileSync(new URL('../../src/workbench/styles.css', import.meta.url), 'utf8');
const workbenchPages = readFileSync(new URL('../../src/workbench/styles-pages.css', import.meta.url), 'utf8');
const popup = readFileSync(new URL('../../src/popup/styles.css', import.meta.url), 'utf8');

describe('Job Collector brand theme', () => {
  it('uses the shared PowerPoint orange and Office blue palette', () => {
    expect(workbench).toContain('--primary: #d24726');
    expect(workbench).toContain('--success: #4472c4');
    expect(workbench).toContain('--canvas: #f7f3ee');
    expect(popup).toContain('--accent: #d24726');
    expect(popup).toContain('--accent-2: #4472c4');
    expect(popup).toContain('--bg: #f7f3ee');
  });

  it('does not retain the legacy purple shell colors', () => {
    const shellStyles = `${workbench}\n${workbenchPages}\n${popup}`.toLowerCase();

    expect(shellStyles).not.toContain('#6c4cf1');
    expect(shellStyles).not.toContain('#8b6cf7');
    expect(shellStyles).not.toContain('#f1eeff');
    expect(shellStyles).not.toContain('rgba(108, 76, 241');
    expect(shellStyles).not.toContain('#687146');
    expect(shellStyles).not.toContain('#6e7448');
    expect(shellStyles).not.toContain('#eef0e5');
  });
});
