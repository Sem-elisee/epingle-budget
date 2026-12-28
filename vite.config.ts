import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import tailwind from '@tailwindcss/vite'
import { VitePWA } from 'vite-plugin-pwa'
import iphones from './scripts/iphones.json' with { type: 'json' }
import { SYNC_KEY, SYNC_URL } from './src/sync-config.ts'

// Posée au build seulement : le rechargement à chaud de Vite a besoin de scripts en ligne.
const CSP = "default-src 'self'; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline'; font-src 'self' data:; object-src 'none'; base-uri 'none'"

/** Seule adresse que l'app peut joindre, ou rien. Une configuration douteuse arrête le build. */
function connectSrc(mode: string) {
  const env = loadEnv(mode, process.cwd(), 'VITE_SYNC_')
  const url = env.VITE_SYNC_URL || SYNC_URL
  const key = env.VITE_SYNC_KEY || SYNC_KEY
  if (!url && !key) return ''
  if (!url || !key) throw new Error('sync-config.ts : il faut l’adresse ET la clé, ou aucune des deux')
  if (!key.startsWith('sb_publishable_')) throw new Error('sync-config.ts : seule la clé « publishable » (sb_publishable_…) peut aller dans l’app')
  const { origin, protocol, hostname } = new URL(url)
  if (protocol !== 'https:' && hostname !== '127.0.0.1') throw new Error('sync-config.ts : l’adresse doit commencer par https://')
  return `; connect-src 'self' ${origin}`
}

export default defineConfig(({ mode }) => ({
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
      transformIndexHtml: () => [{ tag: 'meta', injectTo: 'head-prepend', attrs: { 'http-equiv': 'Content-Security-Policy', content: CSP + connectSrc(mode) } }],
    },
    {
      name: 'ouverture',
      apply: 'build',
      transformIndexHtml: {
        order: 'post',
        handler(html) {
          // La feuille de style passe après l'écran d'ouverture : il s'affiche sans l'attendre.
          const css = html.match(/<link rel="stylesheet"[^>]*>/)?.[0]
          if (!css || !html.includes('<div id="root">')) throw new Error('index.html : feuille de style ou #root introuvable')
          return {
            html: html.replace(css, '').replace('<div id="root">', () => `${css}\n    <div id="root">`),
            tags: iphones.map(([w, h, d]) => ({ tag: 'link', injectTo: 'head' as const, attrs: {
              rel: 'apple-touch-startup-image', href: `./ios/${w * d}x${h * d}.png`,
              media: `(device-width: ${w}px) and (device-height: ${h}px) and (-webkit-device-pixel-ratio: ${d}) and (orientation: portrait)`,
            } })),
          }
        },
      },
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
        background_color: '#17315c',
        theme_color: '#17315c',
        icons: [
          { src: 'icon-192.png?v=3', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png?v=3', sizes: '512x512', type: 'image/png' },
          { src: 'icon-512.png?v=3', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      // Sans skipWaiting, une nouvelle version attend la fermeture de tous les onglets.
      // « ?v= » ne sert qu'à rafraîchir les icônes : hors ligne, le fichier sans paramètre répond.
      workbox: { skipWaiting: true, clientsClaim: true, ignoreURLParametersMatching: [/^utm_/, /^fbclid$/, /^v$/], globPatterns: ['**/*.{js,css,html,svg,png,woff2}'], globIgnores: ['ios/**'] },
    }),
  ],
}))
