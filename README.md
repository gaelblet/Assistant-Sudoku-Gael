# Assistant Sudoku (version web)

Assistant de résolution de Sudoku qui propose des indices pas à pas selon des techniques classiques
(du Naked Single à l'AIC) et signale les erreurs du joueur. Application web installable (PWA), qui
fonctionne hors ligne sur ordinateur, Android et iOS, et que l'on peut alimenter en photographiant une grille.

Ce projet est le successeur de l'application Python/Tkinter, figée au tag **v2.3** de son dépôt.
Le moteur y est porté en TypeScript, l'interface est écrite en React.

## État

Initialisation. Rien n'est encore construit : le moteur, l'interface et la capture par photo sont à venir.

## Feuille de route

1. Squelette du projet (Vite, React, TypeScript, Vitest) et publication sur GitHub Pages.
2. Fixtures de parité exportées depuis la version Python v2.3, puis portage du moteur
   avec des tests qui comparent chaque indice à celui de Python.
3. Couche « session » (logique du jeu sans interface) : annuler/rétablir, modes de validation, indices.
4. Interface mobile d'abord, hors ligne, sauvegarde automatique, import et export des parties.
5. Capture d'une grille par l'appareil photo, avec écran de vérification.

## Documentation

- [Spécification](doc/SPEC.md) : exigences en Gherkin, héritées de la version Python v2.3 et à compléter
  pour le web et la caméra.
