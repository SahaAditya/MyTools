import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';
import { prerender } from './plugins/prerender';

// GitHub Pages serves the site from /<repo>/; the workflow sets BASE_PATH=/MyTools/.
const base = process.env.BASE_PATH || '/';
const siteUrl = (process.env.SITE_URL || 'http://localhost:4173').replace(/\/$/, '');

export default defineConfig({
  base,
  plugins: [
    react(),
    prerender({ base, siteUrl }),
    VitePWA({
      registerType: 'prompt',
      injectRegister: null, // registered from src/lib/pwa.ts
      includeAssets: ['favicon.svg', 'favicon.ico', 'apple-touch-icon.png'],
      manifest: {
        id: base,
        name: 'MyTools — Private File Converter',
        short_name: 'MyTools',
        description: 'Convert images, PDFs, documents and data files 100% in your browser. No uploads, works offline.',
        start_url: base,
        scope: base,
        display: 'standalone',
        background_color: '#ffffff',
        theme_color: '#3355ff',
        categories: ['utilities', 'productivity'],
        icons: [
          { src: 'pwa-192x192.png', sizes: '192x192', type: 'image/png' },
          { src: 'pwa-512x512.png', sizes: '512x512', type: 'image/png' },
          { src: 'maskable-512x512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        // Precache everything (all tools, workers, WASM, prerendered pages) for full offline use.
        globPatterns: ['**/*.{js,mjs,css,html,wasm,svg,png,ico,webmanifest,txt,xml}'],
        maximumFileSizeToCacheInBytes: 10 * 1024 * 1024,
        navigateFallback: `${base}index.html`,
        navigateFallbackDenylist: [/\/[^/?]+\.[^/]+$/],
        directoryIndex: 'index.html',
        cleanupOutdatedCaches: true,
        clientsClaim: true,
      },
      devOptions: { enabled: false },
    }),
  ],
  worker: {
    format: 'es',
  },
  optimizeDeps: {
    exclude: ['@jsquash/jxl'],
  },
  build: {
    target: 'es2022',
    sourcemap: false,
    chunkSizeWarningLimit: 3000,
  },
});
