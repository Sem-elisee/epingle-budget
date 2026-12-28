// Génère les icônes PNG et ICO à partir de public/logo.svg.
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import sharp from 'sharp'

const src = 'public/logo.svg'
// Le SVG est agrandi avant le rendu, sinon les grandes tailles seraient floues.
const logo = (s) => sharp(src, { density: Math.max(72, (72 * s) / 512) }).resize(s)
const rounded = (s, r) => logo(s).composite([{ input: Buffer.from(`<svg width="${s}" height="${s}"><rect width="${s}" height="${s}" rx="${r}"/></svg>`), blend: 'dest-in' }])

await mkdir('build', { recursive: true })
await logo(180).png().toFile('public/apple-touch-icon.png')
await logo(48).png().toFile('public/logo-48.png')
for (const s of [192, 512]) await logo(s).png().toFile(`public/icon-${s}.png`)

// iPhone : fond marine uni pendant le lancement, sinon iOS affiche du blanc avant l'écran d'ouverture.
await mkdir('public/ios', { recursive: true })
for (const [w, h, d] of JSON.parse(await readFile('scripts/iphones.json', 'utf8')))
  await sharp({ create: { width: w * d, height: h * d, channels: 3, background: '#17315C' } }).png({ palette: true, colours: 2, compressionLevel: 9 }).toFile(`public/ios/${w * d}x${h * d}.png`)

// macOS : coins arrondis et marge transparente.
await sharp({ create: { width: 1024, height: 1024, channels: 4, background: '#0000' } })
  .composite([{ input: await rounded(824, 185).png().toBuffer(), left: 100, top: 100 }]).png().toFile('build/icon.png')

// Windows : jusqu'à 48 px, le dessin est agrandi, sans liseré, et calé sur les pixels pour rester net.
const small = (s) => {
  const a = Math.round((s * 7) / 16), b = s - a, gap = Math.max(1, Math.round(s / 16)), r = (s * 6) / 16
  return sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${s}" height="${s}"><rect width="${s}" height="${s}" rx="${s * 0.2}" fill="#17315C"/>
    <path d="M${a} ${b}v${-r}a${r} ${r} 0 1 0 ${r} ${r}Z" fill="#FFC533"/><path d="M${a + gap} ${b - gap}v${-r}a${r} ${r} 0 0 1 ${r} ${r}Z" fill="#FFF"/></svg>`))
}
const image = async (s) => {
  const img = s <= 48 ? small(s) : rounded(s, s * 0.2)
  if (s === 256) return img.png().toBuffer()
  // Sous 256 px, le format ICO classique : bitmap BGRA de bas en haut, puis masque vide.
  const px = await img.ensureAlpha().raw().toBuffer()
  const head = Buffer.alloc(40)
  head.writeUInt32LE(40, 0); head.writeInt32LE(s, 4); head.writeInt32LE(s * 2, 8); head.writeUInt16LE(1, 12); head.writeUInt16LE(32, 14)
  const rows = Array.from({ length: s }, (_, y) => px.subarray((s - 1 - y) * s * 4, (s - y) * s * 4))
  const bgra = Buffer.concat(rows)
  for (let i = 0; i < bgra.length; i += 4) [bgra[i], bgra[i + 2]] = [bgra[i + 2], bgra[i]]
  return Buffer.concat([head, bgra, Buffer.alloc(Math.ceil(s / 32) * 4 * s)])
}
const sizes = [16, 20, 24, 32, 40, 48, 64, 128, 256]
const images = await Promise.all(sizes.map(image))
const dir = Buffer.alloc(6 + 16 * sizes.length)
dir.writeUInt16LE(1, 2); dir.writeUInt16LE(sizes.length, 4)
let offset = dir.length
sizes.forEach((s, i) => {
  const o = 6 + 16 * i
  dir[o] = dir[o + 1] = s % 256
  dir.writeUInt16LE(1, o + 4); dir.writeUInt16LE(32, o + 6); dir.writeUInt32LE(images[i].length, o + 8); dir.writeUInt32LE(offset, o + 12)
  offset += images[i].length
})
await writeFile('build/icon.ico', Buffer.concat([dir, ...images]))
