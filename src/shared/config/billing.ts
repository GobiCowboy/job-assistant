export function buildEmployeeBillingUrl(origin: string, extensionId = ''): string {
  const url = new URL('/employee/', origin);
  url.searchParams.set('from', 'extension');
  if (extensionId) url.searchParams.set('extId', extensionId);
  return url.toString();
}
