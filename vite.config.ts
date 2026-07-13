import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT_DIR = fileURLToPath(new URL('.', import.meta.url));

function resolveAiConfig() {
  const deepseekUrl = process.env.MODEL_CLOUD_DEEPSEEK_URL || '';
  const deepseekKey = process.env.MODEL_CLOUD_DEEPSEEK_KEY || '';
  const deepseekModel = process.env.MODEL_CLOUD_DEEPSEEK || 'deepseek-chat';

  return {
    providerId: 'deepseek',
    providerLabel: 'DeepSeek',
    baseUrl: deepseekUrl,
    apiKey: deepseekKey,
    model: deepseekModel
  };
}

export default defineConfig({
  plugins: [react()],
  server: {
    host: '0.0.0.0',
    allowedHosts: ['terminal.local']
  },
  define: {
    __JOB_COLLECTOR_AI_CONFIG__: JSON.stringify(resolveAiConfig())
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
});
