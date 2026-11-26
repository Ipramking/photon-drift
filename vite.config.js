import { defineConfig } from 'vite';

// Relative base so the build works from file-like hosts too (Android asset loader,
// any sub-folder). Everything is bundled locally: no CDN at runtime.
export default defineConfig({
  base: './',
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    target: 'es2020',
    assetsInlineLimit: 0,
    sourcemap: false,
  },
  server: { host: '127.0.0.1', port: 5173 },
  preview: { host: '127.0.0.1', port: 4173 },
});
