# Conception : moteur, sauvegarde et interface de jeu
> Exigences : REQ-WEB-004 à REQ-WEB-007 dans `doc/SPEC.md`.

## Ce qui est porté de Python v2.3
Seulement ce dont une partie jouée a besoin : la grille (`SudokuBoard`), les commandes et la pile Undo/Redo,
le solveur à retour arrière avec l'oracle, et le format de sauvegarde schéma 3. Les 17 techniques de résolution
ne sont pas encore portées ; les fixtures de parité des indices (`positions.json`, `engine-runs.json`) restent
inutilisées.

| Python | TypeScript |
|---|---|
| `domain.py` (topologie, `SudokuBoard`, instantanés) | `src/engine/topology.ts`, `board.ts` |
| `solver.py` (`BacktrackingSolver`), `oracle.py` | `src/engine/backtracking.ts`, `oracle.ts` |
| `commands.py` | `src/session/commands.ts` |
| `storage.py` | `src/session/storage.ts` |

Les cases sont des entiers de 0 à 80 (pas d'objet `Coord`). Candidats et exclusions sont des masques de bits
(bit `d-1`), le même encodage que les fixtures. Un instantané est un tableau de 81 objets gelés.

## Parité vérifiée
Les tests rejouent les fixtures exportées de Python : 6 séquences d'opérations de grille, 4 séquences avec
Undo/Redo, 14 grilles pour le solveur et l'oracle, 9 fichiers de `data/` pour le chargement, 15 fichiers
invalides et 4 tolérés, 3 parties enregistrées avec annotation d'erreurs. Neuf fichiers Python rechargés puis
réécrits redonnent le même texte, octet pour octet, à un détail près : les fichiers de schéma 2 ressortent en
schéma 3.

Détail piégeux : l'annotation `error` d'une exclusion choisit `next(iter(new_excl))`, dont le résultat dépend de
l'ordre d'itération d'un `set` Python de petits entiers. `firstPythonOrder` (`storage.ts`) reproduit cet ordre
pour les cas courants (table de 8 cases jusqu'à 4 éléments, ordre croissant au-delà). Les fixtures passent. Seul
le cas, jamais rencontré, d'un 1 et d'un 9 ensemble dans une table de 8 cases est une approximation.

## Messages d'erreur
Le chargement reprend les messages de Python (`Version de schéma non prise en charge : 4 (attendu : [2, 3]).`).
`pyRepr` imite `repr` pour `None`, `True`, les chaînes et les listes. Un JSON mal formé lève `SyntaxError`,
que l'interface traduit en « le JSON est mal formé ».

## Touche magique (REQ-WEB-008)
`src/engine/evaluation.ts` porte `run_full_evaluation` de Python : pour chaque chiffre de 1 à 9, remplissage des
candidats permis et non exclus, pointages (bloc sur ligne ou colonne), pose des hidden singles et nouveau remplissage,
jusqu'à ce qu'une passe entière ne change plus rien. `FullEvaluationCommand` en fait un seul coup annulable, au même
libellé que Python (« Évaluation complète (Touche magique) »), donc compatible avec les fichiers de partie. Les rapports
de passes, de candidats, de pointages et de hidden singles, cycle par cycle, et la grille obtenue sont identiques à ceux
des fixtures `engine-runs.json` pour les 8 grilles.
Une première version du bouton, « Tous les candidats », ne faisait que remplir les candidats : il restait des singles à
poser. Elle est remplacée. Comme en Python, les Naked Singles ne sont pas posés par la Touche magique (la boucle
`apply_naked_singles_until_exhausted` est un bouton à part, non porté) ; sur Maestro-80, aucun ne reste après la
Touche magique.

## Interface
Trois écrans (`App.tsx`) : accueil, saisie d'une grille, partie.
- La partie enregistrée dans le navigateur reprend d'elle-même à l'ouverture ; « Nouvelle grille » ramène à
  l'accueil, qui propose de la reprendre.
- `Game` (`session/game.ts`) regroupe grille, historique et oracle. Tous les coups passent par l'historique ;
  l'interface ne modifie jamais la grille directement pendant la partie.
- `SetupScreen` sert à la saisie à la main, et servira d'écran de vérification après une photo (propriétés
  `initial`, `uncertain`, `header`). Les chiffres saisis n'y ont pas d'historique ; ils deviennent des énoncés au
  départ de la partie. Un conflit direct bloque le départ ; l'absence de solution ou plusieurs solutions sont
  signalées sans bloquer.
- Écrans tactiles : cases carrées de `min(10,4 vw, 4,2 rem)`, boutons d'au moins 2,75 rem, pavé de saisie sous la
  grille. À partir de 820 px de large, grille et commandes se placent côte à côte.

## Reprise automatique
Texte compact (sans indentation ni annotation d'erreurs) sous la clé `assistant-sudoku:partie` du stockage local.
Chaque entrée d'historique porte deux instantanés de 81 cases, soit une dizaine de Ko : une partie de plusieurs
centaines de coups approche le plafond de 5 Mo de `localStorage`. L'échec d'écriture ne bloque jamais le jeu : un
avertissement invite à enregistrer un fichier. **À revoir** : IndexedDB, ou un historique stocké en différences,
si le plafond est atteint en pratique.

## Export
`Enregistrer` télécharge `sudoku-AAAA-MM-JJ-HHMM.json`, avec annotation des erreurs quand l'oracle est actif,
comme la version Python. Le texte s'ouvre dans la version Python.

## Limites
- Pas de techniques ni d'indices : l'oracle ne sert qu'à annoter les fichiers exportés.
- Les conflits sont surlignés, mais ne bloquent pas la saisie en cours de partie.
- La capture par photo (REQ-CAM-001 à 004) n'est pas implémentée.
