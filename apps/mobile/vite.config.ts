import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, '../..');

export default defineConfig({
  root: __dirname,
  base: './',
  publicDir: path.resolve(repoRoot, 'public'),
  resolve: {
    alias: {
      '@shushan/core': path.resolve(repoRoot, 'packages/core/src'),
    },
  },
  define: {
    __APP_PLATFORM__: JSON.stringify('mobile'),
  },
  server: {
    host: '127.0.0.1',
    port: 5189,
    strictPort: true,
  },
  preview: {
    host: '127.0.0.1',
    port: 4189,
    strictPort: true,
  },
  build: {
    outDir: path.resolve(__dirname, 'dist'),
    emptyOutDir: true,
    sourcemap: false,
    assetsInlineLimit: 4096,
    chunkSizeWarningLimit: 1200,
  },
});
