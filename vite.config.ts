import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT_DIR = fileURLToPath(new URL('.', import.meta.url));

function resolveAiConfig() {
  return {
    providerId: 'official',
    providerLabel: '求职助手',
    baseUrl: 'https://model-api.gobicowboy.cn/v1',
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
