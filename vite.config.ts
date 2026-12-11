import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      injectRegister: 'auto',
      strategies: 'injectManifest',
      srcDir: 'src',
      filename: 'sw.ts',
      includeAssets: ['icons/*.svg', 'config/*.json'],
      manifest: {
        name: 'Enjoy · La Plagne',
        short_name: 'Enjoy',
        description: 'Les sorties et les bons plans des saisonniers de La Plagne, au même endroit.',
        lang: 'fr',
        start_url: '/',
        display: 'standalone',
        background_color: '#F5F0E6',
        theme_color: '#1D4B8F',
        icons: [
          { src: '/icons/icon.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'any' },
          { src: '/icons/icon-maskable.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'maskable' },
          { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png' }
        ]
      },
      injectManifest: { globPatterns: ['**/*.{js,css,html,svg,png,woff2,json}'], globIgnores: ['**/*vietnamese*', '**/*cyrillic*', '**/*greek*', '**/maplibre-gl-*'] },
      devOptions: { enabled: false }
    })
  ]
});
