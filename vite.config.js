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
    // One offline bundle for the APK; three.js makes it ~0.8 MB (≈0.2 MB gzipped).
    chunkSizeWarningLimit: 1000,
  },
  server: { host: '127.0.0.1', port: 5173 },
  preview: { host: '127.0.0.1', port: 4173 },
});
