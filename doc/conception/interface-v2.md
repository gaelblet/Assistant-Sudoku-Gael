# Interface de la version 2.0 (REQ-WEB-035 à 037)

Revue d'ergonomie et de style faite sur des captures Chrome (téléphone 390 × 844, tablette 820 × 1180, ordinateur 1280 × 800), avant et après.

## Constats de la version 1.x

- Tous les boutons se ressemblaient (blanc, contour gris) : aucune hiérarchie entre l'action principale (Chercher, Valider le coup) et les réglages.
- Le message, qui explique l'indice, était tout en bas, loin de la grille qu'il décrit ; il pouvait sortir de l'écran sur un petit téléphone.
- Le réglage de validation, rarement changé, occupait une ligne entière au milieu des commandes.
- Sur ordinateur, une petite colonne de commandes en haut à droite et du vide autour ; sur l'accueil, une pile de boutons sans présentation ni guide.
- Pas de contour de focus voulu, pas de réglage pour le mouvement réduit, des contrastes non mesurés.

## Choix

- **Barre d'application** : logo, nom (masqué sur téléphone étroit, le logo suffit), validation en pastille, menu. Le menu gagne le lien « Guide d'utilisation ».
- **Message sous la grille**, dans une carte à liseré bleu ; invite discrète quand il est vide (non annoncée) ; légendes des liens et de la Touche magique dans la carte.
- **Commandes par usage** : historique, mode et Indice ? ; pavé ; aides ; Chercher (bleu, principal) et Valider le coup (vert dès qu'un indice est affiché). La Touche magique garde
  sa teinte violette, le mode ses teintes (jaune pour l'annotation, violet pour le candidat), l'indice une teinte ambre.
- **Une colonne** (téléphone, tablette portrait) dont la largeur suit celle de la grille ; **deux colonnes** à partir de 900 × 560 px : grille et message à gauche, commandes dans une carte à
  droite, le tout centré. La taille d'une case dépend de la hauteur disponible (`--case`).
- Le **bouton de mode reste un seul bouton** qui fait défiler les trois modes : c'était un choix explicite (v0.7), une commande segmentée n'a pas été retenue.
- **Accueil** : logo, nom, une phrase, action principale en bleu (Reprendre ou Photographier), trois choix secondaires, pied de page avec le guide et la version.
- **Saisie** de la grille : même barre (titre de l'écran), même pavé et mêmes boutons ; la carte de message disparaît quand elle est vide (`:has`).

## Accessibilité

- Jetons de couleur mesurés par un test : texte courant ≥ 4,5:1, texte blanc sur les boutons pleins ≥ 4,5:1, contours de boutons ≥ 3:1 (`--line-strong`). Le test a fait corriger
  deux gris trop clairs (`--ink-faint`, `--line-strong`).
- Cibles tactiles de 2,75 rem (`--tap`), contour de focus orange de 3 px (`--focus`), `prefers-reduced-motion` respecté.
- Un seul `h1` par écran ; les groupes de commandes gardent leur nom ; les émojis et logos sont `aria-hidden` ou d'`alt` vide ; le message reste une région `status`.

## Hors périmètre

Mode sombre (les couleurs de la grille et des indices sont nombreuses : à traiter à part), animations, installation d'une police.

## Guide d'utilisation

`GUIDE_URL` pointe vers `doc/USER_GUIDE.md` de la branche principale du dépôt (page rendue par GitHub). Il faut une connexion ; l'embarquer dans l'application, pour l'avoir hors ligne, suppose de
convertir le Markdown à la construction (piste pour plus tard).
