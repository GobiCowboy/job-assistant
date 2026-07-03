import { describe, expect, it } from 'vitest';
import { sanitizeMeta } from '../../src/logging';

describe('sanitizeMeta', () => {
  it('redacts known sensitive keys', () => {
    expect(
      sanitizeMeta({
        cookie: 'secret',
        responseBody: { raw: true },
        platformJobId: 'abc123'
      })
    ).toEqual({
      cookie: '[redacted]',
      responseBody: '[redacted]',
      platformJobId: 'abc123'
    });
  });
});

