export const ZHILIAN_PLATFORM = 'zhilian';

export function matchesZhilianUrl(url: string): boolean {
  return url.includes('zhaopin.com');
}

