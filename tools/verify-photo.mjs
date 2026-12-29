// Vérifie dans un vrai Chrome (headless) que la lecture d'une photo fonctionne sur la construction de production :
// fichiers de reconnaissance servis par l'application, lecture des chiffres, écran de vérification, hors ligne.
// Prérequis : `npm run build`, puis `npm run verify:photo`.
//   CHROME_PATH=/chemin/vers/chrome   pour désigner le navigateur (défaut : Chrome ou Chromium système)
//   --offline                          recharge aussi l'application sans réseau avant de lire les photos
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import puppeteer from 'puppeteer-core'
import { preview } from 'vite'

const chromePath =
  process.env.CHROME_PATH ?? ['/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser'].find(existsSync)
if (!chromePath) {
  console.error('Chrome introuvable : définissez CHROME_PATH.')
  process.exit(2)
}
const offline = process.argv.includes('--offline')
const dir = join(import.meta.dirname, '..', 'tests', 'fixtures', 'vision')
const expected = JSON.parse(readFileSync(join(dir, 'expected.json'), 'utf8'))
let failures = 0
const check = (label, ok, detail = '') => {
  if (!ok) failures++
  console.log(`${ok ? 'OK    ' : 'ÉCHEC '} ${label}${detail ? ` (${detail})` : ''}`)
}

const server = await preview({ logLevel: 'silent', preview: { host: '127.0.0.1', port: 0 } })
const url = server.resolvedUrls.local[0]
const browser = await puppeteer.launch({ executablePath: chromePath, headless: true })
try {
  const page = await browser.newPage()
  await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true })
  const requests = []
  page.on('request', (r) => requests.push(r.url()))
  page.on('pageerror', (e) => console.log('Erreur de page :', String(e)))
  await page.goto(url, { waitUntil: 'networkidle0' })
  await page.evaluate(async () => (await navigator.serviceWorker.ready).active?.state)
  if (offline) {
    await new Promise((r) => setTimeout(r, 1500))
    await page.setOfflineMode(true)
    await page.reload({ waitUntil: 'networkidle0' })
    check('l’application se recharge hors ligne', (await page.$eval('h1', (el) => el.textContent)) === 'Assistant Sudoku')
  }
  for (const { file, givens } of expected) {
    await page.goto(url, { waitUntil: 'networkidle0' })
    await page.evaluate(() => localStorage.clear())
    await page.reload({ waitUntil: 'networkidle0' })
    const started = Date.now()
    const input = await page.waitForSelector('input[aria-label="Image de la grille"]')
    await input.uploadFile(join(dir, file))
    await page.waitForSelector('[role=grid]', { timeout: 180000 })
    const labels = await page.$$eval('[role=gridcell]', (cells) => cells.map((c) => c.getAttribute('aria-label')))
    const read = labels.map((l) => (/, (\d), énoncé$/.exec(l) ?? [])[1] ?? '.').join('')
    const wrong = [...givens].filter((c, i) => c !== read[i]).length
    check(`${file} : grille lue`, wrong <= 1, `${wrong} case(s) fausse(s), ${((Date.now() - started) / 1000).toFixed(1)} s`)
    if (file === 'giga-104-photo.jpg') await page.screenshot({ path: process.env.PHOTO_SCREENSHOT ?? '/tmp/verify-photo.png' })
  }
  // Photos prises à plat : certaines sont à l'envers ; la grille doit être remise à l'endroit, à solution unique.
  for (const file of ['20261229_150132.jpg', '20261229_150312.jpg', '20261229_150416.jpg']) {
    await page.goto(url, { waitUntil: 'networkidle0' })
    await page.evaluate(() => localStorage.clear())
    await page.reload({ waitUntil: 'networkidle0' })
    const started = Date.now()
    const input = await page.waitForSelector('input[aria-label="Image de la grille"]')
    await input.uploadFile(join(dir, file))
    await page.waitForSelector('[role=grid]', { timeout: 180000 })
    await page.waitForFunction(() => /Solution unique|solution/.test(document.querySelector('[role=status]')?.textContent ?? ''))
    const status = await page.$eval('[role=status]', (el) => el.textContent)
    check(`${file} : remise à l’endroit, solution unique`, /Solution unique/.test(status ?? ''), `${status}, ${((Date.now() - started) / 1000).toFixed(1)} s`)
  }
  const outside = requests.filter((r) => !r.startsWith(url) && !r.startsWith('data:') && !r.startsWith('blob:'))
  check('aucune requête hors de l’application', outside.length === 0, outside.slice(0, 3).join(', '))
  check('les fichiers de reconnaissance viennent de l’application', requests.some((r) => r.includes('/ocr/eng.traineddata.gz')))
} finally {
  await browser.close()
  await server.close()
}
process.exit(failures === 0 ? 0 : 1)
