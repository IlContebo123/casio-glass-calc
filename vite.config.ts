import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  base: '/casio-glass-calc/',
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['favicon-v4.svg', 'icons/*.png', 'mathlive-fonts/*', 'fonts/*.woff2'],
      manifest: {
        name: 'Scientific Calculator',
        short_name: 'Scientific Calculator',
        description:
          'Offline-first Natural-V.P.A.M. scientific calculator PWA with direct stylus editing and OneNote MathML copy.',
        start_url: '/casio-glass-calc/',
        scope: '/casio-glass-calc/',
        display: 'standalone',
        orientation: 'any',
        theme_color: '#0b1623',
        background_color: '#0b1623',
        icons: [
          {
            src: '/casio-glass-calc/icons/icon-v4-64.png',
            sizes: '64x64',
            type: 'image/png',
            purpose: 'any',
          },
          {
            src: '/casio-glass-calc/icons/icon-v4-192.png',
            sizes: '192x192',
            type: 'image/png',
            purpose: 'any',
          },
          {
            src: '/casio-glass-calc/icons/icon-v4-512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'any',
          },
          {
            src: '/casio-glass-calc/icons/icon-v4-maskable-192.png',
            sizes: '192x192',
            type: 'image/png',
            purpose: 'maskable',
          },
          {
            src: '/casio-glass-calc/icons/icon-v4-maskable-512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'maskable',
          },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,ico,png,svg,woff,woff2,ttf}'],
        maximumFileSizeToCacheInBytes: 8 * 1024 * 1024,
        cleanupOutdatedCaches: true,
      },
    }),
  ],
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('node_modules/mathlive')) return 'vendor-mathlive';
          if (id.includes('node_modules/@cortex-js/compute-engine')) return 'vendor-compute-engine';
          if (id.includes('node_modules/temml')) return 'vendor-temml';
          if (id.includes('node_modules/react') || id.includes('node_modules/react-dom')) return 'vendor-react';
          return undefined;
        },
      },
    },
  },
  test: {
    environment: 'jsdom',
    setupFiles: ['./src/test/setup.ts'],
    globals: true,
  },
});
