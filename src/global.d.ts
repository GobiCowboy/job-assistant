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
