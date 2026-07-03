import { defineConfig } from 'vite';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT_DIR = fileURLToPath(new URL('.', import.meta.url));

export default defineConfig({
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    modulePreload: false,
    rollupOptions: {
      input: {
        popup: resolve(ROOT_DIR, 'popup.html'),
        background: resolve(ROOT_DIR, 'src/background/index.ts'),
        content: resolve(ROOT_DIR, 'src/content/index.ts'),
        'page-bridge': resolve(ROOT_DIR, 'src/content/page-bridge.ts')
      },
      output: {
        entryFileNames: '[name].js',
        chunkFileNames: 'chunks/[name].js',
        assetFileNames: 'assets/[name].[ext]'
      }
    }
  }
});
