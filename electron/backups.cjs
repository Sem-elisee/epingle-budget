const { app, ipcMain, shell } = require('electron')
const fs = require('node:fs/promises')
const path = require('node:path')

const NAME = /^[A-Z0-9][A-Z0-9-]{0,40}-save-\d{2}-\d{2}-\d{4}_\d{2}h\d{2}(-\d+)?\.json$/
const folder = () => path.join(app.getPath('documents'), 'Epingle', 'Sauvegardes')

function check(file) {
  if (typeof file !== 'string' || !NAME.test(file)) throw new Error('Nom de sauvegarde refusé')
  return path.join(folder(), file)
}

module.exports = function registerBackups() {
  const handle = (channel, fn) => ipcMain.handle(channel, (e, ...args) => {
    if (!e.senderFrame?.url.startsWith('app://epingle/')) throw new Error('Origine refusée')
    return fn(...args)
  })
  handle('backup:save', async (file, content) => {
    check(file)
    if (typeof content !== 'string') throw new Error('Contenu refusé')
    await fs.mkdir(folder(), { recursive: true })
    // Deux sauvegardes dans la même minute : la seconde prend un numéro, rien n'est écrasé.
    for (let n = 1; n < 100; n++) {
      const name = n === 1 ? file : file.replace(/\.json$/, `-${n}.json`)
      try { await fs.writeFile(path.join(folder(), name), content, { flag: 'wx' }); return name }
      catch (e) { if (e.code !== 'EEXIST') throw e }
    }
    throw new Error('Trop de sauvegardes dans la même minute')
  })
  handle('backup:list', async () => {
    const names = (await fs.readdir(folder()).catch(() => [])).filter((n) => NAME.test(n))
    const files = await Promise.all(names.map(async (n) => ({ file: n, at: (await fs.stat(path.join(folder(), n))).mtimeMs })))
    return files.sort((a, b) => b.at - a.at).slice(0, 30).map((f) => f.file)
  })
  handle('backup:read', (file) => fs.readFile(check(file), 'utf8'))
  handle('backup:open', async () => {
    await fs.mkdir(folder(), { recursive: true })
    await shell.openPath(folder())
  })
}
