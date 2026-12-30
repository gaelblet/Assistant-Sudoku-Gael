# Assistant Sudoku (version web)

Assistant de résolution de Sudoku qui propose des indices pas à pas selon des techniques classiques
(du Naked Single à l'AIC) et signale les erreurs du joueur. Application web installable (PWA), qui
fonctionne hors ligne sur ordinateur, Android et iOS, et que l'on peut alimenter en photographiant une grille.

Ce projet est le successeur de l'application Python/Tkinter, figée à un tag de son dépôt (**v2.5** pour les fixtures de parité depuis la v1.7 web ; v2.3 auparavant).
Le moteur y est porté en TypeScript par étapes, l'interface est écrite en React.

## État

Version 2.0 : interface repensée (écran de jeu en une colonne sur téléphone et deux colonnes sur grand écran, accueil renouvelé, charte visuelle et accessibilité) et lien vers le guide d'utilisation.


Application installable et publiable sur GitHub Pages. On peut photographier une grille imprimée, même à l'envers (ou choisir une capture
d'écran), vérifier ce qui a été lu, puis jouer avec chiffres et annotations, annuler et rétablir tous ses coups,
enregistrer la partie dans un fichier JSON identique à celui de la version Python (historique compris), l'ouvrir, et
reprendre la partie en cours à la réouverture. La photo est lue dans le navigateur, sans envoi d'image. Indices de
résolution : paires et triplets, X-Wing, XY-Wing, XYZ-Wing, X-Chain, Swordfish, Sashimi X-Wing, ALS-XZ, ALS-XY-Wing, Sue de Coq, AIC, AIC groupée, Unique Rectangle, Hidden Rectangle et BUG+1 (les autres techniques sont à venir).

## Prérequis

Node 24 ou plus récent (voir `.nvmrc`). Vite 8 exige Node 20.19+ ou 22.12+, Vitest 5 exige Node 22.12+.

## Commandes

```bash
npm install            # dépendances
npm run dev            # serveur de développement (http://localhost:5173/)
npm test               # 524 tests (Vitest)
npm run lint           # oxlint
npm run build          # vérification des types puis construction dans dist/
npm run preview        # sert dist/ sous /Assistant-Sudoku-Gael/, comme GitHub Pages
npm run verify:offline # dans un vrai Chrome : installable, service worker actif, ouverture hors ligne
npm run verify:photo   # dans un vrai Chrome : lecture des 4 photos de test, hors ligne avec -- --offline
```

`verify:offline` et `verify:photo` supposent `npm run build` fait avant et un Chrome ou Chromium (variable `CHROME_PATH` sinon).
Option `-- --screenshot=fichier.png` pour une capture au format d'un téléphone.

## Fixtures de parité
```bash
python3 tools/export_fixtures.py          # régénère tests/fixtures/parity/ depuis le dépôt Python au tag v2.5
python3 tools/export_fixtures.py --check  # signale toute dérive
tools/run_tests.sh                        # tests de l'exporteur (environ 2 minutes)
```
Le dépôt Python est cherché dans `../Sudoku` (ou `--python-repo`, ou `$SUDOKU_PYTHON_REPO`).

## Publication sur GitHub Pages

1. Relier le dépôt : `git remote add origin git@github.com:<compte>/Assistant-Sudoku-Gael.git`.
   Un dépôt GitHub créé avec un README ou une licence utilise SHA-256 : créer le dépôt local avec
   `git init --object-format=sha256`, puis fusionner le `main` distant (`git merge origin/main --allow-unrelated-histories`).
2. Dans GitHub : **Settings → Pages → Build and deployment → Source : GitHub Actions**.
3. `git push -u origin main` : le workflow `.github/workflows/pages.yml` lance le lint, les tests et la
   construction, puis déploie. Le site est publié à `https://<compte>.github.io/Assistant-Sudoku-Gael/`.

GitHub Pages est gratuit pour un dépôt public ; un dépôt privé demande un plan payant.
Le workflow passe le nom réel du dépôt à la construction (`BASE_PATH`) : renommer le dépôt suffit.

## Documentation

- [Guide utilisateur](doc/USER_GUIDE.md) : ouvrir, charger une grille, jouer, aides, validation, sauvegarde, dépannage.
- [Spécification](doc/SPEC.md) : exigences en Gherkin, héritées de la version Python v2.3 (sections 1 à 5)
  et propres au web (section 6).
- [Fixtures de parité](doc/conception/fixtures-parite.md) : export du comportement de Python v2.3 pour tester le portage.
- [Conception du squelette](doc/conception/squelette-web.md) : choix d'outils, versions, vérifications.
- [Moteur, sauvegarde et interface](doc/conception/moteur-et-interface.md) : ce qui est porté de Python, parité, écrans.
- [Lecture d'une grille par photo](doc/conception/photo.md) : chaîne de traitement, mesures, limites.
