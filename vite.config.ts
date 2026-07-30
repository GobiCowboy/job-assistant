import { defineConfig, loadEnv, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { readFileSync } from 'node:fs';

const ROOT_DIR = fileURLToPath(new URL('.', import.meta.url));

const MANIFEST_CONFIG_PATH = resolve(ROOT_DIR, 'manifest.config.json');

function resolveAiConfig(env: Record<string, string>) {
  return {
    providerId: 'official',
    providerLabel: '求职助手',
    baseUrl: normalizeBaseUrl(env.VITE_OFFICIAL_MODEL_BASE_URL, 'https://model.example.invalid/v1'),
    apiKey: '',
    model: '',
    activeMode: 'official',
    customProfile: {
      providerId: 'deepseek',
      providerLabel: 'DeepSeek',
      baseUrl: 'https://api.deepseek.com/v1',
      apiKey: '',
      model: 'deepseek-v4-flash',
      connectionStatus: 'untested'
    }
  };
}

function normalizeBaseUrl(value: string | undefined, fallback: string): string {
  return (value?.trim() || fallback).replace(/\/$/, '');
}

function createManifestPlugin(modelBaseUrl: string, billingOrigin: string): Plugin {
  return {
    name: 'job-collector-manifest',
    generateBundle() {
      const template = JSON.parse(readFileSync(MANIFEST_CONFIG_PATH, 'utf8')) as Record<string, unknown>;
      const replaceTokens = (value: unknown): unknown => {
        if (typeof value === 'string') {
          return value
            .replaceAll('__OFFICIAL_MODEL_ORIGIN__', new URL(modelBaseUrl).origin)
            .replaceAll('__OFFICIAL_BILLING_ORIGIN__', new URL(billingOrigin).origin);
        }
        if (Array.isArray(value)) return value.map(replaceTokens);
        if (value && typeof value === 'object') {
          return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, replaceTokens(item)]));
        }
        return value;
      };

      this.emitFile({
        type: 'asset',
        fileName: 'manifest.json',
        source: JSON.stringify(replaceTokens(template), null, 2)
      });
    }
  };
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  const modelBaseUrl = normalizeBaseUrl(env.VITE_OFFICIAL_MODEL_BASE_URL, 'https://model.example.invalid/v1');
  const billingOrigin = env.VITE_OFFICIAL_BILLING_ORIGIN?.trim() || 'https://billing.example.invalid';

  return {
  plugins: [react(), createManifestPlugin(modelBaseUrl, billingOrigin)],
  server: {
    host: '0.0.0.0',
    allowedHosts: ['terminal.local']
  },
  define: {
    __JOB_COLLECTOR_AI_CONFIG__: JSON.stringify(resolveAiConfig(env))
  },
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    modulePreload: false,
    rollupOptions: {
      input: {
        popup: resolve(ROOT_DIR, 'popup.html'),
        background: resolve(ROOT_DIR, 'src/background/index.ts')
      },
      output: {
        entryFileNames: '[name].js',
        chunkFileNames: 'chunks/[name].js',
        assetFileNames: 'assets/[name].[ext]'
      }
    }
  }
  };
});
