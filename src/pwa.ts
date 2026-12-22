import { registerSW } from 'virtual:pwa-register'

/**
 * Enregistre le service worker : après une première visite avec réseau, l'application s'ouvre hors ligne.
 * Les mises à jour s'installent d'elles-mêmes (registerType « autoUpdate »).
 */
export function enableOfflineSupport(): void {
  registerSW({ immediate: true })
}
