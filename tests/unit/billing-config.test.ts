import { describe, expect, it } from 'vitest';
import { buildEmployeeBillingUrl } from '../../src/shared/config/billing';

describe('Employee billing entry', () => {
  it('opens the Employee storefront and carries only extension purchase context', () => {
    expect(buildEmployeeBillingUrl('https://billing.gobicowboy.cn', 'abc+/=')).toBe(
      'https://billing.gobicowboy.cn/employee/?from=extension&extId=abc%2B%2F%3D'
    );
  });

  it('still targets Employee when the extension id is unavailable', () => {
    expect(buildEmployeeBillingUrl('https://billing.gobicowboy.cn')).toBe(
      'https://billing.gobicowboy.cn/employee/?from=extension'
    );
  });
});
