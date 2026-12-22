# Conception : squelette web

> Exigences : REQ-WEB-001 et REQ-WEB-002 dans `doc/SPEC.md`.

## Outils retenus (décembre 2026)

| Rôle | Choix | Remarque |
|---|---|---|
| Construction | Vite 8 | exige Node 20.19+ ou 22.12+ |
| Interface | React 19 | |
| Langage | TypeScript 7 | version du gabarit officiel de Vite |
| Tests | Vitest 5 + Testing Library + jsdom | Vitest 5 exige Node 22.12+ |
| Lint | oxlint | le gabarit officiel l'a remplacé ESLint ; `typescript-eslint` n'accepte que TypeScript < 6.1 |
| PWA | vite-plugin-pwa 2 (Workbox) | `registerType: 'autoUpdate'` |
| Node | 24 LTS (`.nvmrc`) | supportée jusqu'en avril 2028 |

La configuration TypeScript, oxlint et les versions viennent du gabarit `create-vite` (react-ts), sans ses
fichiers de démonstration.

## Sous-chemin de publication

GitHub Pages sert le dépôt à `/<nom-du-dépôt>/`. `config/base.ts` renvoie :

- développement : `/` ;
- construction : `BASE_PATH` s'il est défini (normalisé en `/nom/`), sinon `/Assistant-Sudoku-Gael/` ;
- aperçu de la construction (`vite preview`) : comme la construction.

Le workflow renseigne `BASE_PATH` avec le nom réel du dépôt. Dans `index.html`, les fichiers publics sont
référencés par `%BASE_URL%`, que Vite remplace. Dans le manifeste, `start_url` et `scope` valent `./`, relatifs
à l'adresse du manifeste, donc au sous-chemin.

## Défaut trouvé par la vérification en navigateur

Une première version servait l'aperçu à la racine : `vite preview` passe par la même commande interne `serve`
que le serveur de développement, donc la règle « développement : racine » s'y appliquait. Le HTML construit
référence `/Assistant-Sudoku-Gael/assets/…` alors que l'aperçu servait `/` : la page restait vide. Les tests
unitaires et la construction passaient ; c'est `npm run verify:offline`, dans un vrai Chrome, qui l'a révélé.
Correction : `resolveBase` reçoit `isPreview`, fourni par Vite, et un test de régression le couvre.

## Hors ligne et mises à jour

Le service worker pré-charge 16 fichiers (345 Ko) : page, scripts, styles, icônes. Après une première visite avec
réseau, l'application s'ouvre sans réseau. `autoUpdate` installe seul une nouvelle version et prend le contrôle
des onglets ouverts. Tant que l'application n'a pas d'état à perdre, c'est sans risque ; **à revoir quand la
partie en cours existera** (sauvegarde automatique, ou mise à jour proposée à l'utilisateur plutôt qu'imposée).

## Icônes

L'icône est celle de la version Python (`packaging/sudoku.svg` du tag v2.3). Trois dérivés : 192 et 512 (coins
arrondis, transparence), 512 « maskable » (plein cadre, plateau réduit à 70 % pour rester dans la zone de sécurité)
et 180 pour Apple (plein cadre, iOS arrondit lui-même).

## Dépendances et sécurité

`npm audit --omit=dev` ne trouve rien : ce qui est livré est sain. `npm audit` complet signale 4 avis modérés sur
la chaîne de compilation (`vite-plugin-pwa` → `workbox-build` → `glob`/`minimatch`), qui ne traite que nos propres
motifs de fichiers. Le correctif proposé par npm rétrograde `vite-plugin-pwa` en 1.1 (changement cassant, dans le
mauvais sens) : non appliqué. À revoir quand `workbox-build` aura une version corrigée.

## Vérifications

- `npm test` : tests unitaires, dont une construction de production réelle dans un dossier temporaire (page,
  manifeste, service worker, pré-cache) et l'analyse du workflow (ordre lint, tests, build, puis déploiement).
- `npm run verify:offline` : dans Chrome, application installable selon Chrome, service worker actif, et page
  rechargée **serveur arrêté**, servie par le service worker.

## Limites

- Le workflow n'a pas encore tourné : GitHub Actions n'est pas disponible localement, seule sa structure est testée.
- L'ouverture hors ligne est vérifiée sur Chrome. Safari et iOS (installation par « Ajouter à l'écran d'accueil »)
  restent à essayer sur un appareil.
- `verify:offline` n'est pas dans le workflow : il dépend de Chrome et ajouterait une cause d'échec du déploiement.
