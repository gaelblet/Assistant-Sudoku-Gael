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
poser. Elle est remplacée.

## Naked Single et Hidden Single (REQ-WEB-009)
`src/engine/singles.ts` : `findNakedSingle` (première case vide à un seul candidat, dans l'ordre des cases) et
`findHiddenSingle` (chiffres de 1 à 9, et pour chacun les maisons dans l'ordre de Python), plus les boucles
`applyNakedSinglesUntilExhausted` et `applyHiddenSinglesUntilExhausted`, qui posent un chiffre à la fois (la pose retire le
chiffre des voisines) jusqu'à ce qu'il n'y en ait plus. Les premières détections sont identiques à celles de Python sur les
157 positions de `positions.json`, et la boucle des Naked Singles après la Touche magique est identique sur les 8 grilles de
`engine-runs.json` (poses, ordre, nombre, grille).
- La boucle des Naked Singles garde le libellé de Python, « Boucle Naked Singles ». « Boucle Hidden Singles » est propre au web.
- La boucle des Hidden Singles se fonde sur les candidats présents et n'en ajoute aucun : elle respecte ce que le joueur a
  annoté. La Touche magique, elle, remplit les candidats.
- Chaque boucle est un seul coup annulable ; une boucle sans effet n'empile rien.
- Contrairement à Python, les boutons ne sont pas verrouillés derrière la Touche magique. Sans aucun candidat dans la grille,
  le message invite à lancer la Touche magique ou à annoter.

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

## Barre d'outils et menu (REQ-WEB-010)
L'écran de jeu était chargé : Annuler, Rétablir, deux boutons de mode, trois aides, trois actions de fichier et un compteur
de coups. Ce qui reste visible en permanence :
- **Annuler** et **Rétablir** en deux boutons fléchés (↶ ↷) de 2,75 rem, avec le nombre de coups en pastille. Les noms
  accessibles restent « Annuler » et « Rétablir » (le texte visible est caché aux lecteurs d'écran), un `title` donne le
  raccourci.
- **Mode : Chiffre / Annotation** : un seul bouton à bascule, comme dans la version Python, qui affiche le mode courant. Le
  mode annotation passe en jaune. Espace bascule aussi.
- Un bouton **☰** ouvre un menu (Enregistrer, Ouvrir, Nouvelle grille). Fermé au départ, il se ferme après un choix, avec
  Échap ou par un appui ailleurs. Le sélecteur de fichier caché reste dans le DOM, hors du menu, pour que « Ouvrir »
  fonctionne même après la fermeture du menu.
La barre est sous la grille (près du pouce) et non au-dessus comme en Python.
**Réinitialiser** (REQ-WEB-012) est dans le menu : `ResetToGivensCommand`, déjà en parité avec Python (fixtures `history-ops`),
jusqu'à la v1.3 un seul coup annulable. Depuis la v1.4 (voir `techniques.md`) il efface aussi l'historique, avec confirmation.

## Validation par l'oracle (REQ-WEB-011)
`src/session/validation.ts` porte le contrôle des erreurs de Python :
- `wrongCells` : les chiffres posés par le joueur (jamais les énoncés ni les candidats) qui diffèrent de la solution.
- `findFirstError` : l'historique, dans l'ordre des coups, est relu avec le même `diffEntry` que l'annotation `error` des
  fichiers (exporté de `storage.ts`). Un chiffre faux encore en place est sélectionné ; un candidat solution retiré donne un
  message sans sélection ; à défaut, la première case fausse par ordre de grille ; sinon « Aucune erreur détectée ».
  Les messages sont ceux de Python.
- L'oracle vient de `Game.oracle`, calculé sur l'énoncé seul. Inactif (grille sans solution unique), les deux boutons sont
  grisés et le mode vaut « OFF ».
Le mode (DIFFÉRÉ au départ, ou IMMÉDIAT) est un état de l'écran de jeu, comme en Python : il n'est pas enregistré dans la
partie. En IMMÉDIAT, la grille reçoit l'ensemble des cases fausses (`data-wrong`, classe `wrong`, « , erreur » dans le nom
accessible). Les conflits (deux mêmes chiffres dans une maison) gardent leur teinte rouge clair, indépendante du mode.
La recherche n'écrit ni dans la grille ni dans l'historique.

## Réduction ligne → bloc (REQ-WEB-014)
Python ne fait que le pointage bloc → ligne ou colonne (`PointingEliminationStrategy`). Le cas inverse, une ligne ou une colonne
qui enferme un chiffre dans un bloc, restait à la main : sur Maestro102-82, après la Touche magique, le 2 de la ligne 6 n'a que
L6C4 et L6C6 (bloc central) et le 2 aurait dû être retiré de L5C4 et L5C6. `findBoxLineReduction` (`evaluation.ts`) l'ajoute à la
boucle de pointage, après le pointage bloc → ligne, pour la Touche magique et le cycle d'un chiffre.
- **Écart avec Python, assumé** : la Touche magique web retire plus de candidats que celle de Python. L'option
  `{ boxLineReduction: false }` redonne exactement le comportement de v2.3 : les tests de parité (Touche magique, cycle d'un
  chiffre, Naked Singles après la Touche magique) l'utilisent et restent identiques aux fixtures exportées.
- Justesse : sur les 9 grilles de `data/` et sur Maestro102-82, après l'évaluation complète, chaque valeur posée est celle de la
  solution et chaque case vide garde son chiffre solution.
- Un cycle isolé ne peut pas toujours déduire le cas : pour Maestro102-82, il faut que les autres chiffres aient déjà réduit la ligne.
- À reporter dans la version Python (une exigence REQ-SOL-003 étendue) si on veut garder les deux versions alignées.

## Mode Candidat (REQ-WEB-013)
Troisième valeur du bouton de mode (Chiffre → Annotation → Candidat). Il reprend le clic sur un chiffre du tableau de suivi de la
version Python, `run_digit_cycle` : `runDigitCycle` (déjà utilisé par la Touche magique) remplit les candidats du chiffre,
applique ses pointages et pose ses hidden singles. `DigitCycleCommand` en fait un coup annulable, au libellé de Python
(« Cycle candidats & singles (d) »). Les rapports chiffre par chiffre de la première passe sont identiques à ceux des fixtures
`engine-runs.json` pour les 8 grilles. Le rapport liste aussi les cases où un single est posé, pour sélectionner la dernière et
annoncer les cases comme en Python.
Pas de tableau de suivi (compte et état par chiffre) : le pavé met en évidence le dernier chiffre évalué, et ses candidats
sont en violet dans la grille. Aucune case n'est requise dans ce mode : le chiffre agit sur toute la grille.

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

## Touche magique compacte et modifications mises en valeur (REQ-WEB-032, v1.11)

- Le bouton n'affiche plus que 🪄✨ (nom accessible et infobulle : « Touche magique ») et ne prend que sa largeur ; la liste des techniques occupe le reste de la ligne.
- « Pas la première utilisation » se lit dans l'historique : `Game.hasUsedMagic()` cherche le libellé `MAGIC_LABEL` parmi les entrées Annuler. Cela tient
  après une reprise automatique ou l'ouverture d'un fichier (l'historique est enregistré), et redevient faux après Réinitialiser.
- Ce que la Touche magique a changé se déduit de l'entrée d'historique qu'elle vient d'écrire (`Game.lastChange()`, `diffSnapshots` dans `src/session/changes.ts`) :
  chiffres posés, candidats ajoutés, candidats retirés des cases restées vides (y compris ceux qu'un chiffre posé retire chez ses voisines).
  Pas de nouvel état à enregistrer : c'est un état d'écran de `GameScreen`, effacé par `changed()`, `quiet()` et la recherche d'une technique.
- Quand la Touche magique ne change rien, elle n'écrit pas d'entrée : l'écran ne relit alors pas le dernier coup (sinon il montrerait l'ancien).
- `Grid` : case posée (`magic-placed`), candidat ajouté (`magic-added`), candidat retiré gardé à l'écran en « fantôme » barré rouge (`magic-removed`).

## Bouton « Indice ? » (REQ-WEB-033, v1.12 et v1.13)

Remplace « Où est mon erreur ? » et reprend son contrôle d'erreurs (`findFirstError`, désormais avec un champ `found`), puis conseille la suite avec
`advise` (`src/session/advice.ts`), sans rien écrire dans la grille ni dans l'historique. Une copie de la grille est évaluée avec
`runFullEvaluation(copie, { hiddenSingles: false })` (candidats et pointages, sans poser de chiffre) et comparée à l'original (`diffSnapshots`) : des candidats **ajoutés**
signifient des annotations incomplètes ; des candidats **retirés** signifient un pointage en attente. Ordre du conseil (celui des techniques de Python) :

1. une erreur du joueur est signalée et sélectionnée comme avant ;
2. grille complète : « La grille est complète. » ;
3. candidats manquants (`kind: 'fill'`) : compléter les annotations d'abord, car une technique cherchée sur des annotations incomplètes pourrait se
   tromper (des candidats **en trop**, eux, ne rendent pas un single faux : ils le rendraient seulement plus rare) ;
4. sinon `findNextStep` ; si c'est un **single**, il est conseillé même avec un pointage en attente (v1.13 : en v1.12, tout écart de candidats renvoyait à la
   Touche magique, ce qui ressemblait à un message d'erreur alors qu'un Hidden Single était à portée) ;
5. un pointage en attente (`kind: 'pointing'`) passe avant les techniques plus complexes qu'un single, comme dans Python (Hidden Single, Naked Single,
   pointage, puis les paires) ; il est aussi le conseil quand aucune technique n'avance ;
6. sinon la technique la plus simple, sélectionnée dans la liste (comme la suggestion de la Touche magique) ; si rien n'avance, le message le dit.

Sans solution unique (validation OFF), le contrôle d'erreurs est ignoré (`found` faux) et le conseil est donné quand même ; le bouton n'est donc plus jamais
désactivé. `advise` accepte un troisième paramètre (la recherche de technique) pour tester le cas « pointage et aucune technique ».

## Liens d'explication des techniques (REQ-WEB-034, v1.14)

`src/ui/technique-links.ts` associe chaque `TechniqueId` à une page (`TECHNIQUE_LINKS`) et le pointage à sa page (`POINTING_LINK`). Les adresses viennent du plan du
site de Sudoku Megastar (`sitemap.xml`) et ont été vérifiées une à une (réponse 200, titre de la page). Choix :

- Sudoku Megastar d'abord. Ses pages « naked-single », « hidden-single », « xy-wing », « x-chain » et « unique » sont des pages **Tectonic** (autre jeu) : on prend les
  pages Sudoku (`candidat-isole-hidden-single`, `laigle-et-sa-proie-xy-wing`, `empreinte-du-tigre-x-chain`, `le-rectangle-unique-unique-rectangle`…).
- Sans page Sudoku propre : le **XYZ-Wing** pointe vers la page du XY-Wing, qui le présente (l'« aigle » à trois valeurs) ; l'**AIC groupée** vers la page de l'AIC ;
  le **Naked Single** vers une page française de Sudoku Online Puzzles.
- Les types 4 et « étendu » du Unique Rectangle (propres au web) partagent la page du Unique Rectangle ; la page « Unité à six espions » de Megastar traite d'un motif voisin du
  rectangle étendu mais l'indice ne porte que l'identifiant de technique, pas son variant.
- Dans `GameScreen`, `say(texte, lien)` remplace `setSummary` : le message garde sa forme de texte, et `Message` en fait un lien (`target="_blank"`, `rel="noopener noreferrer"`,
  infobulle « Explication sur <site> ») sur la première occurrence du libellé (nom de la technique, ou « pointage »). Tout nouveau message efface le lien précédent.
- Les adresses ne sont pas testées en ligne (les tests tournent hors réseau) : si Megastar réorganise son site, la liste des tests `pointe vers les pages…` devra suivre la nouvelle adresse.
