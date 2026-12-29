# Conception : lecture d'une grille par photo
> Exigences : REQ-CAM-001 à REQ-CAM-004 dans `doc/SPEC.md`.

## Chaîne de traitement
`src/vision/pipeline.ts` (`readGrid`) enchaîne, sur des tableaux d'octets, sans canevas ni DOM :
1. **Niveaux de gris** (`image.ts`), puis réduction à 1000 pixels pour la recherche de la grille.
2. **Localisation** (`locate.ts`) : les pixels « encre » sont ceux nettement plus sombres que leur voisinage
   (moins de 62 % de la moyenne locale). La plus grande composante connexe à peu près carrée est le cadre et les
   traits de la grille. Ses quatre coins sont ses points extrêmes (somme et différence de x et y).
3. **Courbure des bords** : le bord extérieur de la composante donne, dans le repère redressé par l'homographie
   des coins, l'écart des quatre bords à une droite. Le redressement final ajoute ce déplacement (interpolation
   de Coons) à l'homographie. C'est ce qui rattrape une page de livre bombée.
4. **Redressement fin** (`lines.ts`) : sur le carré de 720 pixels, un profil de luminosité par colonne et par ligne
   donne les 10 traits ; chaque colonne et chaque ligne de cases est étirée pour que les traits tombent aux
   multiples de 80 pixels. Sans cette étape, une photo prise en biais sur un livre (la page se resserre vers la
   reliure) donnait 5 chiffres sur 96 dans la mauvaise case.
5. **Découpe en cases** (`cells.ts`) : zone centrale de chaque case (12 % de marge), masque d'encre à 68 %,
   composantes connexes. Une composante au contact du bord est un reste de trait si elle le longe (85 % du côté ou
   plus) ou si elle est décentrée ; sinon c'est un chiffre qui frôle le bord. Il faut 2 % d'encre pour parler de
   chiffre. Le chiffre est redessiné noir sur blanc, 40 pixels de haut, dans une image de 64 pixels, en niveaux
   de gris.
6. **Reconnaissance** (`tesseract.ts`) : Tesseract.js, moteur LSTM seul, chiffres de 1 à 9, mode « un mot »,
   un appel par case remplie. La confiance sous 0,75, ou un chiffre présent mais illisible, place la case dans les
   cases à vérifier.

## Pourquoi ces choix
- **Le trait coloré ne gêne pas.** Sur la photo de papier, la grille est bleue et les chiffres noirs. Le test
  d'encre par rapport à la moyenne locale garde le noir (cadre, chiffres) et laisse les traits bleus, trop peu
  contrastés. Sur une capture d'écran, les traits noirs sont éliminés par la règle des composantes au bord.
- **Les chiffres fantômes du verso** (papier mince) sont plus clairs que 68 % de la moyenne locale : ils ne sont
  pas vus du tout.
- **Tesseract.js plutôt qu'un classifieur maison** : quatre images annotées (96 chiffres) ne suffisent pas à
  entraîner un classifieur qui généralise à d'autres polices. Tesseract lit les 96 chiffres sans erreur avec les
  réglages retenus.

## Mesures (bancs d'essai sur les 4 fixtures, 96 chiffres)
| Mode de segmentation | Image du chiffre | Chiffres faux |
|---|---|---|
| un caractère (PSM 10) | noir et blanc, 64 px | 4 (lectures vides) |
| un caractère | niveaux de gris, 64 px | 5 |
| un caractère | niveaux de gris, 96 et 128 px | 9 |
| **un mot (PSM 8)** | **niveaux de gris, 64 px** | **0** |
| ligne brute (PSM 13) | niveaux de gris, 64 px | 0 |
| un mot, niveaux de gris, 96 px et 128 px | | 1 et 2 |
La détection de présence (324 cases) est exacte sur les 4 fixtures après le redressement fin ; elle manquait 5
cases de la photo en double page avant. Dans Chrome (construction de production, hors ligne), la lecture complète
prend 2 à 3,5 s par image, grille redressée comprise.

## Fichiers servis par l'application, hors ligne
`config/ocr-assets.ts` émet sous `ocr/` : le worker de Tesseract.js (111 Ko), son cœur WebAssembly **SIMD, moteur
LSTM seul** (3,9 Mo) et les données `eng` « best_int » (3 Mo). Aucun CDN, aucune requête vers un tiers. Le service
worker les met en cache (`gz` ajouté aux motifs, plafond de fichier relevé à 8 Mo) : le cache d'installation passe de
0,35 à 7,2 Mo. Le moteur de reconnaissance n'est chargé qu'au premier usage de la photo (import dynamique).
`npm run verify:photo -- --offline` le vérifie dans un vrai Chrome.

## Limites connues
- **Cœur SIMD seul.** Les navigateurs sans WebAssembly SIMD (Safari avant 16.4, anciens Android) n'arrivent pas à lire
  une photo ; la saisie à la main reste disponible. Pour les couvrir, il faudrait ajouter `tesseract-core-lstm.wasm.js`
  (3,9 Mo de plus) et laisser Tesseract choisir.
- **Seulement des grilles imprimées.** Pas d'écriture manuscrite. Quatre images de test, dont deux photos du même
  magazine (traits bleus, cadre noir) : d'autres mises en page peuvent donner d'autres résultats. Le contrôle
  sur téléphone reste à faire.
- **Grille entière dans le cadre, avec un cadre sombre ou des traits continus.** Une grille sans cadre ni traits
  (cases seulement séparées par du blanc) n'est pas localisée.
- **Une seule grille par image**, la plus grande à peu près carrée.
- Photos réduites à 3000 pixels de grand côté avant analyse (limite de mémoire des téléphones).

## Écran de vérification
`SetupScreen` reçoit les chiffres lus (`initial`), les cases douteuses (`uncertain`, en jaune) et la photo
redressée (`header`). Il affiche en direct le verdict du solveur : solution unique, plusieurs solutions, aucune
solution, ou le premier conflit. Seul un conflit direct bloque le départ.
