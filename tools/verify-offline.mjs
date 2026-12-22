// Vérifie dans un vrai Chrome (headless) que la construction de production est une application installable
// qui s'ouvre sans réseau. Prérequis : `npm run build`, puis `npm run verify:offline`.
//   CHROME_PATH=/chemin/vers/chrome   pour désigner le navigateur (défaut : Chrome ou Chromium système)
//   --screenshot=fichier.png          enregistre une capture au format d'un téléphone
import { existsSync } from 'node:fs'
import puppeteer from 'puppeteer-core'
import { preview } from 'vite'

const chromePath =
  process.env.CHROME_PATH ??
  ['/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser'].find(existsSync)
if (!chromePath) {
  console.error('Chrome introuvable : définissez CHROME_PATH.')
  process.exit(2)
}
const screenshot = process.argv.find((a) => a.startsWith('--screenshot='))?.split('=')[1]

const results = []
function check(label, ok, detail = '') {
  results.push(ok)
  console.log(`${ok ? 'OK    ' : 'ÉCHEC '} ${label}${detail ? ` (${detail})` : ''}`)
}

const server = await preview({ logLevel: 'silent', preview: { host: '127.0.0.1', port: 0 } })
const url = server.resolvedUrls.local[0]
let serverClosed = false
const closeServer = async () => {
  if (!serverClosed) {
    serverClosed = true
    await server.close()
  }
}
console.log(`Adresse testée : ${url}`)
console.log(`Navigateur     : ${chromePath}`)

const browser = await puppeteer.launch({ executablePath: chromePath, headless: true })
try {
  const page = await browser.newPage()
  await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true })
  await page.goto(url, { waitUntil: 'networkidle0' })
  check('la page affiche le titre', (await page.$eval('h1', (el) => el.textContent)) === 'Assistant Sudoku')

  const state = await page.evaluate(async () => {
    const registration = await navigator.serviceWorker.ready
    return registration.active?.state
  })
  check('le service worker est actif', state === 'activated', String(state))

  const cdp = await page.createCDPSession()
  const { url: manifestUrl, errors, data } = await cdp.send('Page.getAppManifest')
  check('le manifeste est lu sans erreur', Boolean(manifestUrl) && errors.length === 0, errors.map((e) => e.message).join('; '))
  const parsed = data ? JSON.parse(data) : {}
  check('le manifeste déclare 3 icônes', Array.isArray(parsed.icons) && parsed.icons.length === 3)
  const { installabilityErrors } = await cdp.send('Page.getInstallabilityErrors')
  check('Chrome juge l’application installable', installabilityErrors.length === 0, installabilityErrors.map((e) => e.errorId).join(', '))

  if (screenshot) await page.screenshot({ path: screenshot })

  // Hors ligne : le serveur est arrêté, la page doit se recharger depuis le cache du service worker.
  await closeServer()
  await page.reload({ waitUntil: 'load' })
  check('la page se recharge serveur arrêté', (await page.$eval('h1', (el) => el.textContent)) === 'Assistant Sudoku')
  const fromWorker = await page.evaluate(() => navigator.serviceWorker.controller !== null)
  check('la page est servie par le service worker', fromWorker)
} finally {
  await browser.close()
  await closeServer()
}

const failed = results.filter((ok) => !ok).length
console.log(failed === 0 ? `\nTout est conforme (${results.length} contrôles).` : `\n${failed} contrôle(s) en échec.`)
process.exit(failed === 0 ? 0 : 1)
