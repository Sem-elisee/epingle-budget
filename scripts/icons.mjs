// Génère les icônes PNG à partir de public/logo.svg.
import { mkdir } from 'node:fs/promises'
import sharp from 'sharp'

const src = 'public/logo.svg'
await mkdir('build', { recursive: true })
await sharp(src).resize(180).png().toFile('public/apple-touch-icon.png')
await sharp(src).resize(48).png().toFile('public/logo-48.png')
for (const s of [192, 512]) await sharp(src).resize(s).png().toFile(`public/icon-${s}.png`)

// Icône de bureau : coins arrondis et marge transparente, comme les apps macOS.
const mask = Buffer.from('<svg width="824" height="824"><rect width="824" height="824" rx="185"/></svg>')
const tile = await sharp(src).resize(824).composite([{ input: mask, blend: 'dest-in' }]).png().toBuffer()
await sharp({ create: { width: 1024, height: 1024, channels: 4, background: '#0000' } })
  .composite([{ input: tile, left: 100, top: 100 }]).png().toFile('build/icon.png')
