import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'

export default defineConfig({
  base: './',
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['icon.svg'],
      manifest: {
        name: 'Kassensystem', short_name: 'Kasse', lang: 'de', display: 'standalone',
        description: 'Kasse, Lager, Statistik und Schulden für den Verkaufsstand',
        background_color: '#e9f1ee', theme_color: '#0d3b36',
        icons: [{ src: 'icon.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'any' }],
      },
      workbox: { globPatterns: ['**/*.{js,css,html,svg,woff2}'], maximumFileSizeToCacheInBytes: 6_000_000 },
    }),
  ],
  test: { include: ['tests/**/*.test.ts'], testTimeout: 30000 },
})
