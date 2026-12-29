# Conception : lecture d'une grille par photo
> Exigences : REQ-CAM-001 à REQ-CAM-005 dans `doc/SPEC.md`.

## Prise de vue
L'accueil propose deux boutons, deux `<input type="file" accept="image/*">` cachés :
- **Photographier une grille** : avec `capture="environment"`, le navigateur ouvre directement l'appareil photo arrière
  (Android et iOS). Sur ordinateur, l'attribut est ignoré et c'est le sélecteur de fichiers.
- **Choisir une image** : sans `capture`, galerie ou fichiers.
Une première version n'avait qu'un bouton sans `capture`, en comptant sur le système pour proposer les deux ; sur
Android, le sélecteur n'offrait que les images déjà enregistrées.

## Chaîne de traitement
`src/vision/pipeline.ts` (`readGrid`) enchaîne, sur des tableaux d'octets, sans canevas ni DOM :
1. **Niveaux de gris** (`image.ts`), puis réduction à 1000 pixels pour la recherche de la grille.
2. **Localisation** (`locate.ts`) : les pixels « encre » sont ceux nettement plus sombres que leur voisinage (ratio de la
   moyenne locale). On retire les masses épaisses (ombre du livre, fond de table, reliure) : seules les structures
   fines restent, traits et chiffres. Parmi les composantes connexes à peu près carrées, on garde celle dont le
   redressement donne les traits les plus réguliers (`gridLineScore`) ; si plusieurs sont presque aussi bien notées
   (88 %), la plus étendue gagne, car un morceau de grille a aussi des traits réguliers. Trois seuils d'encre sont
   essayés (0,62, 0,72, 0,8) tant qu'aucun candidat n'est assez bon : un cadre pâle ou en pleine ombre n'apparaît
   qu'au seuil tolérant. Les coins sont les points extrêmes de la composante (somme et différence de x et y).
3. **Courbure des bords** : le bord extérieur de la composante donne, dans le repère redressé par l'homographie des
   coins, l'écart des quatre bords à une droite. Chaque bord est ajusté par un **polynôme de degré 4**, en écartant à
   chaque tour les mesures éloignées (4 %, 2 %, 1 %) : un bord de page est lisse, un numéro de page ou une ombre
   collés au cadre ne le sont pas. Le redressement ajoute ce déplacement à l'homographie (interpolation de Coons).
4. **Redressement fin** (`lines.ts`) : sur le carré de 720 pixels, un profil de luminosité par colonne et par ligne
   donne les 10 traits ; chaque colonne et chaque ligne de cases est étirée pour que les traits tombent aux
   multiples de 80 pixels. Sans cette étape, une photo prise en biais sur un livre (la page se resserre vers la
   reliure) donnait 5 chiffres sur 96 dans la mauvaise case.
5. **Découpe en cases** (`cells.ts`) : zone centrale de chaque case (12 % de marge), masque d'encre à 68 %,
   composantes connexes. Une composante au contact du bord est un reste de trait si elle le longe (85 % du côté ou
   plus) ou si elle est décentrée ; sinon c'est un chiffre qui frôle le bord. Il faut 2 % d'encre pour parler de
   chiffre. Le chiffre est redessiné noir sur blanc, 40 pixels de haut, dans une image de 64 pixels, en niveaux
   de gris.
6. **Orientation** (`pipeline.ts`) : un téléphone à plat au-dessus de la page ne sait pas où est le haut, donc la grille
   arrive à l'endroit ou à l'envers (ou de côté). Pour chacune des quatre rotations, essayées dans l'ordre 0°, 180°,
   90°, 270°, on lit un échantillon de 8 chiffres ; on garde la rotation où la confiance moyenne est la plus haute, et
   on s'arrête dès qu'elle atteint 0,85. Mesuré : bonne rotation vers 0,9 de confiance moyenne, mauvaises rotations
   entre 0 et 0,5 (avec beaucoup de lectures vides). Les chiffres de l'échantillon sont réutilisés pour la lecture
   complète : une grille à l'endroit n'ajoute aucune lecture.
7. **Reconnaissance** (`tesseract.ts`) : Tesseract.js, moteur LSTM seul, chiffres de 1 à 9, mode « un mot »,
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

## Photos prises à plat (29 photos de grilles Giga, appareil au-dessus d'un livre ouvert)
Résultats sur les photos de `tests/fixtures/vision/20261229_*.jpg` (les 6 qui servent aux tests sont versionnées,
les autres restent en local) : 4 sont à l'endroit, 25 à l'envers, et la rotation est toujours trouvée quand la
grille est lue.
- **10 photos** donnent directement une grille à solution unique, sans case douteuse (22 chiffres).
- **10 photos** sont presque complètes (19 à 23 chiffres, 0 à 3 cases douteuses) : un chiffre manque ou est mal lu, la
  grille a plusieurs solutions ou un conflit. L'écran de vérification les signale.
- **9 photos** sont mal localisées (9 à 14 chiffres lus) : page très courbée près de la reliure, cadre pâle ou coupé
  par l'ombre, grille vue de biais. Le cadre n'est alors retrouvé qu'en partie. L'écran de vérification invite à
  reprendre la photo quand moins de 17 chiffres sont lus.
La lecture complète prend 5 à 7 s sous Node, 4 à 7 s dans Chrome sur cet ordinateur : plus que les 2 à 3 s des grilles
bien cadrées, à cause des trois seuils d'encre et de l'essai des rotations.

## Limites connues
- **Cœur SIMD seul.** Les navigateurs sans WebAssembly SIMD (Safari avant 16.4, anciens Android) n'arrivent pas à lire
  une photo ; la saisie à la main reste disponible. Pour les couvrir, il faudrait ajouter `tesseract-core-lstm.wasm.js`
  (3,9 Mo de plus) et laisser Tesseract choisir.
- **Seulement des grilles imprimées.** Pas d'écriture manuscrite. Deux mises en page de magazine (Giga, Maestro) et des
  captures d'écran : d'autres peuvent donner d'autres résultats. Le contrôle sur téléphone reste à faire.
- **Cadre ou traits nécessaires.** Une grille sans cadre ni traits (cases seulement séparées par du blanc) n'est pas
  localisée. Une photo de biais sur une page très courbée l'est mal (9 photos sur 29 ci-dessus).
- **Une seule grille par image**, la plus grande à peu près carrée.
- Photos réduites à 3000 pixels de grand côté avant analyse (limite de mémoire des téléphones).
- Pistes pour les photos mal localisées : détecter le cadre avec des segments de droite plutôt qu'avec les points
  extrêmes d'une composante, ou demander à l'utilisateur de placer les quatre coins sur la photo.

## Écran de vérification
`SetupScreen` reçoit les chiffres lus (`initial`), les cases douteuses (`uncertain`, en jaune) et la photo
redressée (`header`). « Pivoter la grille » (`rotatable`) tourne d'un quart de tour les chiffres, les cases douteuses et la
photo, au cas où l'orientation automatique se tromperait. Il affiche en direct le verdict du solveur : solution unique, plusieurs solutions, aucune
solution, ou le premier conflit. Seul un conflit direct bloque le départ.
