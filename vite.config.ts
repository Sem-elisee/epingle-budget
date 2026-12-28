import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwind from '@tailwindcss/vite'
import { VitePWA } from 'vite-plugin-pwa'

// Posée au build seulement : le rechargement à chaud de Vite a besoin de scripts en ligne.
const CSP = "default-src 'self'; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline'; font-src 'self' data:; object-src 'none'; base-uri 'none'"

export default defineConfig({
  // Chemins relatifs : le même build marche sur GitHub Pages, Netlify et dans Electron.
  base: './',
  server: { port: 3000 },
  preview: { port: 3000 },
  plugins: [
    react(),
    tailwind(),
    {
      name: 'csp',
      apply: 'build',
      transformIndexHtml: () => [{ tag: 'meta', injectTo: 'head-prepend', attrs: { 'http-equiv': 'Content-Security-Policy', content: CSP } }],
    },
    VitePWA({
      registerType: 'autoUpdate',
      injectRegister: false,
      includeAssets: ['logo.svg', 'apple-touch-icon.png'],
      manifest: {
        name: 'Épingle, mon budget',
        short_name: 'Épingle',
        description: 'Ton budget sous forme de tableau d’épingles',
        lang: 'fr',
        display: 'standalone',
        start_url: './',
        scope: './',
        background_color: '#ffffff',
        theme_color: '#ffffff',
        icons: [
          { src: 'icon-192.png?v=3', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png?v=3', sizes: '512x512', type: 'image/png' },
          { src: 'icon-512.png?v=3', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      // Sans skipWaiting, une nouvelle version attend la fermeture de tous les onglets.
      // « ?v= » ne sert qu'à rafraîchir les icônes : hors ligne, le fichier sans paramètre répond.
      workbox: { skipWaiting: true, clientsClaim: true, ignoreURLParametersMatching: [/^utm_/, /^fbclid$/, /^v$/], globPatterns: ['**/*.{js,css,html,svg,png,woff2}'] },
    }),
  ],
})
