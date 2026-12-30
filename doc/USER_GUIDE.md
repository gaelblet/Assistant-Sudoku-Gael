# Guide utilisateur — Assistant Sudoku (version web) v2.0.0

## Table des matières

1. [Ouvrir et installer l'application](#1-ouvrir-et-installer-lapplication)
2. [Charger une grille](#2-charger-une-grille)
3. [Jouer et annoter](#3-jouer-et-annoter)
4. [Les aides : Touche magique, singles et techniques](#4-les-aides--touche-magique-singles-et-techniques)
5. [Vérifier ses erreurs](#5-vérifier-ses-erreurs)
6. [Garder ses parties](#6-garder-ses-parties)
7. [Raccourcis clavier](#7-raccourcis-clavier)
8. [Ce que la version web ne fait pas encore](#8-ce-que-la-version-web-ne-fait-pas-encore)
9. [En cas de problème](#9-en-cas-de-problème)

---

## 1. Ouvrir et installer l'application

L'application s'ouvre dans le navigateur, à l'adresse où elle est publiée
(<https://gaelblet.github.io/Assistant-Sudoku-Gael/>). Il n'y a rien à installer ni de compte à créer.
Le numéro de version s'affiche en bas de l'écran d'accueil, à côté du lien **Guide d'utilisation** qui ouvre ce guide dans un nouvel onglet (connexion nécessaire).

### Installer comme une application

| Appareil | Comment |
|----------|---------|
| **Android (Chrome)** | Menu ⋮ → **Installer l'application** (ou **Ajouter à l'écran d'accueil**) |
| **iPhone, iPad (Safari)** | Bouton Partager → **Sur l'écran d'accueil** |
| **Ordinateur (Chrome, Edge)** | Icône d'installation à droite de la barre d'adresse |

L'application installée s'ouvre en plein écran, sans barre de navigateur.

### Hors ligne

À la première visite, l'application télécharge environ 7 Mo, dont le moteur qui lit les photos de grilles.
Ensuite elle fonctionne **sans réseau**, y compris la lecture des photos. Les mises à jour s'installent d'elles-mêmes :
après une mise à jour, fermez complètement l'application et rouvrez-la **deux fois** pour passer à la nouvelle version.

### Confidentialité

Rien ne quitte votre appareil. Une photo est analysée dans le navigateur et n'est envoyée nulle part. Les parties sont
enregistrées dans le stockage du navigateur (voir [section 6](#6-garder-ses-parties)).

---

## 2. Charger une grille

L'écran d'accueil présente l'application et propose plusieurs façons de commencer, plus la reprise d'une partie. Le bouton bleu en haut est l'action la plus utile : **Reprendre la partie en cours** s'il y en a une, sinon **Photographier une grille**.

| Bouton | Effet |
|--------|-------|
| **Reprendre la partie en cours** | Visible s'il existe une partie enregistrée dans ce navigateur |
| **Photographier une grille** | Ouvre l'appareil photo (sur ordinateur : un sélecteur de fichiers) |
| **Choisir une image** | Ouvre la galerie ou les fichiers : photo déjà prise, capture d'écran |
| **Saisir une grille** | Saisie à la main |
| **Ouvrir une sauvegarde** | Charge un fichier `.json` (voir [section 6](#6-garder-ses-parties)) |

### Photographier une grille

1. Touchez **Photographier une grille** et acceptez l'accès à l'appareil photo s'il est demandé.
2. Cadrez **toute la grille**, avec son cadre, bien à plat et sans ombre. Le sens du téléphone n'a pas d'importance :
   une grille à l'envers ou de côté est remise à l'endroit automatiquement.
3. Attendez la lecture (quelques secondes). L'écran indique le nombre de chiffres lus.
4. Vérifiez la grille lue sur l'**écran de vérification**, puis touchez **Commencer la partie**.

Conseils pour une bonne lecture :

- le téléphone bien parallèle à la page, la grille entière dans l'image, un éclairage régulier ;
- évitez la zone de la reliure d'un livre épais, où la page se courbe : c'est là que la lecture échoue le plus souvent ;
- une capture d'écran se lit mieux qu'une photo.

### L'écran de vérification

Il montre la grille redressée issue de la photo, et en dessous la grille lue, que vous pouvez corriger.

- Les cases **surlignées en jaune** sont les lectures peu sûres, ou les chiffres présents mais illisibles : vérifiez-les
  en premier, puis comparez le reste avec la photo.
- Touchez une case, puis un chiffre du pavé pour la corriger, ou **Effacer** pour la vider.
- **Pivoter la grille** tourne d'un quart de tour les chiffres, les cases jaunes et la photo. Utilisez-le si, malgré la
  détection automatique, la grille est lue de travers.
- Sous la grille, un message annonce le verdict du solveur : **Solution unique**, **plusieurs solutions** (un chiffre
  manque peut-être), **pas de solution** (un chiffre est mal lu) ou le **premier conflit** (deux mêmes chiffres dans une
  ligne, une colonne ou un bloc, surlignés en rouge).
- Si moins de 17 chiffres sont lus, un message vous invite à reprendre la photo : une grille valide en compte au moins 17.
- **Commencer la partie** est refusé tant qu'il reste un conflit direct. Les cas « pas de solution » et « plusieurs
  solutions » sont signalés mais n'empêchent pas de commencer.
- **Retour** revient à l'accueil.

Les chiffres validés deviennent les **chiffres donnés** de l'énoncé : ils s'affichent en noir gras et ne peuvent plus
être modifiés pendant la partie. L'historique commence vide.

### Saisir une grille à la main

Touchez **Saisir une grille**. Même écran que la vérification, sans photo : touchez une case puis un chiffre
(ou tapez 1 à 9 au clavier), **Effacer** ou 0, Suppr, Retour arrière pour vider une case. Les flèches du clavier
déplacent la sélection. **Commencer la partie** valide la grille.

---

## 3. Jouer et annoter

### L'écran de jeu

De haut en bas (sur un grand écran, la grille et le message sont à gauche, les commandes dans une carte à droite) :

1. **La barre d'application** : le logo (et le nom sur un grand écran), le bouton « **Validation : …** » (voir [section 5](#5-vérifier-ses-erreurs)) et le menu **☰**.
2. **La grille.**
3. **La carte de message**, juste sous la grille : elle affiche les explications des indices, les comptes rendus de la Touche magique et les liens vers les
   explications des techniques, avec leur légende. Sans message, elle rappelle de toucher une case ou de demander un indice.
4. **L'historique et le mode** : **↶ Annuler**, **↷ Rétablir**, « **Mode : …** » et **💡 Indice ?**.
5. **Le pavé** de chiffres de 1 à 9 et **Effacer**.
6. **Les aides** : la **Touche magique** 🪄✨ et la liste des techniques.
7. **Chercher** (bouton bleu, l'action principale) et **Valider le coup** (qui devient vert quand un indice est affiché).

### Sélectionner une case

Touchez une case pour la sélectionner (fond bleu). Les cases de sa ligne, de sa colonne et de son bloc sont teintées,
et les cases qui portent le même chiffre sont surlignées. Deux chiffres identiques dans une même maison apparaissent
en **rouge**.

### Trois modes de saisie

Un **seul bouton** sous le message, « **Mode : Chiffre** », « **Mode : Annotation** » ou « **Mode : Candidat** », indique le mode
courant. Chaque toucher (ou appui sur **Espace**) passe au suivant, dans cet ordre : Chiffre, Annotation, Candidat, puis de nouveau
Chiffre. En mode annotation le bouton est jaune, en mode candidat il est violet.

| Mode | Effet d'un chiffre 1 à 9 |
|------|--------------------------|
| **Chiffre** | Pose le chiffre comme valeur dans la case |
| **Annotation** | Ajoute le chiffre comme **candidat** (petit chiffre dans la case) ; le toucher de nouveau le retire |
| **Candidat** | **Évalue le chiffre** sur toute la grille, sans case à sélectionner (voir ci-dessous) |

- Les candidats s'affichent en petit, à la place de leur chiffre dans une grille 3 × 3 à l'intérieur de la case.
- Un chiffre **donné** (énoncé) ne peut jamais être écrasé, ni effacé.
- En mode annotation, un candidat est refusé si ce chiffre est déjà posé dans la ligne, la colonne ou le bloc de la case.
- Un candidat que vous avez retiré n'est pas remis par la Touche magique : vous seul pouvez le remettre.
- **Effacer** vide la valeur posée dans la case sélectionnée. Pour retirer un candidat, retouchez-le en mode annotation.
- Les valeurs posées s'affichent en bleu, les chiffres donnés en noir gras.

### Le mode Candidat

C'est le tableau de suivi de la version Python : toucher un chiffre déclenche son **cycle d'évaluation**, qui, pour ce seul
chiffre :

1. remplit ses **candidats** autorisés, hors ceux que vous avez retirés ;
2. applique ses **pointages**, dans les deux sens (paires ou triplets alignés dans un bloc, ou enfermés par une ligne ou une
   colonne dans un bloc) ;
3. pose ses **Hidden Singles** évidents, puis recommence tant que quelque chose change.

Un message donne le bilan, par exemple « Chiffre 5 : +12 candidats, 2 pointages, 1 single posé (L3C4). » La dernière case posée
est sélectionnée. Si rien ne change, le message le dit et l'historique n'a pas d'entrée de plus. Le chiffre évalué reste
enfoncé sur le pavé et ses candidats sont en violet dans la grille, jusqu'au changement de mode.

C'est un bon point de départ pour chaque chiffre : évaluer les neuf, un par un, donne à peu près le même résultat que la
**Touche magique**, avec la main sur l'ordre. Chaque cycle est **un coup annulable**.

### Annuler et rétablir

Deux petits boutons fléchés, à gauche de la barre d'outils :

- **↶ Annuler** défait le dernier coup, **↷ Rétablir** le refait. Le petit nombre en haut à droite de chaque bouton est le
  nombre de coups que l'on peut annuler, ou rétablir.
- L'historique est **complet** : depuis le début de la partie, sans limite.
- Un coup joué après une annulation vide la pile Rétablir.
- Chaque bouton est grisé quand il n'y a rien à annuler ou à rétablir.

---

## 4. Les aides : Touche magique, singles et techniques

Sous le pavé, le groupe « Aides à la résolution » réunit la **Touche magique** (le bouton 🪄✨, petit pour laisser de la place à la liste ; un seul coup annulable) et la **liste des
techniques**. Juste en dessous, **Chercher** affiche l'indice de la technique choisie et **Valider le coup** l'applique. Une ligne
annonce ce qui a été fait ou trouvé.

### ✨ Touche magique

La même que dans la version Python. Elle évalue les chiffres de 1 à 9 en boucle jusqu'à ce que plus rien ne change :

1. elle remplit les candidats autorisés (hors ceux que vous avez retirés) ;
2. elle applique les éliminations par **pointage**, dans les deux sens : un chiffre confiné à une ligne ou une colonne *dans un
   bloc* est retiré du reste de cette ligne ou colonne ; un chiffre qu'une ligne ou une colonne enferme *dans un bloc* est retiré
   des autres cases de ce bloc (voir l'encadré ci-dessous) ;
3. elle pose les **Hidden Singles** évidents, en cascade.

> **Pointage dans les deux sens.** Exemple : dans la ligne 6, le 2 n'a plus de place qu'en L6C4 et L6C6, deux cases du bloc central.
> Le 2 de ce bloc est donc dans la ligne 6, et il est retiré de L5C4 et L5C6. Python ne fait que le premier sens (bloc vers
> ligne) ; la version web fait les deux, et le compte « pointages » les additionne.

Exemple de message : « Touche magique : 3 passes, 239 candidats ajoutés, 9 pointages, 16 hidden singles posés. »
Relancée sur une grille déjà évaluée, elle annonce qu'il n'y a plus rien à ajouter et n'ajoute rien à l'historique.

**Quand elle ne trouve plus rien**, la Touche magique cherche, de la technique la plus simple à la plus complexe, celle qui permet
d'avancer (Hidden Single, Naked Single, Naked Pair, Hidden Pair, Naked Triple, Hidden Triple, X-Wing, XY-Wing, XYZ-Wing, X-Chain,
Swordfish, Sashimi X-Wing, Unique Rectangle, Hidden Rectangle, BUG+1, Sue de Coq, ALS-XZ, ALS-XY-Wing, AIC, AIC groupée). Elle **choisit cette technique dans la liste** et la nomme
dans le message (« Technique suggérée : X-Wing (choisie dans la liste : touchez Chercher). ») : il ne reste qu'à toucher
**Chercher**, puis **Valider le coup** si l'indice vous convient. Vous pouvez aussi choisir une autre technique dans la liste. La
suggestion ne modifie pas la grille. Si aucune technique ne convient, le message le dit et la liste garde votre choix.

**Ce que la Touche magique vient de changer.** La première fois, tout est nouveau : rien n'est mis en valeur. À partir de la deuxième
utilisation, les modifications restent visibles jusqu'à votre prochain geste :

- un chiffre qu'elle a posé a sa case **en vert**, en gras ;
- un candidat qu'elle a **ajouté** est en vert sur fond vert clair ;
- un candidat qu'elle a **retiré** (pointage, ou chiffre posé qui le retire chez les voisines) reste affiché, **barré en rouge**.

Une ligne de légende le rappelle. Toucher une case pour y poser un chiffre, annoter, Annuler, Rétablir ou Chercher une technique efface la mise en
valeur. Une partie rouverte depuis un fichier compte comme déjà commencée si son historique contient une Touche magique ; après Réinitialiser,
l'historique est vide et la prochaine Touche magique est de nouveau une « première fois ».

**Comprendre une technique proposée.** Quand la Touche magique suggère une technique, ou quand « Indice ? » en conseille une, son nom dans le message est un
**lien** : il ouvre dans un **nouvel onglet** une page qui l'explique. Les pages viennent du site **Sudoku Megastar** (sudoku.megastar.fr). Trois exceptions :
le **XYZ-Wing** mène à la page du XY-Wing, qui le présente aussi ; l'**AIC groupée** mène à la page de l'AIC ; le **Naked Single** mène à une page d'un autre site
(Sudoku Online Puzzles), Sudoku Megastar n'en ayant pas pour le Sudoku. Quand « Indice ? » conseille un pointage, le mot « pointage » mène à la page « Réductions
(locked candidate) » de Megastar. Il faut une connexion pour ouvrir ces pages ; le jeu lui-même fonctionne toujours hors ligne. Le lien s'efface avec le message, au geste suivant.

### Naked Single et Hidden Single

Comme toutes les techniques, ils **illustrent la solution et attendent « Valider le coup »** : rien n'est posé tant que vous ne
validez pas, et chaque validation pose **un seul chiffre**, en un coup annulable.

Choisissez-les dans la liste des techniques (ce sont les deux premières entrées), puis touchez **Chercher**.

- **Naked Single** : une case qui n'a plus qu'**un seul candidat**. La case est surlignée en vert et son chiffre mis en évidence.
- **Hidden Single** : un chiffre qui n'a plus qu'**une seule place** dans une ligne, une colonne ou un bloc, d'après les candidats
  présents. La maison est en jaune, la case où poser le chiffre en vert, avec le chiffre mis en évidence. Il n'ajoute aucun
  candidat : annotez d'abord (à la main ou avec la Touche magique).

Après la validation, la case posée est sélectionnée ; pour enchaîner, touchez de nouveau **Chercher**. Sans aucun candidat dans la
grille, le message vous invite à lancer la Touche magique ou à annoter.

### Techniques : paires, triplets, poissons, ailes, chaînes, rectangles, BUG+1, Sue de Coq, ensembles presque verrouillés et AIC
Quand plusieurs rectangles existent dans la grille, la recherche montre d'abord les types 1 et 2, puis le type 4, puis le rectangle étendu : validez le premier pour voir le suivant.

La liste des techniques (les deux singles comprises) est à côté de la Touche magique ; **Chercher** et **Valider le coup** sont juste en dessous.
Les indices sont les mêmes que dans la version Python.

1. Choisissez une technique dans la liste, puis touchez **Chercher**. L'explication s'affiche dans la carte de message sous la grille, par exemple
   « Naked Pair ({1, 3}) en L2C1 et L5C1 (colonne 1) : éliminer 1 et 3 en L3C1, L7C1, L8C1. ».
2. Sur la grille, les cases qui forment la paire ou le triplet sont **en jaune**, les cases où des candidats vont disparaître
   **en vert**, et ces candidats sont **cerclés de rouge**.
3. **Valider le coup** retire ces candidats (ou, pour les singles et BUG+1, pose le chiffre et sélectionne la case), en un seul coup. Annuler les remet. Tout autre geste (poser un chiffre, annoter,
   changer de technique, une autre aide) fait disparaître l'indice sans rien changer.

**Le chiffre et les liens.** Pour les poissons (X-Wing, Swordfish, Sashimi X-Wing) et la X-Chain, l'indice met en évidence le chiffre
concerné dans les cases de l'indice et trace ses liens sur la grille, avec une légende sous l'explication :

- un **trait plein rouge** est un **lien fort** : de ces deux cases, l'une au moins contient le chiffre (il n'a que ces deux places
  dans la ligne, la colonne ou le bloc) ;
- un **trait pointillé bleu** est un **lien faible** : les deux cases se voient, le chiffre ne peut pas être dans les deux ;
- un **anneau** marque chaque extrémité, sur la position du chiffre dans la case.

Pour une **AIC**, les liens entre deux chiffres d'une même case sont tracés à l'intérieur de la case ; pour une **AIC groupée**, un nœud de
groupe porte un anneau sur chacune de ses cases, reliées par un trait fin, et le lien part du milieu du groupe. Le chiffre n'est pas
mis en évidence, puisqu'il change le long de la chaîne.

Pour un X-Wing, le rectangle est tracé : deux côtés sont les lignes (ou colonnes) de base, les deux autres relient les cases de
couverture. Un côté est faible quand la ligne ou la colonne porte encore le chiffre ailleurs : c'est là que les éliminations se
trouvent. Pour un Sashimi X-Wing, la ligne pleine est reliée, puis son coin au coin de l'autre ligne, puis ce coin aux ailerons.
Les traits ne gênent pas la saisie : on peut toucher une case comme d'habitude.

Une paire ou un triplet n'est proposé que s'il retire au moins un candidat. Il faut des candidats dans la grille : sans eux,
le message vous invite à lancer la Touche magique ou à annoter. La recherche ne modifie ni la grille ni l'historique.

| Technique | Ce qu'elle trouve |
|-----------|-------------------|
| Naked Pair | deux cases d'une maison qui n'ont que les deux mêmes candidats : ces chiffres sortent des autres cases de la maison |
| Hidden Pair | deux chiffres qui n'ont que les deux mêmes places dans une maison : les autres candidats de ces deux cases sortent |
| Naked Triple | trois cases d'une maison dont les candidats réunis sont trois chiffres : ces chiffres sortent des autres cases |
| Hidden Triple | trois chiffres confinés à trois cases d'une maison : les autres candidats de ces cases sortent |
| X-Wing | un chiffre qui n'a que deux places sur deux lignes (ou colonnes), dans les deux mêmes colonnes (ou lignes) : il sort des autres cases de ces colonnes (ou lignes) |
| XY-Wing | un pivot {X, Y} qui voit deux « pinces » {X, Z} et {Y, Z} : Z sort des cases qui voient les deux pinces |
| XYZ-Wing | un pivot {X, Y, Z} qui voit deux pinces {X, Z} et {Y, Z} : Z sort des cases qui voient le pivot et les deux pinces |
| X-Chain | sur un seul chiffre, une chaîne de liens forts et faibles qui alterne et commence et finit par un lien fort (écrite « L1C1 = L1C5 - L3C5 = L3C9 », « = » fort, « - » faible) : le chiffre sort des cases qui voient les deux extrémités |
| Swordfish | le même motif sur trois lignes et trois colonnes |
| Sashimi X-Wing | un X-Wing dont un coin manque, complété par des « ailerons » dans le bloc du coin manquant : le chiffre sort des cases de ce bloc qui voient les ailerons |
| Unique Rectangle | quatre cases en rectangle sur deux blocs qui partagent une paire {a, b} : si trois n'ont que cette paire (type 1), a et b sortent de la quatrième ; si deux cases en ont un même chiffre en plus (type 2), ce chiffre sort des cases qui voient les deux ; **type 4** (propre à la version web) : deux cases n'ont que {a, b} et, dans les deux autres, a n'a plus d'autre place dans leur ligne, colonne ou bloc (lien fort tracé en rouge), donc b sort de ces deux cases ; **rectangle étendu** (propre à la version web) : six cases sur trois lignes et deux colonnes (ou l'inverse) dont les paires forment un triangle, par exemple {2,6}, {5,6} et {2,5} ; si ces cases pouvaient échanger leurs deux colonnes sans changer ni lignes, ni colonnes, ni blocs, la grille aurait deux solutions, donc la case qui porte un chiffre en plus (par exemple {2,4,5}) perd les chiffres du motif |
| Hidden Rectangle | rectangle sur deux blocs où des liens forts sur ses lignes et colonnes forcent l'élimination d'un chiffre dans l'un des coins |
| Sue de Coq | au croisement d'un bloc et d'une ligne (ou colonne), 2 ou 3 cases vides portent ensemble autant de chiffres que ces cases plus celles de deux « ensembles presque verrouillés » : un dans le reste de la ligne, un dans le reste du bloc, sans chiffre commun. Les chiffres de l'ensemble de la ligne sortent du reste de la ligne, ceux de l'ensemble du bloc sortent du reste du bloc, et un chiffre du croisement qui n'est dans aucun des deux ensembles sort des deux |
| ALS-XZ | deux « ensembles presque verrouillés » (N cases qui portent N+1 chiffres) liés par un chiffre restreint : un autre chiffre commun est dans l'un des deux, donc sort des cases qui voient tous ses emplacements dans les deux ensembles |
| ALS-XY-Wing | trois ensembles presque verrouillés A, B et C : A et B partagent un chiffre restreint X, B et C un chiffre restreint Y, et A et C un chiffre Z différent de X et de Y. Z est dans A ou dans C, donc sort des cases qui voient tous les Z de A et de C |
| AIC | « chaîne d'inférences alternées » sur des candidats : liens forts et faibles en alternance, du premier au dernier lien fort, avec des changements de chiffre possibles dans une case ; tout candidat qui voit les deux extrémités sort |
| AIC groupée | une AIC dont certains nœuds sont des groupes de deux ou trois cases alignées dans un bloc (« le chiffre est dans l'une de ces cases ») |
| BUG+1 | toutes les cases vides ont deux candidats sauf une qui en a trois : le chiffre qui évite un « BUG » est posé dans cette case |

Sue de Coq, ALS-XY-Wing et les types 4 et « étendu » du Unique Rectangle n'existent pas dans la version Python : ils sont propres à la version web. Leurs éliminations ont été vérifiées
sur les grilles de test sans jamais retirer un chiffre de la solution.

Unique Rectangle, Hidden Rectangle et BUG+1 **supposent que la grille a une solution unique** : c'est le cas d'une grille bien
construite, mais l'assistant ne le vérifie pas à ce moment-là.

---

## 5. Vérifier ses erreurs

Dès que la grille a **une seule solution**, l'assistant la calcule sans l'afficher et s'en sert pour contrôler les chiffres
que vous posez. C'est le cas pour une grille bien lue ou bien saisie, et pour une partie ouverte depuis un fichier. Si la
grille n'a aucune solution ou plusieurs, le bouton de validation est grisé (« Validation : OFF ») et « Indice ? » ne contrôle pas les erreurs, mais conseille quand même la suite.

### Validation : DIFFÉRÉ / IMMÉDIAT

Le bouton « **Validation : …** » alterne entre deux modes, à tout moment. Il démarre en **DIFFÉRÉ**.

| Mode | Comportement |
|------|--------------|
| **DIFFÉRÉ** | Rien n'est signalé. Vous demandez un indice quand vous êtes bloqué |
| **IMMÉDIAT** | Chaque chiffre faux s'affiche en rouge foncé sur fond rose dès qu'il est posé |

En passant en **IMMÉDIAT**, les erreurs déjà présentes sont signalées tout de suite. Corriger ou effacer la case fait
disparaître le rouge. Seuls les chiffres que **vous** avez posés sont contrôlés : l'énoncé et les candidats ne sont jamais
coloriés. Les lecteurs d'écran annoncent « erreur » pour une case signalée.

> Ne confondez pas avec le fond rouge clair des **conflits** (deux mêmes chiffres dans une ligne, une colonne ou un bloc) :
> les conflits sont toujours signalés, quel que soit le mode, même si aucun des deux chiffres n'est faux.

### Indice ?

Le bouton **Indice ?** remplace « Où est mon erreur ? ». Il est toujours actif, dans les deux modes de validation. Il ne modifie ni la grille ni
l'historique, et efface l'indice de technique éventuellement affiché.

1. **Si vous avez fait une erreur**, il la signale comme avant : il sélectionne la **première erreur** et indique le chiffre posé et le
   chiffre attendu, par exemple « Première erreur : 5 en L1C1 (attendu : 9). » Il cherche d'abord dans l'historique, dans l'ordre des
   coups, puis dans le reste de la grille. Si un candidat que vous avez retiré est en réalité la solution de sa case, un message
   l'indique, sans sélectionner de case.
2. **Sinon, il conseille la prochaine action**, comme la Touche magique quand elle ne trouve plus rien, mais sans refaire ses passes. Dans l'ordre :
   - si des **candidats manquent** (annotations incomplètes), il vous invite d'abord à les compléter, avec la Touche magique ou à la main : une technique
     cherchée sur des annotations incomplètes pourrait se tromper ;
   - sinon, si un **Hidden Single** ou un **Naked Single** est à poser, c'est ce qu'il conseille, **même s'il reste des candidats à retirer par pointage** : il ne
     vous renvoie pas à la Touche magique pour cela. La technique est choisie dans la liste et le message vous invite à toucher **Chercher** (« Indice :
     Hidden Single permet d'avancer (choisi dans la liste : touchez Chercher). ») ;
   - sinon, si un **pointage** est possible (des candidats à retirer dans une ligne, une colonne ou un bloc), il le dit et conseille la Touche magique, qui le
     fait, ou de retirer ces candidats à la main : le pointage est plus simple que les techniques suivantes ;
   - sinon, il choisit dans la liste **la technique la plus simple** qui permet d'avancer ;
   - si rien n'avance : « Indice : aucune technique disponible ne permet d'avancer. » ; si la grille est remplie sans erreur : « La grille est complète. »

> Pour voir l'indice lui-même, touchez ensuite **Chercher**, puis **Valider le coup** pour l'appliquer. Corrigez une erreur vous-même, ou
> utilisez **↶ Annuler**.

---

## 6. Garder ses parties

### Reprise automatique

Après chaque coup, la partie est enregistrée dans le navigateur, avec son historique. En rouvrant l'application, vous
retrouvez la partie en cours. **Nouvelle grille** (dans le menu ☰) ramène à l'accueil sans effacer cette partie : **Reprendre la partie
en cours** la rouvre. Elle est remplacée quand vous commencez une autre partie.

Limites :

- Le stockage d'un navigateur peut être effacé : par vous, par l'espace disque, ou par **Safari sur iPhone après 7 jours
  sans utilisation du site**. Pour une partie qui compte, **enregistrez-la dans un fichier**.
- L'historique complet pèse une dizaine de Ko par coup ; une partie de plusieurs centaines de coups peut atteindre la
  limite du navigateur (environ 5 Mo). Un avertissement apparaît alors, la partie continue de se jouer normalement.

### Le menu ☰

Le menu se trouve à droite de la barre d'application, en haut. Les actions rares y sont rangées : **Enregistrer**, **Ouvrir**, **Réinitialiser**, **Nouvelle grille** et, tout en bas, **Guide d'utilisation** (ce guide, dans un nouvel onglet). Il se referme
après un choix, avec **Échap**, ou en touchant ailleurs.

### Réinitialiser la grille

**Réinitialiser** (menu ☰) efface tous les coups joués, les candidats et les candidats retirés, **et tout l'historique** : il ne reste que
les chiffres de l'énoncé, et Annuler et Rétablir sont grisés. Comme cela ne se défait pas, l'application demande d'abord une
confirmation (sauf si la grille est déjà à son état initial, ce qu'un message indique). Si vous voulez garder la partie, enregistrez-la
d'abord dans un fichier. Comme les candidats retirés sont oubliés, la Touche magique les remettra.

### Enregistrer dans un fichier

Ouvrez le menu **☰** (en haut à droite), puis touchez **Enregistrer** : l'application télécharge un fichier `sudoku-AAAA-MM-JJ-HHMM.json` qui contient la grille, les candidats, les exclusions
et **tout l'historique** (Annuler et Rétablir). Sur téléphone, le fichier arrive dans le dossier des téléchargements.

### Ouvrir un fichier

**Ouvrir** (dans le menu ☰ en jeu) ou **Ouvrir une sauvegarde** (à l'accueil) charge un fichier `.json` : la partie est restaurée à l'état
exact de la sauvegarde, historique compris. Si le fichier n'est pas une sauvegarde valide, un message l'explique et la
partie en cours reste intacte.

### Échange avec la version Python

Le format est celui de la version Python (schéma 3, lisible, indenté de 2 espaces) : une partie enregistrée par l'une
s'ouvre dans l'autre, avec son historique. Les fichiers de schéma 2 s'ouvrent aussi.

Quand la solution de l'énoncé est unique, **Enregistrer** ajoute aux coups faux de l'historique un champ `error` :

```json
"error": { "kind": "placement", "coord": "L3C4", "played": 5, "expected": 7 }
```

`kind` vaut `placement` (chiffre posé) ou `elimination` (candidat retiré à tort). Pour un coup groupé (Touche magique,
boucles de singles), seule la première action de l'entrée est contrôlée. La reprise automatique n'écrit pas ces annotations,
seulement les fichiers enregistrés.

---

## 7. Raccourcis clavier

Sur ordinateur (ou avec un clavier branché) :

| Touche | Action |
|--------|--------|
| **1–9** | Pose un chiffre (mode Chiffre), bascule un candidat (mode Annotation) ou évalue le chiffre (mode Candidat) |
| **0**, **Suppr**, **Retour arrière** | Efface la valeur de la case sélectionnée |
| **Espace** | Passe au mode suivant : Chiffre, Annotation, Candidat |
| **Échap** | Ferme le menu ☰ |
| **↑ ↓ ← →** | Déplacent la sélection (rebouclage aux bords) |
| **Ctrl+Z** | Annuler |
| **Ctrl+Y** ou **Ctrl+Maj+Z** | Rétablir |

Sur Mac, **⌘** remplace **Ctrl**.

---

## 8. Ce que la version web ne fait pas encore

La version web reprend le jeu, les annotations, l'historique complet, la Touche magique, les deux singles, les paires, triplets, poissons, ailes, X-Chain, rectangles, BUG+1 et la validation
(DIFFÉRÉ / IMMÉDIAT, « Indice ? ») de la version Python. Il lui manque encore :

| Dans la version Python | Version web |
|------------------------|-------------|
| Indice de Pointing | Pas encore (déjà : singles, paires, triplets, poissons, ailes, X-Chain, rectangles, BUG+1, ALS-XZ, AIC, AIC groupée ; en plus, Sue de Coq et ALS-XY-Wing) |
| Tableau de suivi des chiffres | Pas encore |
| Affichage des liens forts | Pas encore |
| Lecture d'une grille par photo | **Seulement dans la version web** |

---

## 9. En cas de problème

| Constat | Que faire |
|---------|-----------|
| **« Aucune grille trouvée »** | Reprenez la photo : toute la grille dans l'image, cadre compris, bien à plat, sans ombre. La grille doit avoir un cadre ou des traits visibles |
| **« Seulement N chiffres lus »** | Reprenez la photo, ou complétez la grille à la main sur l'écran de vérification. Les photos prises de biais près de la reliure d'un livre sont les plus difficiles |
| **Chiffres lus de travers ou grille tournée** | Corrigez sur l'écran de vérification ; **Pivoter la grille** si elle est tournée |
| **L'appareil photo ne s'ouvre pas** | Autorisez l'appareil photo pour ce site dans les réglages du navigateur, ou utilisez **Choisir une image** |
| **La lecture échoue sur un vieux téléphone** | La lecture des photos demande WebAssembly SIMD (Chrome récent, Safari 16.4 ou plus). Saisissez la grille à la main, ou ouvrez une capture d'écran sur un appareil plus récent |
| **« Ce fichier n'est pas une sauvegarde valide »** | Le fichier n'est pas une partie enregistrée par l'assistant (ou il est abîmé). La partie en cours n'est pas touchée |
| **Une case est en rouge** | Rouge foncé sur fond rose : chiffre faux (mode IMMÉDIAT). Fond rouge clair : conflit entre deux mêmes chiffres. « Indice ? » indique le chiffre attendu |
| **La partie en cours a disparu** | Le navigateur a effacé son stockage. Rouvrez le dernier fichier enregistré. Pensez à enregistrer régulièrement |
| **L'ancienne version reste affichée** | Fermez complètement l'application et rouvrez-la deux fois. Sinon, effacez les données du site dans les réglages du navigateur (cela supprime la partie enregistrée dans le navigateur : enregistrez-la d'abord dans un fichier) |
| **« La reprise automatique est indisponible »** | Le navigateur refuse l'écriture (stockage plein ou navigation privée). La partie continue ; enregistrez-la dans un fichier |
