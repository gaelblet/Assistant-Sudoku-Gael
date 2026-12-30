# Contexte du projet — Assistant Sudoku (version web)

## Ce qu'est ce projet

Version web de l'Assistant Sudoku de Gaël : moteur porté en TypeScript, interface React, PWA publiée sur
GitHub Pages (dépôt `Assistant-Sudoku-Gael`, donc `base: '/Assistant-Sudoku-Gael/'` pour Vite), avec capture
d'une grille par l'appareil photo sur mobile. Cibles : Android, iOS (installation depuis le navigateur, sans store),
web et bureau.

## Référence : la version Python

- Dépôt local `/home/gael/Bureau/Sudoku`, **figé au tag v2.3** pour le jeu de base (198 tests, sauvegarde schéma 3) ; les fixtures de parité viennent du tag **v2.5** depuis la v1.7 web (19 techniques, ALS-XZ, AIC groupée), exportées depuis un clone du tag.
  Ne pas le modifier : il sert de référence pour le portage.
- `doc/SPEC.md` ici est la copie de `doc/SPEC.md` au tag v2.3. Les exigences REQ-DOM/SOL/UI/STO/TRV restent la
  référence du comportement ; les exigences propres au web (REQ-WEB) et à la caméra (REQ-CAM) seront ajoutées.
- Les notes de conception de la version Python sont dans `doc/conception/` de ce dépôt-là (fish, wings, bug-plus-un,
  oracle, AIC, installation).

## Décisions prises

- Portage complet du moteur en TypeScript, sans dépendance à React : `src/engine/`. La logique de jeu extraite de
  `ui.py` va dans `src/session/`, l'interface dans `src/ui/`, la reconnaissance de grille dans `src/vision/`.
- Sûreté du portage : un script Python (dans ce dépôt, `tools/`) exporte des **fixtures de parité** depuis le dépôt
  Python au tag v2.3 : positions réelles des grilles de `data/` et, pour chaque technique, l'indice exact attendu
  (titre, texte, cases, éliminations, liens). Les tests TypeScript doivent retrouver exactement les mêmes.
- Format de sauvegarde : schéma 3 de la version Python, pour que les parties s'échangent entre les deux versions.
- Hors ligne : service worker (vite-plugin-pwa). Stockage : sauvegarde automatique locale et export/import JSON,
  parce que le stockage d'un site peut être effacé sur iOS (Safari, après 7 jours sans interaction).
- Capture par photo : traitement entièrement dans le navigateur, sans envoi d'image. Pipeline : redressement de la
  grille, découpe en 81 cases, reconnaissance des chiffres, **écran de vérification éditable**, contrôle par le
  solveur (solution unique). Reconnaissance : petit classifieur entraîné sur des chiffres imprimés, Tesseract.js en repli.
  Les fonctions de vision travaillent sur des tableaux d'octets, donc testables sans navigateur.

## Conventions de développement

- Spécification d'abord : exigences en Gherkin dans `doc/SPEC.md` (skill `specification`, disponible globalement dans
  `~/.kiro/skills/specification/`), puis tests, puis code, puis documentation.
- Tests : Vitest, scénarios BDD commentés en Gherkin, un fichier par couche.
- Git : commits atomiques en français, tag annoté sur chaque version stable, branche `main`.
- Choix d'architecture notables : une note dans `doc/conception/<sujet>.md`.

## Outillage

- Node 24.24.0 installé dans `~/.local/opt/node` (lien vers `node-v24.24.0-linux-x64`). Le Node d'Ubuntu (18.19.1) reste dans
  `/usr/bin` et est trop ancien. Si `node --version` n'affiche pas v24, il manque dans `~/.bashrc` la ligne
  `export PATH="$HOME/.local/opt/node/bin:$PATH"` ; dans les commandes de l'agent, préfixer le PATH de la même façon.
- Pile (décembre 2026) : Vite 8, React 19, TypeScript 7, Vitest 5, oxlint, vite-plugin-pwa 2. Détail et raisons dans
  `doc/conception/squelette-web.md`.
- Commandes : `npm test`, `npm run lint`, `npm run build`, `npm run preview`, `npm run verify:offline` (Chrome réel).
- Chrome est installé : captures d'écran en mode mobile pour vérifier l'interface.
- La machine a 3,7 Go de RAM : éviter les outils lourds (émulateurs, navigateurs téléchargés par Playwright).

## État

Squelette terminé (REQ-WEB-001 et REQ-WEB-002, statut Testé) : page, manifeste, icônes, service worker, workflow
GitHub Pages. Le workflow n'a pas encore tourné (aucun dépôt distant configuré). Prochaine étape : fixtures de parité
exportées depuis la version Python v2.3 (fait, voir ci-dessous), puis portage du moteur.

Exporteur de fixtures terminé (REQ-WEB-003, Testé) : `tools/export_fixtures.py` + `tools/parity/`, sortie dans
`tests/fixtures/parity/` (157 positions, 32 résolutions, opérations, stockage), tests Python via `tools/run_tests.sh`,
tests d'intégrité TypeScript dans `tests/parity/`. Description : `doc/conception/fixtures-parite.md`.
Moteur de jeu et interface (REQ-WEB-004 à 014, Testé) : `src/engine/` (grille, topologie, solveur à retour arrière, oracle),
`src/session/validation.ts` (oracle : cases fausses, « Indice ? » (ex-« Où est mon erreur ? », REQ-WEB-033 : `Game.advise`, `src/session/advice.ts`), modes DIFFÉRÉ/IMMÉDIAT), `src/engine/singles.ts` (Naked Single et Hidden Single en boucle, en parité avec Python), `src/engine/evaluation.ts` (Touche magique, en parité avec `run_full_evaluation` de Python : candidats, pointages, hidden singles),
`src/session/` (commandes, historique Undo/Redo, sauvegarde schéma 3 identique à Python, `Game`, reprise automatique),
`src/ui/` (accueil, saisie d'une grille, partie, annotations, Annuler/Rétablir, export et import JSON). Les parties
Python se rouvrent et se réécrivent à l'identique. Description : `doc/conception/moteur-et-interface.md`. Guide utilisateur : `doc/USER_GUIDE.md` (à tenir à jour à chaque évolution visible).
Capture par photo (REQ-CAM-001 à 005, Testé) : `src/vision/` (localisation par composante sombre, courbure des bords,
redressement fin par les traits, découpe en cases, reconnaissance Tesseract.js), `config/ocr-assets.ts` (fichiers de
reconnaissance servis sous `ocr/`, 7 Mo de cache hors ligne), écran de vérification = `SetupScreen`. Les 5 fixtures de
vision (3 photos, 2 captures) sont lues sans erreur en 2 à 5 s dans Chrome. L'orientation (à l'envers, de côté) est détectée
par la confiance de lecture (REQ-CAM-005). Sur 29 photos prises à plat au-dessus d'un livre ouvert : 10 lues avec solution unique,
10 presque complètes, 9 mal localisées (voir `doc/conception/photo.md`). `npm run verify:photo` le vérifie en vrai navigateur.
Description, mesures et limites : `doc/conception/photo.md`.
Indices de techniques (v1.0.0 à v1.14.0, REQ-WEB-015 à 034, Testé) : `src/engine/techniques.ts` (Hidden Single et Naked Single, illustrés puis posés par « Valider le coup » comme Python ; Naked Pair, Hidden Pair, Naked Triple,
Hidden Triple, X-Wing, XY-Wing, XYZ-Wing, X-Chain, Swordfish, Sashimi X-Wing, ALS-XZ (`src/engine/als.ts`), AIC et AIC groupée (`src/engine/aic.ts`), ALS-XY-Wing (`als.ts`) et Sue de Coq (`sue-de-coq.ts`, propres au web, sans fixture : vérifiés par construction et par des tests de justesse), Unique Rectangle types 1 et 2 (Python) puis types 4 et « étendu à six cases » (web : `findUniqueRectangleType4`, `findUniqueRectangleExtended`, essayés si Python ne trouve rien), Hidden Rectangle, BUG+1 ; un indice peut poser un chiffre, en parité exacte avec Python sur les 157 positions et les variantes à chiffre imposé), `ApplyHintCommand` /
`Game.findHint` / `Game.applyHint`, liste + « Chercher » + « Valider le coup » dans `GameScreen`, surlignage dans `Grid`
(jaune, vert, candidats cerclés). Description : `doc/conception/techniques.md`.
Les indices de poissons et de chaînes portent `digit` et `visualLinks` : `Grid` trace les liens (SVG, rouge plein fort, bleu pointillé
faible) et met le chiffre en évidence (REQ-WEB-024).
Touche magique : bouton compact 🪄✨ (nom accessible « Touche magique »). Dès la 2e utilisation (`Game.hasUsedMagic`, lu dans l'historique), `Game.lastChange` + `diffSnapshots` (`src/session/changes.ts`) donnent chiffres posés, candidats ajoutés et retirés, que `Grid` met en valeur jusqu'au geste suivant (REQ-WEB-032).
Le nom d'une technique proposée (Touche magique, « Indice ? ») est un lien vers une page d'explication, nouvel onglet : `src/ui/technique-links.ts` (Sudoku Megastar ; exceptions : Naked Single, XYZ-Wing, AIC groupée), REQ-WEB-034.
Quand la Touche magique n'a plus rien à ajouter, `findNextStep` choisit dans la liste des techniques la plus simple qui avance (REQ-WEB-025) ; il n'y a plus de boutons Naked/Hidden Single ni de bouton de suggestion.
Pas encore portés : le pointage comme indice. ALS-XY-Wing, Sue de Coq et les types 4 et étendu du Unique Rectangle n'existent pas dans Python : les porter dans Python (v2.6) si on veut garder les deux versions alignées.
## Points ouverts

- Type de grille à photographier : imprimée (livre, magazine) ou capture d'écran, seulement. Le manuscrit n'est pas pris en
  charge. Essai sur téléphone réel (surtout iOS) et sur d'autres mises en page : à la charge de Gaël. Le cœur Tesseract est SIMD
  seul (Safari 16.4 et plus).
- Dépôt distant GitHub : `origin` configuré (`gaelblet`). Le distant est en SHA-256 : le dépôt local a été converti
  (sauvegardes hors dépôt : `../Assistant-Sudoku-Gael-sha1.bundle` et `../Assistant-Sudoku-Gael.git-sha1-sauvegarde`) puis fusionné
  avec le `main` distant (LICENSE MIT). Premier envoi à faire par Gaël : `git push -u origin main`.

## Interface v2.0 (REQ-WEB-035 à 037)

Charte dans `src/App.css` (jetons `:root` : couleurs de marque, surfaces, états, rayons, ombres, `--tap: 2.75rem`), base dans `src/index.css`. Écran de jeu : `GameScreen` = barre
d'application (`Brand`, validation, menu avec « Guide d'utilisation »), `board-column` (grille + carte de message `message-card`), `controls` (historique, mode, Indice ?, pavé, aides,
Chercher/Valider). Une colonne sur téléphone, deux colonnes à partir de 900 × 560 px. Accueil : `hero`, action principale en bleu, lien du guide (`src/ui/links.ts`, `GUIDE_URL`).
Les noms accessibles de tous les boutons sont inchangés ; l'icône et les émojis sont `aria-hidden`. Contrastes vérifiés par un test (`tests/ui/redesign.test.tsx`). Captures mobile / tablette / ordinateur avec Chrome pour juger.
