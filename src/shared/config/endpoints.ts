const BUILD_ENV = import.meta.env as Record<string, string | undefined>;

/**
 * 官方服务地址属于部署配置，不属于业务代码或凭证。
 * 未注入时使用无效占位域名，避免把个人生产地址提交到仓库。
 */
export const OFFICIAL_MODEL_BASE_URL = normalizeBaseUrl(
  BUILD_ENV.VITE_OFFICIAL_MODEL_BASE_URL,
  'https://model.example.invalid/v1'
);

export const OFFICIAL_MODEL_ORIGIN = new URL(OFFICIAL_MODEL_BASE_URL).origin;
export const OFFICIAL_BILLING_ORIGIN = normalizeOrigin(
  BUILD_ENV.VITE_OFFICIAL_BILLING_ORIGIN,
  'https://billing.example.invalid'
);

function normalizeBaseUrl(value: string | undefined, fallback: string): string {
  const candidate = value?.trim() || fallback;
  return candidate.replace(/\/$/, '');
}

function normalizeOrigin(value: string | undefined, fallback: string): string {
  const candidate = value?.trim() || fallback;
  return new URL(candidate).origin;
}
