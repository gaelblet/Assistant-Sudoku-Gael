# Indices des techniques (REQ-WEB-015, REQ-WEB-016)

Techniques portées depuis Python v2.3 : Naked Pair, Hidden Pair, Naked Triple, Hidden Triple (v1.0), puis Unique Rectangle, Hidden Rectangle et BUG+1 (v1.1), X-Wing, Swordfish et Sashimi X-Wing (v1.2), puis les deux singles comme indices (v1.3), XY-Wing, XYZ-Wing et X-Chain (v1.4), puis ALS-XZ, AIC et AIC groupée (v1.7), ALS-XY-Wing et Sue de Coq (v1.8), Unique Rectangle type 4 (v1.9), Unique Rectangle étendu (v1.10).

## Moteur : `src/engine/techniques.ts`

- Une fonction par technique, `findNakedPair(board, digit?)` etc., qui retourne un `Hint` ou `null`. Le `Hint` reprend la
  structure de Python : titre, explication, cases mises en avant (`focus`), éliminations, liens forts.
- Le parcours reproduit celui de Python pour que le premier indice trouvé soit le même : maisons dans l'ordre lignes, colonnes,
  blocs ; combinaisons dans l'ordre d'`itertools.combinations` ; éliminations dans l'ordre des cases de la maison (nus) ou par
  case puis par chiffre croissant (cachés). Les textes sont identiques, libellés `L1C1` et « ligne 1 », « colonne 5 », « bloc 2 ».
- Un groupe qui n'élimine rien n'est pas un indice : la recherche continue.
- `digit` ne retient que les groupes qui contiennent ce chiffre (variantes `filtered` des fixtures). L'interface ne s'en sert pas.
- Parité : les 157 positions de `positions.json` et leurs variantes à chiffre imposé sont retrouvées exactement
  (`tests/engine/techniques.test.ts`).

## Application d'un indice

`applyHint` retire chaque candidat avec mémorisation de l'exclusion, comme `apply_hint` de Python. `ApplyHintCommand` en fait un
coup annulable dont le libellé est le titre de l'indice. Un indice périmé (candidats déjà retirés) ne change rien et n'ajoute
rien à l'historique.

## Interface

La ligne « Techniques » de `GameScreen` : liste, **Chercher**, **Valider le coup**. L'indice est un état de l'écran, pas de la
partie : il disparaît au premier geste suivant (`changed()` et `quiet()`). `Grid` reçoit l'indice et marque les cases de l'indice
(jaune), les cases touchées (vert) et les candidats éliminés (cerclés de rouge), avec `data-hint` pour les tests.

Écarts avec Python : les techniques ne sont pas verrouillées derrière la Touche magique ; sans indice et sans candidats, le message
invite à lancer la Touche magique ou à annoter.

## Rectangles et BUG+1 (REQ-WEB-017, REQ-WEB-018)

- **Unique Rectangle** : les rectangles sont parcourus comme en Python (paires de lignes puis paires de colonnes, croissantes) ; seuls
  ceux qui occupent exactement deux blocs et dont les quatre cases vides ont au moins deux candidats communs comptent. Type 1 : une
  seule case porte autre chose que la paire. Type 2 : deux cases portent le même chiffre en plus.
- **Hidden Rectangle** : quatre coins essayés comme « toit », avec les quatre liens forts de Python, dans le même ordre.
- **BUG+1** : seul indice qui pose un chiffre. `Hint` a donc un champ `placements` (vide pour les autres) ; `applyHint` pose avant de
  retirer, avec nettoyage des voisines comme `apply_hint` de Python, et l'écran sélectionne la case posée.
- Ces trois techniques supposent une solution unique, comme en Python ; ni l'une ni l'autre version ne le vérifie à la recherche.
- Parité : positions de la fixture (14, 8 et 4 indices) et variantes à chiffre imposé retrouvées exactement.

## Poissons (REQ-WEB-019)

`findFish` couvre X-Wing (taille 2) et Swordfish (taille 3) comme `_FishStrategy` de Python : pour chaque chiffre, d'abord les lignes de
base, puis les colonnes ; les lignes qui portent le chiffre en 2 à `size` places, combinées par `size` ; l'union des traverses doit valoir
`size`. `fishGeometry` donne `cell(ligne, traverse)` dans les deux orientations. Sashimi X-Wing garde sa propre recherche (ailerons dans
le bloc du coin manquant). Parité : positions de la fixture et variantes à chiffre imposé retrouvées exactement.

## Suggestion de la Touche magique (REQ-WEB-020)

Ajout propre à la version web. Quand la Touche magique ne change rien, `findNextStep` parcourt dans l'ordre du moteur Python (Hidden
Single, Naked Single, puis `TECHNIQUES` du plus simple au plus complexe) et retourne la première étape qui trouve un indice. L'écran
nomme l'étape et propose un bouton : « Chercher <technique> » (choisit la technique et affiche l'indice) ou « Lancer <single> » (pose
les singles en boucle). La grille n'est jamais modifiée par la recherche. La suggestion est un état d'écran, effacé au geste suivant.
Le pointage n'y figure pas : la Touche magique l'applique déjà. Les techniques pas encore portées (XY-Wing, X-Chain, AIC…) ne sont pas
suggérées ; quand elles le seront, elles s'insèrent dans `TECHNIQUES` à leur rang de complexité.

## Singles comme indices (REQ-WEB-021)

Depuis v1.3, les boutons Naked Single et Hidden Single ne posent plus en boucle : ils appellent la même recherche que les autres
techniques (`findHiddenSingleHint`, `findNakedSingleHint`, en parité avec Python) et attendent « Valider le coup », qui pose un seul
chiffre. Les deux singles sont les deux premières entrées de `TECHNIQUES` (ordre de Python), donc aussi les premières étapes
de `findNextStep`. Dans `Grid`, la case d'une pose est verte même si elle est dans la maison surlignée, et le chiffre à poser est
cerclé en vert plein (`hint-place`). Les boucles `applyNakedSinglesUntilExhausted` et `applyHiddenSinglesUntilExhausted` et leurs
commandes restent dans le moteur (parité avec Python, compatibilité des libellés d'historique) mais l'écran ne les appelle plus.

## Ailes et X-Chain (REQ-WEB-022)

- **XY-Wing et XYZ-Wing** : `findWing` suit `_WingStrategy` de Python. Pivots dans l'ordre des cases ; pour un XYZ-Wing, un chiffre Z
  est essayé à tour de rôle ; les pinces sont les voisines bivaluées du pivot, dans l'ordre des cases. Les cibles voient les deux
  pinces, et le pivot aussi pour un XYZ-Wing.
- **X-Chain** : `findXChain` reprend la recherche en largeur de Python, chiffre par chiffre. Les liens forts sont ceux des maisons où
  le chiffre n'a que deux places (une même paire peut donc compter deux fois, par la ligne et par le bloc, comme en Python). Une chaîne
  commence et finit par un lien fort (3 liens au moins, 9 au plus) ; la plus courte l'emporte, puis celle qui élimine le plus de
  candidats. Les liens forts et faibles sont renvoyés dans l'indice (`HintLink`, `house` nul pour un lien faible). L'écran ne dessine
  pas encore ces liens : il surligne les cases de la chaîne et écrit la chaîne dans l'explication.
- Parité : positions de la fixture (35, 33 et 96 indices) et variantes à chiffre imposé retrouvées exactement.

## Réinitialiser (REQ-WEB-012, v1.4)

Depuis la v1.4, **Réinitialiser** ne laisse plus d'entrée d'historique : `Game.reset()` efface l'état et vide les piles Annuler et
Rétablir. Comme cela ne se défait pas, l'écran demande confirmation (`window.confirm`) dès que la partie a quelque chose à perdre
(`Game.hasProgress()`), et se contente d'un message sinon.

## Chiffre et liens visibles (REQ-WEB-024, v1.5)

- `Hint` gagne deux champs optionnels propres à la version web : `digit` (le chiffre concerné) et `visualLinks` (liens à tracer en plus
  de `links`). `links` reste ce que Python exporte (aucun lien pour les poissons) : les tests de parité ne changent pas.
- `linkBetween` relie deux cases : lien fort si une de leurs maisons communes n'a que ces deux places du chiffre (la maison est alors
  nommée), faible sinon. Un côté de X-Wing peut donc être fort par le bloc alors que la ligne a plus de deux places : c'est exact.
- X-Wing et Swordfish : les cases de chaque ligne de base, puis de chaque colonne de couverture (ou l'inverse), sont reliées deux à
  deux. Sashimi X-Wing : les deux cases de la ligne pleine, le coin de la ligne pleine avec le coin de l'autre ligne, puis ce coin avec
  chaque aileron. X-Chain : `digit` seulement, ses liens viennent de Python.
- `Grid` superpose un SVG (`viewBox` 9 × 9, `pointer-events: none`) : chaque lien est une ligne entre les positions des deux candidats
  dans leur case (3 × 3), plus un anneau à chaque extrémité. Le chiffre est mis en évidence (`hint-digit`) dans les cases de l'indice.
  Couleurs de Python : `#DC2626` plein pour un lien fort, `#2563EB` pointillé pour un lien faible. `GameScreen` ajoute la légende.
- Vérifié sur des captures en mode mobile de Chrome avec trois positions de la fixture (X-Wing, Sashimi X-Wing, X-Chain).
- L'AIC pourra réutiliser ce tracé : il lui suffit de renvoyer ses liens dans `links`.

## Aides compactes et suggestion par présélection (REQ-WEB-025, v1.6)

- Les boutons Naked Single et Hidden Single sont supprimés : les deux singles sont déjà les deux premières entrées de la liste. La liste
  passe à côté de la Touche magique (groupe « Aides à la résolution »), et **Chercher** et **Valider le coup** forment la ligne
  suivante.
- Le bouton « Chercher <technique> » de la v1.2 à la v1.5 disparaît avec l'état `suggestion` de `GameScreen`. Quand la Touche
  magique ne change rien, `findNextStep` donne la technique la plus simple qui avance et l'écran la **sélectionne dans la liste**
  (`setTechnique`) ; le message dit « Technique suggérée : X (choisie dans la liste : touchez Chercher) ». La liste est un état d'écran
  qui survit aux gestes : la présélection reste jusqu'à ce que le joueur change de technique.
- Si rien n'avance, ou si la Touche magique a travaillé, la liste n'est pas modifiée.

## ALS-XZ, AIC et AIC groupée (REQ-WEB-026, v1.7)

- **ALS-XZ** (`als.ts`) : les ensembles presque verrouillés de 1 à 4 cases sont énumérés maison par maison et triés comme en Python. Les
  masques de visibilité (« cette case voit toutes les cases à X de l'ensemble ») sont des `BigInt` de 81 bits. La meilleure paire est
  celle qui compte le moins de cases, puis le plus d'éliminations ; le chiffre imposé est ignoré comme en Python.
- **AIC** (`aic.ts`) : recherche en largeur depuis chaque candidat, comme `AICStrategy` : liens forts de maison (deux places) ou de case
  (deux candidats), liens faibles entre voisines du même chiffre et entre chiffres d'une même case ; de 3 à 10 liens ; la plus courte
  chaîne gagne, puis celle qui élimine le plus. L'arrêt `break` dès qu'une chaîne plus courte existe garde le même résultat que Python.
- **AIC groupée** : `GroupGraph` reprend les nœuds de groupe de `graph.py` (cases seules, puis segments de bloc de 2 ou 3 cases), les
  liens forts entre groupes qui se partagent toutes les places d'une maison, et les liens faibles entre nœuds dont toutes les cases se
  voient. La chaîne doit contenir un groupe ; les nœuds ne se recouvrent pas. `HintLink` porte `sourceCells` / `targetCells` pour les groupes.
- Parité : 150, 153 et 150 indices des fixtures v2.5 retrouvés exactement. Temps : au plus 75 ms par recherche sur les positions de la
  fixture (poste de développement). Un test résout neuf grilles pas à pas avec toutes les techniques et vérifie qu'aucun chiffre de la
  solution n'est éliminé.
- `Grid` trace les liens entre chiffres d'une même case (à l'intérieur de la case) et les groupes (anneau par case, trait fin entre elles,
  lien depuis le milieu).

## ALS-XY-Wing et Sue de Coq (REQ-WEB-028, v1.8)

Deux techniques **sans équivalent Python** : pas de fixture, donc pas de parité. Leur justesse repose sur la démonstration ci-dessous, sur des
cas construits et sur des tests qui vérifient qu'aucun chiffre de la solution n'est jamais éliminé (positions cohérentes des fixtures et
chaque étape de la résolution de neuf grilles). Les positions « perturbées » des fixtures, où un candidat de la solution manque déjà, sont
exclues de ce contrôle : tout raisonnement est faux sur une grille déjà fausse.

- **ALS-XY-Wing** (`als.ts`, ensembles de 1 à 3 cases, pour garder le nombre de triplets raisonnable). Trois ensembles presque verrouillés
  disjoints A, B, C ; X restreint entre A et B ; Y restreint entre B et C ; Z commun à A et C ; X, Y, Z distincts. Si Z était faux dans A et
  dans C : A a X, donc B n'a pas X et a Y, donc C n'a pas Y ; il lui manque Y et Z, soit deux chiffres de ses N + 1 pour N cases : impossible.
  Z est dans A ou C : il sort des cases hors des trois ensembles qui voient tous les Z de A et de C. Meilleur indice : le moins de cases, puis
  le plus d'éliminations (mêmes règles que l'ALS-XZ).
- **Sue de Coq** (`sue-de-coq.ts`). Croisement I (2 ou 3 cases vides) d'un bloc et d'une ligne ; D l'ensemble de ses chiffres ; A (a cases du
  reste de la ligne) et B (b cases du reste du bloc) sont des ensembles presque verrouillés dont les candidats sont dans D, sans chiffre commun ;
  |D| = |I| + a + b. Les cases de I, A, B (A et B ne se voient pas) ont alors des chiffres tous différents (I et A dans la ligne, I et B dans le
  bloc, A et B sans chiffre commun) et ils couvrent D exactement. Un chiffre de A est donc dans A ou I, donc dans la ligne : il sort du reste de
  la ligne ; un chiffre de B sort du reste du bloc ; un chiffre de D hors de A et B est dans I et sort des deux. Meilleur indice : le moins de
  cases, puis le plus d'éliminations.
- Rang dans la liste : Sue de Coq juste avant ALS-XZ, ALS-XY-Wing juste après (`TECHNIQUES`), donc dans les suggestions de la Touche magique.
- Suite possible : porter ces deux techniques dans la version Python (v2.6) pour garder les deux versions alignées, avec des fixtures.

## Unique Rectangle type 4 (REQ-WEB-030, v1.9)

Cas rapporté sur `unique-rectangle-bug.json` : L2C4 et L2C6 {2,6} (le « sol »), L4C4 {1,2,5,6} et L4C6 {2,4,5,6} (le « toit »), le 6 n'ayant
plus que ces deux places dans la ligne 4. Python (types 1 et 2) ne voyait rien : il lui faut un seul coin « en trop » ou le même chiffre en
trop dans deux coins.

- `findUniqueRectangleType4` : même parcours des rectangles que Python (deux blocs, quatre cases vides). Exactement deux cases ont la paire
  {a, b} pour seuls candidats (le sol) ; les deux autres (le toit) doivent partager une maison. Si a n'a pas d'autre place que ces deux cases dans
  cette maison (lien fort), b est retiré des deux cases du toit ; le test est fait aussi avec b conjugué. Soit le toit pose a, soit il pose b et
  le rectangle est mortel (deux solutions), ce que l'unicité de la solution interdit. Les cases du toit en diagonale ne partagent aucune maison et
  sont ignorées.
- `findUniqueRectangle` (entrée « Unique Rectangle » de la liste) renvoie d'abord le résultat de Python (`findUniqueRectangleTypes12`), puis,
  s'il n'y en a pas, le type 4. La parité avec Python reste donc exacte quand Python trouve quelque chose, et le test de parité accepte un type 4
  seulement quand Python n'a rien.
- L'indice porte `digit` (le chiffre conjugué) et `visualLinks` (le lien fort du toit) : l'écran trace le lien en rouge et met le chiffre en évidence.
- Justesse : aucun chiffre de la solution n'est éliminé sur les positions cohérentes des fixtures ni à chaque étape de la résolution de neuf grilles.
- Suite possible : le type 3 (le toit forme avec d'autres cases un ensemble verrouillé), s'il se présente.

## Unique Rectangle étendu à six cases (REQ-WEB-031, v1.10)

Cas rapporté sur `unique-rectangle-bug-2.json` : L2C4 et L2C6 {2,6}, L4C4 et L4C6 {5,6}, L9C4 {2,5}, L9C6 {2,4,5}. Trois paires qui forment un
triangle de chiffres (2-6, 5-6, 2-5) sur trois lignes et deux colonnes d'une même pile de blocs : les six cases peuvent échanger leurs deux colonnes
sans toucher à aucune ligne, colonne ni bloc. Avec L9C6 = 2 ou 5, deux solutions : L9C6 = 4.

Plutôt qu'un motif codé en dur, `findUniqueRectangleExtended` applique le principe général du motif mortel à tout ensemble de six cases (trois
lignes × deux colonnes, ou deux lignes × trois colonnes) :

1. énumérer les remplissages des six cases avec leurs candidats, sans doublon dans une ligne, une colonne ou un bloc (parcours avec retour arrière) ;
2. regrouper ceux qui donnent exactement les mêmes chiffres dans chaque ligne, colonne et bloc touchés (la « signature ») ;
3. tout groupe d'au moins deux remplissages est mortel : l'un remplace l'autre sans changer le reste de la grille, donc une grille à solution unique
   n'en contient aucun ;
4. un candidat d'une case qui n'apparaît que dans des remplissages mortels est éliminé. Si une case perdait tous ses candidats (motif déjà
   contradictoire), on ignore l'ensemble.

Les cas où l'échange est impossible (colonnes dans deux piles de blocs, paires qui ne forment pas un triangle) donnent des signatures
différentes et aucune élimination, sans règle spéciale. Pour limiter le coût : cases vides de 2 à 4 candidats, au moins deux lignes dont les deux
cases partagent deux chiffres (un échange change au moins deux lignes). Environ 10 ms par recherche sur les positions de la fixture (105 ms au plus).

`findUniqueRectangle` essaie dans l'ordre : types 1 et 2 (Python), type 4, rectangle étendu. Sur la grille du rapport, les types 1 et 2 trouvent
d'abord un autre rectangle ({3,9}) ; une fois celui-ci appliqué, le rectangle étendu apparaît. Il retrouve aussi, en doublon, des rectangles de type 1
quand ils sont accompagnés de deux cases d'une troisième ligne : Python les trouve avant, donc cela ne change rien.
La justesse est vérifiée comme pour les autres techniques propres au web (positions cohérentes des fixtures, chaque étape de neuf résolutions).
