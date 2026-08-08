declare const __JOB_COLLECTOR_AI_CONFIG__: {
  providerId: string;
  providerLabel: string;
  baseUrl: string;
  apiKey: string;
  model: string;
  activeMode?: 'official' | 'custom';
  customProfile?: {
    providerId: string;
    providerLabel: string;
    baseUrl: string;
    apiKey: string;
    model: string;
    connectionStatus?: 'untested' | 'success' | 'failed';
  };
};

interface ImportMetaEnv {
  readonly VITE_OFFICIAL_MODEL_BASE_URL?: string;
  readonly VITE_OFFICIAL_BILLING_ORIGIN?: string;
  readonly VITE_FEEDBACK_URL?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
