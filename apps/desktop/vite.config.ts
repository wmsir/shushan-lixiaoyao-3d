import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, '../..');
const isSingleFile = process.env.SINGLE_FILE === '1';

export default defineConfig({
  root: __dirname,
  base: './',
  publicDir: path.resolve(repoRoot, 'public'),
  plugins: isSingleFile ? [viteSingleFile()] : [],
  resolve: {
    alias: {
      '@shushan/core': path.resolve(repoRoot, 'packages/core/src'),
    },
  },
  define: {
    __APP_PLATFORM__: JSON.stringify('desktop'),
  },
  server: {
    host: '127.0.0.1',
    port: 5188,
    strictPort: true,
  },
  preview: {
    host: '127.0.0.1',
    port: 4188,
    strictPort: true,
  },
  build: {
    outDir: isSingleFile ? path.resolve(__dirname, 'dist-single') : path.resolve(__dirname, 'dist'),
    emptyOutDir: true,
    sourcemap: !isSingleFile,
    assetsInlineLimit: isSingleFile ? 100_000_000 : 4096,
    chunkSizeWarningLimit: 1200,
  },
});
