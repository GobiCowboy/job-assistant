import { describe, expect, it } from 'vitest';
import { buildEmployeeBillingUrl } from '../../src/shared/config/billing';

describe('Employee billing entry', () => {
  it('opens the Employee storefront and carries only extension purchase context', () => {
    expect(buildEmployeeBillingUrl('https://billing.example.invalid', 'abc+/=')).toBe(
      'https://billing.example.invalid/employee/?from=extension&extId=abc%2B%2F%3D'
    );
  });

  it('still targets Employee when the extension id is unavailable', () => {
    expect(buildEmployeeBillingUrl('https://billing.example.invalid')).toBe(
      'https://billing.example.invalid/employee/?from=extension'
    );
  });
});
