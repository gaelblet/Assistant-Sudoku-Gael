# Spécification — Assistant Sudoku (version web)

## Métadonnées
- Version : 0.9.1
- Date    : 2026-12-29
- Statut  : Brouillon
- Référence : version Python v2.3. Les exigences REQ-DOM, REQ-SOL, REQ-UI, REQ-STO et REQ-TRV décrivent le
  comportement à reproduire ; REQ-TRV-003 (installation de l'exécutable Python) ne s'applique pas au web.
  Les exigences de la section 6 sont propres à la version web.

## Table des matières
1. [Domaine](#1-domaine)
2. [Solver](#2-solver)
3. [UI](#3-ui)
4. [Storage](#4-storage)
5. [Transverse](#5-transverse)
6. [Web et mobile](#6-web-et-mobile)
7. [Caméra](#7-caméra)

---

## 1. Domaine

<!-- ============================================================ -->
<!-- REQ-DOM-001 : Topologie fixe d'une grille 9×9               -->
<!-- Catégorie : Domaine                                          -->
<!-- Priorité  : Must                                             -->
<!-- Statut    : Testé                                           -->
<!-- ============================================================ -->

Feature: Topologie fixe d'une grille Sudoku 9×9
  En tant qu'assistant sudoku, je veux modéliser la structure invariante d'une grille
  afin que toutes les règles de voisinage et de maisons soient calculées une seule fois.

  Rule: The system shall define exactly 81 cells, 27 houses and correct peer sets for every cell

    @nominal
    Scenario: REQ-DOM-001-S01 : La grille contient 81 cases réparties en 27 maisons
      Given une topologie de grille 9×9 initialisée
      When j'inspecte les coordonnées et les maisons
      Then la grille contient exactement 81 coordonnées
      And elle contient 9 lignes, 9 colonnes et 9 blocs 3×3

    @nominal
    Scenario: REQ-DOM-001-S02 : Chaque case centrale possède 20 voisins distincts
      Given la case centrale L5C5
      When je demande ses voisins
      Then elle possède exactement 20 voisins distincts et ne s'inclut pas elle-même

    @robustesse
    Scenario: REQ-DOM-001-S03 : Une coordonnée hors limites lève une ValueError
      Given les indices (9, 0), (0, 9) ou (-1, 0)
      When j'instancie un Coord avec ces valeurs
      Then une ValueError est levée

    @limite
    Scenario: REQ-DOM-001-S04 : BoardTopology est un singleton
      When j'appelle BoardTopology.default() deux fois
      Then les deux références pointent vers le même objet

<!-- ============================================================ -->
<!-- REQ-DOM-002 : État mutable d'une case                        -->
<!-- Catégorie : Domaine                                          -->
<!-- Priorité  : Must                                             -->
<!-- Statut    : Testé                                           -->
<!-- ============================================================ -->

Feature: État mutable d'une case (valeur, candidats, exclusions)
  En tant qu'assistant sudoku, je veux gérer la valeur posée, les candidats actifs
  et les exclusions de chaque case afin de modéliser fidèlement l'avancement d'une partie.

  Rule: The system shall propagate value placement to peers when cleanup_peers is True

    @nominal
    Scenario: REQ-DOM-002-S01 : Poser un chiffre retire ce candidat chez tous les voisins
      Given le candidat 5 présent en L1C1, L1C5, L5C1 et L2C2
      When je pose la valeur 5 en L1C1 avec cleanup_peers=True
      Then 5 n'est plus candidat en L1C5, L5C1 et L2C2

    @limite
    Scenario: REQ-DOM-002-S02 : Poser sans cleanup laisse les candidats voisins intacts
      Given le candidat 7 présent en L1C5
      When je pose 7 en L1C1 avec cleanup_peers=False
      Then 7 reste candidat en L1C5

  Rule: The system shall respect manual exclusions and not repopulate them

    @nominal
    Scenario: REQ-DOM-002-S03 : Un candidat exclu n'est pas réintroduit par populate
      Given le candidat 4 retiré de L1C1 avec record_exclusion=True
      When je lance populate_candidates_for_digit(4)
      Then 4 n'est pas présent dans les candidats de L1C1
      And 4 est ajouté dans les autres cases autorisées

  Rule: The system shall compute allowed digits from peer values

    @nominal
    Scenario: REQ-DOM-002-S04 : allowed_digits exclut les chiffres posés chez les voisins
      Given 1 posé en L1C2, 2 posé en L2C1, 3 posé en L2C2
      When je demande les chiffres autorisés en L1C1
      Then {1, 2, 3} sont absents du résultat et {4..9} sont présents

<!-- ============================================================ -->
<!-- REQ-DOM-003 : Snapshot et restauration de la grille          -->
<!-- Catégorie : Domaine                                          -->
<!-- Priorité  : Must                                             -->
<!-- Statut    : Testé                                           -->
<!-- ============================================================ -->

Feature: Capture et restauration immuable de l'état de la grille
  En tant qu'assistant sudoku, je veux prendre une photo instantanée de la grille
  afin de pouvoir l'annuler ou la rejouer fidèlement.

  Rule: The board shall restore a snapshot exactly, including candidates and exclusions

    @nominal
    Scenario: REQ-DOM-003-S01 : La restauration reproduit valeurs, candidats et exclusions
      Given une grille avec 5 donné en L1C1, le candidat 7 en L1C2 et 7 exclu en L1C3
      When je prends un snapshot puis modifie la grille
      And je restaure le snapshot
      Then L1C1 vaut 5 (given), L1C2 a le candidat 7, L1C3 a 7 dans ses exclusions

    @robustesse
    Scenario: REQ-DOM-003-S02 : Restaurer un snapshot de mauvaise taille lève une ValueError
      Given un snapshot avec 80 cases au lieu de 81
      When j'appelle board.restore(snapshot)
      Then une ValueError est levée

---

## 2. Solver

<!-- ============================================================ -->
<!-- REQ-SOL-001 : Naked Single                                   -->
<!-- Catégorie : Solver                                           -->
<!-- Priorité  : Must                                             -->
<!-- Statut    : Testé                                           -->
<!-- ============================================================ -->

Feature: Détection et pose d'un Naked Single
  En tant qu'utilisateur, je veux que l'assistant détecte une case n'ayant plus
  qu'un seul candidat afin de me proposer ou de poser ce chiffre automatiquement.

  Rule: The solver shall detect a naked single and propose its placement

    @nominal
    Scenario: REQ-SOL-001-S01 : Une case avec un seul candidat est détectée comme Naked Single
      Given une case L4C4 avec l'unique candidat {6}
      When je cherche un indice naked_single
      Then le hint pointe vers L4C4 avec le chiffre 6

    @nominal
    Scenario: REQ-SOL-001-S02 : La boucle Naked Single pose en cascade jusqu'à épuisement
      Given L1C1 avec {7} et L1C2 avec {7, 5} (7 sera retiré par propagation)
      When j'exécute apply_naked_singles_until_exhausted
      Then L1C1 reçoit 7 et L1C2 reçoit 5 en une seule passe

<!-- ============================================================ -->
<!-- REQ-SOL-002 : Hidden Single                                  -->
<!-- Catégorie : Solver                                           -->
<!-- Priorité  : Must                                             -->
<!-- Statut    : Testé                                           -->
<!-- ============================================================ -->

Feature: Détection et pose d'un Hidden Single
  En tant qu'utilisateur, je veux que l'assistant détecte qu'un chiffre n'a
  qu'une seule position possible dans une maison afin de me proposer sa pose.

  Rule: The solver shall detect a hidden single in any house

    @nominal
    Scenario: REQ-SOL-002-S01 : Seule L1C5 possède le candidat 4 dans la ligne 1
      Given le candidat 4 uniquement en L1C5 dans la ligne 1
      When je cherche un indice hidden_single pour le chiffre 4
      Then le hint propose de poser 4 en L1C5

<!-- ============================================================ -->
<!-- REQ-SOL-003 : Pointing Elimination                           -->
<!-- Catégorie : Solver                                           -->
<!-- Priorité  : Must                                             -->
<!-- Statut    : Testé                                           -->
<!-- ============================================================ -->

Feature: Élimination par alignement (Pointing)
  En tant qu'utilisateur, je veux que l'assistant détecte qu'un chiffre dans un bloc
  est aligné sur une ligne ou colonne afin d'éliminer ce chiffre hors du bloc.

  Rule: The solver shall eliminate a digit from a line or column when it is confined to one row or column within a box

    @nominal
    Scenario: REQ-SOL-003-S01 : Le chiffre 6 dans le bloc 1 aligné sur la ligne 1 élimine 6 hors du bloc
      Given le candidat 6 uniquement en L1C1 et L1C2 dans le bloc 1
      And le candidat 6 présent en L1C7 hors du bloc 1
      When je cherche un indice pointing et je l'applique
      Then 6 est retiré de L1C7 et conservé en L1C1 et L1C2

    @nominal
    Scenario: REQ-SOL-003-S02 : Pointing sur une colonne élimine le candidat hors du bloc
      Given le candidat 8 uniquement en L1C1 et L2C1 dans le bloc 1
      And le candidat 8 présent en L7C1 hors du bloc 1
      When je cherche un indice pointing et je l'applique
      Then 8 est retiré de L7C1

<!-- ============================================================ -->
<!-- REQ-SOL-004 : Naked Pair                                     -->
<!-- Catégorie : Solver                                           -->
<!-- Priorité  : Must                                             -->
<!-- Statut    : Testé                                           -->
<!-- ============================================================ -->

Feature: Détection et application d'un Naked Pair
  En tant qu'utilisateur, je veux que l'assistant détecte deux cases d'une maison
  partageant exactement la même paire de candidats afin d'éliminer ces chiffres
  des autres cases de la maison.

  Rule: The solver shall eliminate pair digits from all other cells in the house

    @nominal
    Scenario: REQ-SOL-004-S01 : La paire {2, 7} en L1C1 et L1C2 élimine 2 et 7 de L1C9
      Given L1C1 et L1C2 avec exactement {2, 7} et L1C9 avec {2, 7, 8}
      When je cherche un indice naked_pair et je l'applique
      Then 2 et 7 sont retirés de L1C9 et 8 est conservé

<!-- ============================================================ -->
<!-- REQ-SOL-005 : Hidden Pair                                    -->
<!-- Catégorie : Solver                                           -->
<!-- Priorité  : Must                                             -->
<!-- Statut    : Testé                                           -->
<!-- ============================================================ -->

Feature: Détection et application d'un Hidden Pair
  En tant qu'utilisateur, je veux que l'assistant détecte deux chiffres n'apparaissant
  que dans les mêmes deux cases d'une maison afin d'éliminer les autres candidats
  de ces deux cases.

  Rule: The solver shall remove all candidates except the hidden pair from the two matching cells

    @nominal
    Scenario: REQ-SOL-005-S01 : Les chiffres 2 et 7 confinés en L1C1 et L1C2 éliminent les autres candidats
      Given L1C1 avec {2, 7, 5}, L1C2 avec {2, 7, 5, 9}, L1C3 avec {5, 9}
      When je cherche un indice hidden_pair et je l'applique
      Then L1C1 et L1C2 ne conservent que {2, 7}

<!-- ============================================================ -->
<!-- REQ-SOL-006 : Naked Triple                                   -->
<!-- Catégorie : Solver                                           -->
<!-- Priorité  : Must                                             -->
<!-- Statut    : Testé                                           -->
<!-- ============================================================ -->

Feature: Détection et application d'un Naked Triple
  En tant qu'utilisateur, je veux que l'assistant détecte trois cases d'une maison
  dont l'union des candidats vaut exactement trois chiffres afin d'éliminer ces
  chiffres des autres cases de la maison.

  Rule: The solver shall eliminate triple digits from all other cells in the house

    @nominal
    Scenario: REQ-SOL-006-S01 : Le triplet {1,3,6} en L2C1-L2C3 élimine ces chiffres de L2C4
      Given L2C1 avec {1,3}, L2C2 avec {3,6}, L2C3 avec {1,6}, L2C4 avec {1,3,6,8}
      When je cherche un indice naked_triple et je l'applique
      Then L2C4 ne conserve que {8}

<!-- ============================================================ -->
<!-- REQ-SOL-007 : Hidden Triple                                  -->
<!-- Catégorie : Solver                                           -->
<!-- Priorité  : Must                                             -->
<!-- Statut    : Testé                                           -->
<!-- ============================================================ -->

Feature: Détection et application d'un Hidden Triple
  En tant qu'utilisateur, je veux que l'assistant détecte trois chiffres confinés
  dans les mêmes trois cases d'une maison afin d'éliminer les autres candidats
  de ces trois cases.

  Rule: The solver shall remove all candidates except the hidden triple digits from the three matching cells

    @nominal
    Scenario: REQ-SOL-007-S01 : Le triplet caché {3,4,5} en L3C1-L3C3 élimine les intrus
      Given le triplet {3,4,5} confiné en L3C1, L3C2, L3C3 avec 2 en L3C1 et 9 en L3C2-L3C3
      When je cherche un indice hidden_triple et je l'applique
      Then 2 est retiré de L3C1, 9 est retiré de L3C2 et L3C3

<!-- ============================================================ -->
<!-- REQ-SOL-008 : XY-Wing                                        -->
<!-- Catégorie : Solver                                           -->
<!-- Priorité  : Must                                             -->
<!-- Statut    : Testé                                           -->
<!-- Lié à     : REQ-SOL-019                                      -->
<!-- ============================================================ -->

Feature: Détection et application d'un XY-Wing
  En tant qu'utilisateur, je veux que l'assistant détecte un pivot bivalué voyant
  deux pinces partageant un chiffre commun Z afin d'éliminer Z de toute case
  voyant les deux pinces.

  Rule: The solver shall eliminate digit Z from all cells seeing both pincers

    @nominal
    Scenario: REQ-SOL-008-S01 : Le pivot {2,3} avec pinces {2,8} et {3,8} élimine 8 de L5C5
      Given pivot L1C1 {2,3}, pince1 L1C5 {2,8}, pince2 L5C1 {3,8}, cible L5C5 {8,7}
      When je cherche un indice xy_wing et je l'applique
      Then 8 est retiré de L5C5 et 7 est conservé

    @regression
    Scenario: REQ-SOL-008-S02 : Le texte de l'indice XY-Wing est inchangé par la factorisation avec l'XYZ-Wing
      Given le pivot L1C1 {2,3} avec pinces L1C5 {2,8} et L5C1 {3,8}
      When l'indice est produit
      Then le titre est "XY-Wing (2/3 -> 8)" et le texte "XY-Wing pivot L1C1 {2, 3} avec pinces L1C5 {2, 8} et L5C1 {3, 8} : éliminer 8 en L5C5."

<!-- ============================================================ -->
<!-- REQ-SOL-009 : X-Chain                                        -->
<!-- Catégorie : Solver                                           -->
<!-- Priorité  : Must                                             -->
<!-- Statut    : Testé                                           -->
<!-- ============================================================ -->

Feature: Détection et application d'une X-Chain
  En tant qu'utilisateur, je veux que l'assistant détecte une chaîne alternée
  de liens forts et faibles sur un même chiffre afin d'éliminer ce chiffre
  de toute case voyant les deux extrémités de la chaîne.

  Rule: The solver shall detect an alternating strong-weak chain and eliminate the digit from cells seeing both ends

    @nominal
    Scenario: REQ-SOL-009-S01 : La chaîne L3C3=L3C7-L7C7=L7C1 élimine 3 en L1C1, L2C1 et L9C3
      Given les liens forts sur le chiffre 3 : L3C3=L3C7 et L7C7=L7C1
      And le candidat 3 présent en L1C1, L2C1 et L9C3
      When je cherche un indice x_chain et je l'applique
      Then la chaîne expose 3 liens (STRONG, WEAK, STRONG)
      And 3 est retiré de L1C1, L2C1 et L9C3

<!-- ============================================================ -->
<!-- REQ-SOL-010 : Swordfish                                      -->
<!-- Catégorie : Solver                                           -->
<!-- Priorité  : Must                                             -->
<!-- Statut    : Testé                                           -->
<!-- Lié à     : REQ-SOL-018                                      -->
<!-- ============================================================ -->

Feature: Détection et application d'un Swordfish
  En tant qu'utilisateur, je veux que l'assistant détecte un motif Swordfish
  (3 lignes × 3 colonnes ou 3 colonnes × 3 lignes) afin d'éliminer le chiffre
  concerné des colonnes (ou lignes) couvertes.

  Rule: The solver shall eliminate the digit from all non-base cells in the covered columns or rows

    @nominal
    Scenario: REQ-SOL-010-S01 : Swordfish ligne sur le chiffre 5 élimine 5 en L2C5 et L9C2
      Given le chiffre 5 en L1(C2,C5), L4(C5,C8), L7(C2,C8) et en L2C5, L9C2
      When je cherche un indice swordfish et je l'applique
      Then 5 est retiré de L2C5 et L9C2 et conservé sur les 6 cases du motif

    @nominal
    Scenario: REQ-SOL-010-S02 : Swordfish colonne sur le chiffre 6 élimine 6 en L2C9 et L8C3
      Given le chiffre 6 en C1(L2,L5), C4(L5,L8), C7(L2,L8) et en L2C9, L8C3
      When je cherche un indice swordfish et je l'applique
      Then 6 est retiré de L2C9 et L8C3

    @regression
    Scenario: REQ-SOL-010-S03 : Le texte de l'indice Swordfish est inchangé par la factorisation avec l'X-Wing
      Given le Swordfish en lignes sur le chiffre 5 ci-dessus
      When l'indice est produit
      Then le texte est "Swordfish sur le chiffre 5 (lignes L1, L4, L7 / colonnes C2, C5, C8) : éliminer 5 en L9C2, L2C5."

<!-- ============================================================ -->
<!-- REQ-SOL-011 : Unique Rectangle Type 1                        -->
<!-- Catégorie : Solver                                           -->
<!-- Priorité  : Must                                             -->
<!-- Statut    : Testé                                           -->
<!-- ============================================================ -->

Feature: Détection et application d'un Unique Rectangle Type 1
  En tant qu'utilisateur, je veux que l'assistant détecte un rectangle sur deux blocs
  où trois coins sont bivalués et un coin a des candidats supplémentaires, afin
  d'éliminer la paire du coin extra.

  Rule: The solver shall eliminate the pair digits from the extra cell to avoid a deadly pattern

    @nominal
    Scenario: REQ-SOL-011-S01 : Trois coins {3,8} et un coin {3,8,5} → 3 et 8 retirés du coin extra
      Given L1C1, L1C4, L2C1 avec {3,8} et L2C4 avec {3,8,5}
      When je cherche un indice unique_rectangle et je l'applique
      Then L2C4 ne conserve que {5}

<!-- ============================================================ -->
<!-- REQ-SOL-012 : Unique Rectangle Type 2                        -->
<!-- Catégorie : Solver                                           -->
<!-- Priorité  : Must                                             -->
<!-- Statut    : Testé                                           -->
<!-- ============================================================ -->

Feature: Détection et application d'un Unique Rectangle Type 2
  En tant qu'utilisateur, je veux que l'assistant détecte un rectangle où deux coins
  diagonaux portent le même chiffre extra afin d'éliminer ce chiffre de leurs
  voisins communs.

  Rule: The solver shall eliminate the extra digit from all common peers of the two extra cells

    @nominal
    Scenario: REQ-SOL-012-S01 : Deux coins diagonaux {5,9,3} éliminent 3 de leurs voisins communs
      Given L1C1 et L2C4 avec {5,9,3}, L1C4 et L2C1 avec {5,9}, et L2C3 avec {3}
      When je cherche un indice unique_rectangle et je l'applique
      Then le hint est de type UR Type 2 et 3 est retiré de L2C3

<!-- ============================================================ -->
<!-- REQ-SOL-013 : Hidden Rectangle                               -->
<!-- Catégorie : Solver                                           -->
<!-- Priorité  : Must                                             -->
<!-- Statut    : Testé                                           -->
<!-- ============================================================ -->

Feature: Détection et application d'un Hidden Rectangle
  En tant qu'utilisateur, je veux que l'assistant détecte un rectangle caché avec
  liens conjugués afin d'éliminer un chiffre du coin "toit".

  Rule: The solver shall eliminate digit d from the roof cell when conjugate links form a hidden rectangle

    @nominal
    Scenario: REQ-SOL-013-S01 : Hidden Rectangle {4,9} → 4 éliminé du toit L1C1
      Given la paire {4,9} sur les 4 coins avec liens forts conjugués en place
      When je cherche un indice hidden_rectangle
      Then le hint élimine 4 en L1C1 et expose 4 liens forts

<!-- ============================================================ -->
<!-- REQ-SOL-014 : Évaluation complète (Touche magique)           -->
<!-- Catégorie : Solver                                           -->
<!-- Priorité  : Must                                             -->
<!-- Statut    : Testé                                           -->
<!-- ============================================================ -->

Feature: Évaluation complète de tous les chiffres jusqu'à convergence
  En tant qu'utilisateur, je veux lancer une évaluation automatique de tous les
  chiffres en boucle afin de remplir les candidats et poser les singles évidents
  en une seule action.

  Rule: The solver shall iterate over all digits until no change occurs in a full pass

    @nominal
    Scenario: REQ-SOL-014-S01 : L'évaluation converge en au moins 2 passes et pose les singles évidents
      Given une grille partiellement remplie
      When j'exécute run_full_evaluation
      Then au moins 2 passes sont effectuées et la seconde passe ne produit aucun changement

  Rule: The solver shall guard complex strategies behind the full evaluation gate

    @robustesse
    Scenario: REQ-SOL-014-S02 : Appeler naked_pair avant l'évaluation complète lève une PermissionError
      Given allow_complex=False
      When j'appelle find_by_strategy("naked_pair", ...)
      Then une PermissionError est levée

<!-- ============================================================ -->
<!-- REQ-SOL-015 : Graphe de liens forts et faibles               -->
<!-- Catégorie : Solver                                           -->
<!-- Priorité  : Must                                             -->
<!-- Statut    : Testé                                           -->
<!-- ============================================================ -->

Feature: Graphe de liens forts et faibles entre candidats
  En tant qu'assistant sudoku, je veux modéliser les liens conjugués entre candidats
  afin d'alimenter les techniques de chaînes (X-Chain, AIC).

  Rule: The graph shall return a strong link only when exactly two candidates exist in a house for a digit

    @nominal
    Scenario: REQ-SOL-015-S01 : Deux occurrences de 3 en ligne 1 → un seul lien fort
      Given le candidat 3 en L1C5 et L1C9 uniquement dans la ligne 1
      When je demande les liens forts pour le chiffre 3
      Then un unique lien fort STRONG relie L1C5 et L1C9

    @limite
    Scenario: REQ-SOL-015-S02 : Trois occurrences dans une maison → aucun lien fort
      Given le candidat 4 en L1C1, L1C5 et L1C9
      When je cherche le lien fort du chiffre 4 dans la ligne 1
      Then le résultat est None

  Rule: The graph shall return weak links from a node to all same-digit candidates in peer cells

    @nominal
    Scenario: REQ-SOL-015-S03 : Les liens faibles de (8@L1C5) couvrent L1C1 et L4C5
      Given le candidat 8 en L1C1, L1C5 et L4C5
      When je demande les liens faibles de (8@L1C5)
      Then les cibles sont {L1C1, L4C5}

    @limite
    Scenario: REQ-SOL-015-S04 : Nœud sans candidat → liste vide
      Given une grille sans aucun candidat
      When je demande les liens faibles de (5@L1C1)
      Then la liste retournée est vide

<!-- ============================================================ -->
<!-- REQ-SOL-016 : Oracle de validation par solution de référence -->
<!-- Catégorie : Solver                                           -->
<!-- Priorité  : Must                                             -->
<!-- Statut    : Testé                                           -->
<!-- Lié à     : REQ-UI-011, REQ-STO-003                          -->
<!-- ============================================================ -->

Feature: Solution de référence et validation des actions
  En tant qu'utilisateur, je veux que l'assistant connaisse la solution de la grille
  afin de savoir si mes actions et celles de l'assistant sont correctes.

  Rule: The solver shall compute the unique solution of a grid from its givens only, and report no solution when the grid has zero or several solutions

    @nominal
    Scenario: REQ-SOL-016-S01 : Grille96, 97 et 98 ont chacune une solution unique
      Given l'énoncé d'une grille du dossier data
      When la solution est calculée
      Then 81 valeurs sont retournées, respectant les 27 maisons et les cases données

    @limite
    Scenario: REQ-SOL-016-S02 : Grille à plusieurs solutions → pas de solution
      Given les 15 premiers chiffres donnés de Grille96
      When la solution est calculée
      Then aucune solution n'est retournée

    @robustesse
    Scenario: REQ-SOL-016-S03 : Deux mêmes chiffres donnés dans une ligne → pas de solution
      Given 1 en L1C1 et 1 en L1C9
      When la solution est calculée
      Then aucune solution n'est retournée, sans exploration de la grille

    @regression
    Scenario: REQ-SOL-016-S04 : Un chiffre faux posé par le joueur ne désactive pas l'oracle
      Given une partie chargée contenant un chiffre faux joué en plus de l'énoncé
      When l'oracle est initialisé
      Then l'oracle est actif et sa solution est celle de l'énoncé seul

  Rule: The oracle shall judge a placement wrong when the digit differs from the solution of the cell

    @nominal
    Scenario: REQ-SOL-016-S05 : Placement incorrect → erroné
      Given un oracle actif
      When je valide un chiffre différent de la solution en L1C1
      Then le verdict est erroné

    @limite
    Scenario: REQ-SOL-016-S06 : Oracle inactif → tout est jugé correct
      Given un oracle sans solution
      When je valide un placement quelconque
      Then le verdict est correct

  Rule: The oracle shall judge an elimination wrong when the eliminated digit is the solution of the cell

    @nominal
    Scenario: REQ-SOL-016-S07 : Éliminer le chiffre solution → erroné
      Given un oracle actif
      When je valide l'élimination du chiffre solution de L1C1
      Then le verdict est erroné

    @nominal
    Scenario: REQ-SOL-016-S08 : Éliminer un autre chiffre → correct
      Given un oracle actif
      When je valide l'élimination d'un chiffre différent de la solution de L1C1
      Then le verdict est correct

<!-- ============================================================ -->
<!-- REQ-SOL-017 : AIC (chaîne d'inférences alternées)            -->
<!-- Catégorie : Solver                                           -->
<!-- Priorité  : Should                                           -->
<!-- Statut    : Testé                                           -->
<!-- Lié à     : REQ-SOL-008, REQ-SOL-009, REQ-SOL-015, REQ-SOL-016, REQ-UI-010 -->
<!-- ============================================================ -->

Feature: Chaîne alternée de candidats avec changement de chiffre
  En tant qu'utilisateur, je veux un indice fondé sur une chaîne qui passe d'un chiffre à
  un autre afin de poursuivre quand les techniques plus simples ne trouvent plus rien.

  Rule: The solver shall propose only an alternating chain of 3 to 10 links that starts and ends with a strong link and never repeats a candidate

    @nominal
    Scenario: REQ-SOL-017-S01 : Position bloquée de Maestro-45 → AIC de 5 liens
      Given la position de Maestro-45 où les 13 autres techniques ne trouvent plus rien
      When je cherche un indice aic
      Then une chaîne de 5 liens alternés, forte à ses deux extrémités, est retournée

    @limite
    Scenario: REQ-SOL-017-S02 : Limite de 4 liens → aucun indice
      Given la même position et une longueur maximale de 4 liens
      When je cherche un indice aic
      Then aucun indice n'est retourné

    @limite
    Scenario: REQ-SOL-017-S03 : Grille sans candidats → aucun indice
      Given une grille sans aucun candidat
      When je cherche un indice aic
      Then aucun indice n'est retourné

  Rule: The solver shall link two digits of the same cell, strongly when the cell has exactly two candidates and weakly otherwise

    @nominal
    Scenario: REQ-SOL-017-S04 : Case à deux candidats → lien interne fort et faible
      Given L1C1 avec les seuls candidats 3 et 5
      When je demande les voisins de 3@L1C1
      Then 5@L1C1 est voisin fort et voisin faible

    @limite
    Scenario: REQ-SOL-017-S05 : Case à trois candidats → lien interne faible seulement
      Given L1C1 avec les candidats 3, 5 et 8
      When je demande les voisins forts de 3@L1C1
      Then aucun lien interne n'est fort

  Rule: The solver shall eliminate every candidate outside the chain that has a weak link with both ends

    @nominal
    Scenario: REQ-SOL-017-S06 : Extrémités de chiffres différents dans deux cases qui se voient
      Given la chaîne 6@L1C1 = 6@L1C7 - 6@L2C7 = 3@L2C7 - 3@L2C3 = 7@L2C3
      When l'indice est produit
      Then 7 est éliminé de L1C1

    @nominal
    Scenario: REQ-SOL-017-S07 : Extrémités de même chiffre
      Given 3@L3C3 = 3@L3C7 - 3@L7C7 = 3@L7C1
      When l'indice est produit
      Then 3 est éliminé de L1C1, L2C1 et L9C3

    @nominal
    Scenario: REQ-SOL-017-S08 : Extrémités dans une même case
      Given 1@L1C1 = 1@L1C5 - 2@L1C5 = 2@L1C1 et le candidat 3 en L1C1
      When l'indice est produit
      Then 3 est éliminé de L1C1

    @limite
    Scenario: REQ-SOL-017-S09 : Case des extrémités sans autre candidat → aucun indice
      Given L1C1 et L1C5 avec les seuls candidats 1 et 2
      When je cherche un indice aic
      Then aucun indice n'est retourné

  Rule: The solver shall never eliminate the solution digit of a cell

    @nominal
    Scenario: REQ-SOL-017-S10 : Vérification par l'oracle sur Grille96, 97, 98 et Maestro-45
      Given chaque position rencontrée pendant la résolution de ces quatre grilles
      When l'indice aic est produit
      Then aucune élimination ne retire le chiffre solution de sa case

  Rule: The solver shall propose the AIC only after the simpler techniques and only once the magic evaluation has run

    @nominal
    Scenario: REQ-SOL-017-S11 : Une technique plus simple passe avant l'AIC
      Given une position où une technique antérieure et l'AIC trouvent un indice
      When je demande le premier indice
      Then l'indice retourné est celui de la technique antérieure

    @robustesse
    Scenario: REQ-SOL-017-S12 : Recherche de l'AIC avant la Touche magique → PermissionError
      Given allow_complex=False
      When je cherche la stratégie aic
      Then une PermissionError est levée

<!-- ============================================================ -->
<!-- REQ-SOL-018 : X-Wing                                         -->
<!-- Catégorie : Solver                                           -->
<!-- Priorité  : Must                                             -->
<!-- Statut    : Testé                                           -->
<!-- Lié à     : REQ-SOL-010, REQ-SOL-009, REQ-SOL-020            -->
<!-- ============================================================ -->

Feature: Détection et application d'un X-Wing
  En tant qu'utilisateur, je veux que l'assistant détecte un motif X-Wing
  (2 lignes × 2 colonnes ou 2 colonnes × 2 lignes) afin d'éliminer le chiffre
  concerné des colonnes (ou lignes) couvertes.

  Rule: The solver shall eliminate the digit from all non-base cells of the two covered columns when it has exactly two positions in each of two rows, in the same two columns, and symmetrically for columns

    @nominal
    Scenario: REQ-SOL-018-S01 : X-Wing en lignes sur le chiffre 5 élimine 5 en L1C3 et L9C7
      Given le chiffre 5 en L2(C3,C7) et L6(C3,C7) et en L1C3, L9C7
      When je cherche un indice x_wing et je l'applique
      Then 5 est retiré de L1C3 et L9C7 et conservé sur les 4 cases du motif

    @nominal
    Scenario: REQ-SOL-018-S02 : X-Wing en colonnes sur le chiffre 4 élimine 4 en L1C5 et L5C9
      Given le chiffre 4 en C2(L1,L5) et C8(L1,L5) et en L1C5, L5C9
      When je cherche un indice x_wing et je l'applique
      Then 4 est retiré de L1C5 et L5C9

    @limite
    Scenario: REQ-SOL-018-S03 : Trois colonnes occupées par les deux lignes → pas d'X-Wing
      Given le chiffre 5 en L2(C3,C7) et L6(C3,C9)
      When je cherche un indice x_wing
      Then aucun indice n'est retourné

    @limite
    Scenario: REQ-SOL-018-S04 : Une ligne de base avec trois positions → pas d'X-Wing
      Given le chiffre 5 en L2(C3,C7,C9), L6(C3,C7) et en L1C3
      When je cherche un indice x_wing
      Then aucun indice n'est retourné

    @limite
    Scenario: REQ-SOL-018-S05 : Motif sans case à éliminer → aucun indice
      Given le chiffre 5 seulement en L2(C3,C7) et L6(C3,C7)
      When je cherche un indice x_wing
      Then aucun indice n'est retourné

  Rule: The solver shall explain the pattern with the rows, the columns and the eliminated cells

    @nominal
    Scenario: REQ-SOL-018-S06 : Texte de l'indice
      Given l'X-Wing en lignes sur le chiffre 5 ci-dessus
      When l'indice est produit
      Then le titre est "X-Wing (5)" et le texte "X-Wing sur le chiffre 5 (lignes L2, L6 / colonnes C3, C7) : éliminer 5 en L1C3, L9C7."

  Rule: The solver shall propose the X-Wing before XY-Wing and X-Chain and only once the magic evaluation has run

    @nominal
    Scenario: REQ-SOL-018-S07 : Rang dans le moteur
      Given la liste des techniques du moteur
      When je lis l'ordre des techniques
      Then x_wing précède xy_wing et x_chain

    @robustesse
    Scenario: REQ-SOL-018-S08 : Recherche de l'X-Wing avant la Touche magique → PermissionError
      Given allow_complex=False
      When je cherche la stratégie x_wing
      Then une PermissionError est levée

    @nominal @ui
    Scenario: REQ-SOL-018-S09 : X-Wing proposé dans le menu des techniques avancées
      Given les techniques avancées débloquées et un X-Wing en lignes sur le chiffre 5
      When je choisis X-Wing, je cherche puis je valide le coup
      Then 2 pastilles d'élimination sont tracées, aucun lien n'est dessiné, et 5 est retiré en une seule entrée annulable

  Rule: The solver shall never eliminate the solution digit of a cell

    @nominal
    Scenario: REQ-SOL-018-S10 : Vérification par l'oracle sur Grille96, 97, 98 et Maestro-45
      Given chaque position rencontrée pendant la résolution de ces quatre grilles
      When un indice x_wing ou swordfish est produit
      Then aucune élimination ne retire le chiffre solution de sa case

<!-- ============================================================ -->
<!-- REQ-SOL-019 : XYZ-Wing                                       -->
<!-- Catégorie : Solver                                           -->
<!-- Priorité  : Must                                             -->
<!-- Statut    : Testé                                           -->
<!-- Lié à     : REQ-SOL-008, REQ-UI-010                          -->
<!-- ============================================================ -->

Feature: Détection et application d'un XYZ-Wing
  En tant qu'utilisateur, je veux que l'assistant détecte un pivot à trois candidats
  {X,Y,Z} voyant deux pinces {X,Z} et {Y,Z} afin d'éliminer Z de toute case voyant à
  la fois le pivot et les deux pinces.

  Rule: The solver shall eliminate digit Z from all cells seeing the pivot and both pincers

    @nominal
    Scenario: REQ-SOL-019-S01 : Le pivot {1,2,3} avec pinces {1,3} et {2,3} élimine 3 de L5C4 et L5C6
      Given pivot L5C5 {1,2,3}, pince L5C1 {1,3}, pince L6C4 {2,3}, cibles L5C4 et L5C6 contenant 3
      When je cherche un indice xyz_wing et je l'applique
      Then 3 est retiré de L5C4 et L5C6 et conservé sur le pivot et les deux pinces

    @limite
    Scenario: REQ-SOL-019-S02 : Une case qui voit les deux pinces mais pas le pivot n'est pas touchée
      Given le même motif et le candidat 3 en L6C1, qui voit L5C1 et L6C4 mais pas L5C5
      When je cherche un indice xyz_wing et je l'applique
      Then 3 reste candidat en L6C1

    @limite
    Scenario: REQ-SOL-019-S03 : Pivot à deux candidats → pas d'XYZ-Wing
      Given pivot L5C5 {1,2}, pince L5C1 {1,3}, pince L6C4 {2,3} et une cible contenant 3
      When je cherche un indice xyz_wing
      Then aucun indice n'est retourné

    @limite
    Scenario: REQ-SOL-019-S04 : Pinces dont le chiffre commun n'est pas dans le pivot → pas d'XYZ-Wing
      Given pivot L5C5 {1,2,3}, pince L5C1 {1,4}, pince L6C4 {2,4} et une cible contenant 4
      When je cherche un indice xyz_wing
      Then aucun indice n'est retourné

    @limite
    Scenario: REQ-SOL-019-S05 : Motif sans case à éliminer → aucun indice
      Given pivot L5C5 {1,2,3}, pince L5C1 {1,3} et pince L6C4 {2,3} sans autre candidat 3 commun
      When je cherche un indice xyz_wing
      Then aucun indice n'est retourné

    @limite
    Scenario: REQ-SOL-019-S06 : Filtre de chiffre différent du chiffre éliminé → aucun indice
      Given le motif du premier scénario et le chiffre 7 demandé
      When je cherche un indice xyz_wing
      Then aucun indice n'est retourné

  Rule: The solver shall explain the pivot, the pincers and the eliminated cells

    @nominal
    Scenario: REQ-SOL-019-S07 : Texte de l'indice
      Given le motif du premier scénario
      When l'indice est produit
      Then le titre est "XYZ-Wing (1/2/3)" et le texte "XYZ-Wing pivot L5C5 {1, 2, 3} avec pinces L5C1 {1, 3} et L6C4 {2, 3} : éliminer 3 en L5C4, L5C6."

  Rule: The solver shall propose the XYZ-Wing right after the XY-Wing and only once the magic evaluation has run

    @nominal
    Scenario: REQ-SOL-019-S08 : Rang dans le moteur
      Given la liste des techniques du moteur
      When je lis l'ordre des techniques
      Then xy_wing précède xyz_wing et xyz_wing précède x_chain

    @robustesse
    Scenario: REQ-SOL-019-S09 : Recherche de l'XYZ-Wing avant la Touche magique → PermissionError
      Given allow_complex=False
      When je cherche la stratégie xyz_wing
      Then une PermissionError est levée

    @nominal @ui
    Scenario: REQ-SOL-019-S10 : XYZ-Wing proposé dans le menu des techniques avancées
      Given les techniques avancées débloquées et le motif du premier scénario
      When je choisis XYZ-Wing, je cherche puis je valide le coup
      Then 2 pastilles d'élimination sont tracées, aucun lien n'est dessiné, et 3 est retiré en une seule entrée annulable

  Rule: The solver shall solve Giga-101 without the AIC once the XYZ-Wing is available

    @nominal
    Scenario: REQ-SOL-019-S11 : Giga-101 se résout avec XYZ-Wing mais pas sans lui
      Given Giga-101 et un moteur sans AIC
      When le moteur résout la grille avec puis sans xyz_wing
      Then la grille est complète sans erreur avec xyz_wing, et reste incomplète sans lui

  Rule: The solver shall never eliminate the solution digit of a cell

    @nominal
    Scenario: REQ-SOL-019-S12 : Vérification par l'oracle sur Grille96, 97, 98, Maestro-45 et Giga-101
      Given chaque position rencontrée pendant la résolution de ces cinq grilles
      When un indice xyz_wing est produit
      Then aucune élimination ne retire le chiffre solution de sa case

<!-- ============================================================ -->
<!-- REQ-SOL-020 : Sashimi X-Wing                                 -->
<!-- Catégorie : Solver                                           -->
<!-- Priorité  : Should                                           -->
<!-- Statut    : Testé                                           -->
<!-- Lié à     : REQ-SOL-018, REQ-SOL-010                         -->
<!-- ============================================================ -->

Feature: Détection et application d'un Sashimi X-Wing
  En tant qu'utilisateur, je veux que l'assistant détecte un X-Wing dont un coin manque
  et que des ailerons complètent, afin d'éliminer le chiffre des cases des colonnes (ou
  lignes) de couverture qui voient tous les ailerons.

  Rule: The solver shall eliminate the digit from every cell of the two cover columns, outside the base rows, that sees all the fins, when one base row has the digit in exactly the two cover columns and the other has it in only one of them plus fins located in the box of the missing corner

    @nominal
    Scenario: REQ-SOL-020-S01 : Sashimi en lignes sur le chiffre 5 élimine 5 en L4C7 et L5C7
      Given le chiffre 5 en L2(C3,C7), en L6C3 et L6C8 (aileron), en L4C7, L5C7 et en L8C3
      When je cherche un indice sashimi_x_wing et je l'applique
      Then 5 est retiré de L4C7 et L5C7 et conservé sur les cases du motif

    @nominal
    Scenario: REQ-SOL-020-S02 : Sashimi en colonnes sur le chiffre 4 élimine 4 en L7C4 et L7C5
      Given le chiffre 4 en C2(L3,L7), en L3C6 et L8C6 (aileron), en L7C4, L7C5 et en L3C8
      When je cherche un indice sashimi_x_wing et je l'applique
      Then 4 est retiré de L7C4 et L7C5

    @limite
    Scenario: REQ-SOL-020-S03 : Le même motif peut se lire en lignes puis en colonnes
      Given le chiffre 5 en L2(C3,C7), L6C3, L6C8, L4C7 et L5C7, sans L8C3
      When je cherche un indice sashimi_x_wing
      Then l'indice proposé est la lecture en lignes, qui élimine 5 en L4C7 et L5C7, et la lecture en colonnes (C3 complète, ailerons L4C7 et L5C7) est elle aussi valable : elle élimine 5 en L6C8

    @limite
    Scenario: REQ-SOL-020-S04 : Une case de la colonne de couverture hors de la boîte des ailerons n'est pas touchée
      Given le motif en lignes ci-dessus et le candidat 5 en L9C7 et L4C3
      When je cherche un indice sashimi_x_wing et je l'applique
      Then 5 reste candidat en L9C7 et L4C3

    @limite
    Scenario: REQ-SOL-020-S05 : Les quatre coins présents → pas de Sashimi X-Wing
      Given le motif en lignes et le candidat 5 en L6C7 (le coin manquant)
      When je cherche un indice sashimi_x_wing
      Then aucun indice n'est retourné

    @limite
    Scenario: REQ-SOL-020-S06 : Ailerons dans deux boîtes différentes → pas de Sashimi X-Wing
      Given le motif en lignes et un deuxième aileron en L6C1
      When je cherche un indice sashimi_x_wing
      Then aucun indice n'est retourné

    @limite
    Scenario: REQ-SOL-020-S07 : Aucun aileron → pas de Sashimi X-Wing
      Given le chiffre 5 en L2(C3,C7), en L6C3 et en L4C7, L5C7
      When je cherche un indice sashimi_x_wing
      Then aucun indice n'est retourné

    @limite
    Scenario: REQ-SOL-020-S08 : Aileron hors de la boîte du coin manquant → pas de Sashimi X-Wing
      Given le chiffre 5 en L2(C3,C7), en L6C3 et en L6C1 (aileron dans la boîte du coin présent)
      When je cherche un indice sashimi_x_wing
      Then aucun indice n'est retourné

    @limite
    Scenario: REQ-SOL-020-S09 : Filtre de chiffre différent du chiffre éliminé → aucun indice
      Given le motif en lignes et le chiffre 7 demandé
      When je cherche un indice sashimi_x_wing
      Then aucun indice n'est retourné

  Rule: The solver shall explain the pattern with the rows, the columns, the fins and the eliminated cells

    @nominal
    Scenario: REQ-SOL-020-S10 : Texte de l'indice
      Given le Sashimi en lignes sur le chiffre 5 ci-dessus
      When l'indice est produit
      Then le titre est "Sashimi X-Wing (5)" et le texte "Sashimi X-Wing sur le chiffre 5 (lignes L2, L6 / colonnes C3, C7 / aileron L6C8) : éliminer 5 en L4C7, L5C7."

  Rule: The solver shall propose the Sashimi X-Wing after the Swordfish and before the Unique Rectangle, and only once the magic evaluation has run

    @nominal
    Scenario: REQ-SOL-020-S11 : Rang dans le moteur
      Given la liste des techniques du moteur
      When je lis l'ordre des techniques
      Then swordfish précède sashimi_x_wing et sashimi_x_wing précède unique_rectangle

    @robustesse
    Scenario: REQ-SOL-020-S12 : Recherche du Sashimi X-Wing avant la Touche magique → PermissionError
      Given allow_complex=False
      When je cherche la stratégie sashimi_x_wing
      Then une PermissionError est levée

    @nominal @ui
    Scenario: REQ-SOL-020-S13 : Sashimi X-Wing proposé dans le menu des techniques avancées
      Given les techniques avancées débloquées et le motif en lignes ci-dessus
      When je choisis Sashimi X-Wing, je cherche puis je valide le coup
      Then 2 pastilles d'élimination sont tracées, aucun lien n'est dessiné, et 5 est retiré en une seule entrée annulable

  Rule: The solver shall never eliminate the solution digit of a cell

    @nominal
    Scenario: REQ-SOL-020-S14 : Vérification par l'oracle sur les grilles de data
      Given chaque position rencontrée pendant la résolution de Grille96, 97, 98, Maestro-45, Maestro-71, Maestro-78, Giga-99 et Giga-101
      When un indice sashimi_x_wing est produit
      Then aucune élimination ne retire le chiffre solution de sa case

<!-- ============================================================ -->
<!-- REQ-SOL-021 : BUG+1 (danse des espions)                      -->
<!-- Catégorie : Solver                                           -->
<!-- Priorité  : Should                                           -->
<!-- Statut    : Testé                                           -->
<!-- Lié à     : REQ-SOL-011, REQ-SOL-013, REQ-SOL-016            -->
<!-- ============================================================ -->

Feature: Détection et application d'un BUG+1
  En tant qu'utilisateur, je veux que l'assistant détecte une grille où toutes les cases non
  résolues n'ont que deux candidats, sauf une qui en a trois, afin de poser le chiffre qui
  évite une grille à plusieurs solutions. Comme les autres techniques d'unicité, elle suppose
  que la grille a une solution unique, ce que l'assistant ne vérifie pas.

  Rule: The solver shall place digit d in the only three-candidate cell when every other unsolved cell has exactly two candidates and removing d from it would leave every unsolved digit of every house with exactly two candidates

    @nominal
    Scenario: REQ-SOL-021-S01 : Position réelle de Giga-101 → poser 5 en L3C7
      Given une position de Giga-101 où toutes les cases non résolues sont bivaluées sauf L3C7 qui a trois candidats
      When je cherche un indice bug_plus_one
      Then l'indice pose 5 en L3C7

    @nominal
    Scenario: REQ-SOL-021-S02 : Positions réelles de Maestro-45 et de Maestro-71
      Given une position de Maestro-45 puis une de Maestro-71 de cette forme
      When je cherche un indice bug_plus_one
      Then l'indice pose 3 en L8C1 pour Maestro-45 et 9 en L4C8 pour Maestro-71

    @nominal
    Scenario: REQ-SOL-021-S03 : Motif minimal construit sur un rectangle mortel
      Given une grille résolue dont quatre cases en rectangle sur deux boîtes sont vides avec les candidats a et b, l'une d'elles ayant un candidat c en plus
      When je cherche un indice bug_plus_one
      Then l'indice pose c dans la case à trois candidats

    @limite
    Scenario: REQ-SOL-021-S04 : Deux cases à trois candidats → aucun indice
      Given le motif minimal et une deuxième case à trois candidats
      When je cherche un indice bug_plus_one
      Then aucun indice n'est retourné

    @limite
    Scenario: REQ-SOL-021-S05 : Une case à quatre candidats → aucun indice
      Given le motif minimal dont la case supplémentaire a quatre candidats
      When je cherche un indice bug_plus_one
      Then aucun indice n'est retourné

    @limite
    Scenario: REQ-SOL-021-S06 : Toutes les cases bivaluées, sans case à trois candidats → aucun indice
      Given le motif minimal sans le candidat supplémentaire
      When je cherche un indice bug_plus_one
      Then aucun indice n'est retourné

    @limite
    Scenario: REQ-SOL-021-S07 : Bonne forme mais comptes de candidats incorrects → aucun indice
      Given une position réelle de Maestro-71 où une seule case a trois candidats et toutes les autres deux, sans que le retrait d'un chiffre donne un BUG
      When je cherche un indice bug_plus_one
      Then aucun indice n'est retourné

    @limite
    Scenario: REQ-SOL-021-S08 : Grille complète → aucun indice
      Given une grille sans case vide
      When je cherche un indice bug_plus_one
      Then aucun indice n'est retourné

    @limite
    Scenario: REQ-SOL-021-S09 : Filtre de chiffre différent du chiffre posé → aucun indice
      Given le motif minimal et un chiffre demandé différent de c
      When je cherche un indice bug_plus_one
      Then aucun indice n'est retourné

  Rule: The solver shall present the BUG+1 as a placement hint explained by the uniqueness of the solution

    @nominal
    Scenario: REQ-SOL-021-S10 : Contenu de l'indice
      Given le BUG+1 de Giga-101
      When l'indice est produit
      Then il contient une pose (5 en L3C7), aucune élimination ni lien, la case L3C7 est mise en évidence et le texte rappelle que la grille aurait plusieurs solutions sans ce chiffre

    @nominal
    Scenario: REQ-SOL-021-S11 : Appliquer l'indice pose le chiffre
      Given le BUG+1 de Giga-101
      When j'applique l'indice
      Then 5 est posé en L3C7 et la case n'est plus vide

  Rule: The solver shall propose the BUG+1 after the Hidden Rectangle and before the AIC, and only once the magic evaluation has run

    @nominal
    Scenario: REQ-SOL-021-S12 : Rang dans le moteur
      Given la liste des techniques du moteur
      When je lis l'ordre des techniques
      Then hidden_rectangle précède bug_plus_one et bug_plus_one précède aic

    @robustesse
    Scenario: REQ-SOL-021-S13 : Recherche du BUG+1 avant la Touche magique → PermissionError
      Given allow_complex=False
      When je cherche la stratégie bug_plus_one
      Then une PermissionError est levée

    @nominal @ui
    Scenario: REQ-SOL-021-S14 : BUG+1 proposé dans le menu des techniques avancées
      Given les techniques avancées débloquées et le motif minimal
      When je choisis BUG+1, je cherche puis je valide le coup
      Then la case est mise en évidence, c est posé en une seule entrée annulable et Annuler le retire

  Rule: The solver shall never place a digit different from the solution of the cell

    @nominal
    Scenario: REQ-SOL-021-S15 : Vérification par l'oracle sur les grilles de data
      Given chaque position rencontrée pendant la résolution de Grille96, 97, 98, Maestro-45, Maestro-71, Maestro-78, Giga-99 et Giga-101
      When un indice bug_plus_one est produit
      Then le chiffre posé est le chiffre solution de la case

---

## 3. UI

<!-- ============================================================ -->
<!-- REQ-UI-001 : Saisie d'une nouvelle grille                    -->
<!-- Catégorie : UI                                               -->
<!-- Priorité  : Must                                             -->
<!-- Statut    : Testé                                           -->
<!-- ============================================================ -->

Feature: Saisie et validation d'une nouvelle grille (mode setup)
  En tant qu'utilisateur, je veux saisir les chiffres de l'énoncé case par case
  et valider la grille afin de démarrer une partie.

  Rule: The UI shall allow entering given digits cell by cell and lock them on validation

    @nominal @ui
    Scenario: REQ-UI-001-S01 : Saisir 5 en L1C1 puis valider → L1C1 est donnée et non modifiable
      Given le mode setup actif
      When je tape "5" sur L1C1 puis clique "Valider la grille"
      Then L1C1 vaut 5 avec given=True et l'historique est vierge

    @limite @ui
    Scenario: REQ-UI-001-S02 : BackSpace en mode setup efface la valeur d'une case
      Given le mode setup actif avec 3 en L2C3
      When j'appuie sur BackSpace
      Then L2C3 vaut None

<!-- ============================================================ -->
<!-- REQ-UI-002 : Navigation clavier                              -->
<!-- Catégorie : UI                                               -->
<!-- Priorité  : Must                                             -->
<!-- Statut    : Testé                                           -->
<!-- ============================================================ -->

Feature: Navigation au clavier dans la grille
  En tant qu'utilisateur, je veux naviguer case par case avec les touches fléchées
  afin de saisir rapidement une grille ou des annotations.

  Rule: The UI shall move selection with arrow keys and wrap around grid boundaries

    @nominal @ui
    Scenario: REQ-UI-002-S01 : Les touches fléchées déplacent la sélection
      Given L1C1 sélectionné
      When j'appuie sur "Up" (rebouclage) puis "Right"
      Then la case sélectionnée est L9C2

<!-- ============================================================ -->
<!-- REQ-UI-003 : Mode annotation et mode chiffre                 -->
<!-- Catégorie : UI                                               -->
<!-- Priorité  : Must                                             -->
<!-- Statut    : Testé                                           -->
<!-- ============================================================ -->

Feature: Basculement entre mode annotation (crayon) et mode chiffre
  En tant qu'utilisateur, je veux alterner entre la saisie de candidats et la pose
  de valeurs définitives afin de jouer à mon rythme.

  Rule: The UI shall add a candidate in note mode and set a value in digit mode

    @nominal @ui
    Scenario: REQ-UI-003-S01 : Mode annotation — taper 7 ajoute le candidat 7
      Given le mode annotation actif et L1C1 vide
      When je tape "7"
      Then 7 est présent dans les candidats de L1C1 et aucune valeur n'est posée

    @nominal @ui
    Scenario: REQ-UI-003-S02 : Mode chiffre — taper 4 pose la valeur 4
      Given le mode chiffre actif et L3C3 vide
      When je tape "4"
      Then L3C3 vaut 4, given=False et l'historique contient 1 entrée

    @robustesse @ui
    Scenario: REQ-UI-003-S03 : Une case donnée ne peut pas être écrasée en mode chiffre
      Given L1C1 donnée avec la valeur 5
      When je tape "9" en mode chiffre
      Then L1C1 reste à 5

  Rule: The UI shall let the player put back by hand a candidate he removed, while the automatic filling of candidates shall not restore it

    @regression @ui
    Scenario: REQ-UI-003-S04 : Retirer puis retaper le même chiffre remet le candidat (grille-bug-annotation)
      Given une grille après la Touche magique, le mode annotation actif et une case avec plusieurs candidats
      When je tape deux fois le même chiffre candidat sur cette case
      Then le candidat est retiré puis remis, sans passer par Annuler, et l'historique compte 2 entrées de plus

    @regression
    Scenario: REQ-UI-003-S05 : Annuler après la remise retire de nouveau le candidat
      Given un candidat retiré puis remis à la main
      When j'exécute Undo
      Then le candidat est de nouveau retiré

    @limite
    Scenario: REQ-UI-003-S06 : Un chiffre déjà posé dans une maison de la case ne peut pas être remis
      Given 9 posé en L1C1 et 9 retiré de L1C7
      When je tente de remettre 9 en L1C7
      Then le candidat n'est pas ajouté et l'historique n'enregistre rien

    @nominal
    Scenario: REQ-UI-003-S07 : Le remplissage automatique ne remet pas un candidat retiré à la main
      Given 9 retiré à la main de L1C7
      When le remplissage automatique des candidats 9 s'exécute
      Then 9 reste absent de L1C7 et apparaît dans les autres cases vides

<!-- ============================================================ -->
<!-- REQ-UI-004 : Clic souris                                     -->
<!-- Catégorie : UI                                               -->
<!-- Priorité  : Must                                             -->
<!-- Statut    : Testé                                           -->
<!-- ============================================================ -->

Feature: Sélection d'une case par clic souris
  En tant qu'utilisateur, je veux cliquer sur une case pour la sélectionner
  afin d'y saisir une valeur ou un candidat.

  Rule: The UI shall select the clicked cell based on canvas coordinates

    @nominal @ui
    Scenario: REQ-UI-004-S01 : Cliquer au centre de L2C3 sélectionne L2C3
      Given la grille affichée (CELL_SIZE=68, MARGIN=16)
      When je clique au centre de la case row=1, col=2
      Then selected == L2C3

<!-- ============================================================ -->
<!-- REQ-UI-005 : Undo et Redo                                    -->
<!-- Catégorie : UI                                               -->
<!-- Priorité  : Must                                             -->
<!-- Statut    : Testé                                           -->
<!-- Lié à     : REQ-DOM-003                                      -->
<!-- ============================================================ -->

Feature: Annulation et rétablissement des actions (Undo/Redo)
  En tant qu'utilisateur, je veux annuler et rétablir mes actions afin de corriger
  une erreur sans perdre mon travail.

  Rule: The UI shall undo and redo actions through history stack

    @nominal @ui
    Scenario: REQ-UI-005-S01 : Poser 9 puis Undo remet None, Redo repose 9
      Given la valeur 9 posée en L1C1
      When j'appelle undo_action puis redo_action
      Then la valeur est None après Undo et 9 après Redo

  Rule: The history stack shall clear the redo stack after a new command

    @nominal
    Scenario: REQ-UI-005-S02 : Une nouvelle commande après Undo vide la pile Redo
      Given L1C1 reçoit 3 puis Undo ramène None
      When je pose 5 en L1C1
      Then la pile Redo est vide et L1C1 vaut 5

<!-- ============================================================ -->
<!-- REQ-UI-006 : Réinitialisation à l'énoncé                     -->
<!-- Catégorie : UI                                               -->
<!-- Priorité  : Must                                             -->
<!-- Statut    : Testé                                           -->
<!-- ============================================================ -->

Feature: Réinitialisation de la grille à l'énoncé initial
  En tant qu'utilisateur, je veux réinitialiser la grille à son état initial
  afin de repartir de zéro sans ressaisir l'énoncé.

  Rule: The UI shall restore only given cells and erase all player moves

    @nominal @ui
    Scenario: REQ-UI-006-S01 : reset_game conserve les donnés et efface les coups joués
      Given L1C1 donné (8) et L1C2 posé par le joueur (3)
      When j'appelle reset_game
      Then L1C1 vaut 8 (given) et L1C2 vaut None

<!-- ============================================================ -->
<!-- REQ-UI-007 : Tableau de suivi des chiffres                   -->
<!-- Catégorie : UI                                               -->
<!-- Priorité  : Should                                           -->
<!-- Statut    : Testé                                           -->
<!-- ============================================================ -->

Feature: Tableau de suivi de l'avancement par chiffre
  En tant qu'utilisateur, je veux voir pour chaque chiffre combien de fois il est
  posé et son état d'évaluation afin de savoir où concentrer mon effort.

  Rule: The UI shall display a count and a status symbol per digit

    @nominal @ui
    Scenario: REQ-UI-007-S01 : Chiffre complété → rond vert, chiffre évalué → croix orange, chiffre vierge → rond rouge
      Given le chiffre 1 posé 9 fois, le chiffre 2 évalué (candidats présents), le chiffre 3 vierge
      When la grille est affichée
      Then le chiffre 1 affiche un rond vert, le chiffre 2 une croix orange, le chiffre 3 un rond rouge

<!-- ============================================================ -->
<!-- REQ-UI-008 : Visualisation des liens forts                   -->
<!-- Catégorie : UI                                               -->
<!-- Priorité  : Should                                           -->
<!-- Statut    : Testé                                           -->
<!-- ============================================================ -->

Feature: Visualisation des liens forts sur la grille
  En tant qu'utilisateur, je veux afficher ou masquer les liens forts filtrés par
  chiffre et/ou par maison afin d'analyser visuellement les chaînes potentielles.

  Rule: The UI shall draw strong links as solid red lines with rings, and weak links as blue dashed lines

    @nominal @ui
    Scenario: REQ-UI-008-S01 : Liens forts désactivés par défaut, activés par bascule
      Given un lien fort actif sur le chiffre 3 en ligne 1
      When j'ouvre la fenêtre
      Then aucun élément strong_link n'est tracé
      When j'active les liens forts
      Then chaque extrémité est tracée comme un anneau creux

    @nominal @ui
    Scenario: REQ-UI-008-S02 : Filtrage par chiffre n'affiche que les liens du chiffre sélectionné
      Given les chiffres 3 et 6 avec des liens forts
      When je filtre sur le chiffre 3
      Then seul le lien du chiffre 3 est visible

<!-- ============================================================ -->
<!-- REQ-UI-009 : Touche magique                                  -->
<!-- Catégorie : UI                                               -->
<!-- Priorité  : Must                                             -->
<!-- Statut    : Testé                                           -->
<!-- Lié à     : REQ-SOL-014                                      -->
<!-- ============================================================ -->

Feature: Touche magique — évaluation complète et déblocage des techniques avancées
  En tant qu'utilisateur, je veux lancer l'évaluation complète en un clic afin
  de remplir tous les candidats et débloquer les techniques avancées.

  Rule: The UI shall unlock advanced strategies permanently after one full evaluation

    @nominal @ui
    Scenario: REQ-UI-009-S01 : La touche magique débloque Naked Single et le menu des techniques
      Given une grille vierge
      When je clique "Touche magique"
      Then le bouton Naked Single et le menu des techniques avancées passent en état NORMAL

    @robustesse @ui
    Scenario: REQ-UI-009-S02 : Évaluer les chiffres un par un ne débloque pas les techniques avancées
      Given les chiffres 1 à 9 évalués individuellement via le tableau de suivi
      When je vérifie l'état du menu des techniques avancées
      Then il reste désactivé

<!-- ============================================================ -->
<!-- REQ-UI-010 : Visualisation des indices de stratégie          -->
<!-- Catégorie : UI                                               -->
<!-- Priorité  : Must                                             -->
<!-- Statut    : Testé                                           -->
<!-- ============================================================ -->

Feature: Affichage et application d'un indice de stratégie
  En tant qu'utilisateur, je veux que l'assistant surligne les cases concernées par
  un indice et me propose de l'appliquer afin de progresser pas à pas.

  Rule: The UI shall highlight focus cells in yellow and target cells in green for the current hint

    @nominal @ui
    Scenario: REQ-UI-010-S01 : Une X-Chain affiche des liens forts rouges et un lien faible bleu pointillé
      Given une X-Chain détectée sur le chiffre 3
      When l'indice est affiché
      Then 2 lignes rouges pleines, 1 ligne bleue pointillée et 3 pastilles d'élimination sont tracées

    @nominal @ui
    Scenario: REQ-UI-010-S02 : Une AIC trace aussi les liens à l'intérieur d'une case
      Given l'AIC 6@L1C1 = 6@L1C7 - 6@L2C7 = 3@L2C7 - 3@L2C3 = 7@L2C3
      When l'indice est affiché
      Then 3 traits forts dont 2 internes à une case, 2 traits faibles et 1 pastille d'élimination sont tracés

<!-- ============================================================ -->
<!-- REQ-UI-011 : Modes de validation IMMÉDIAT et DIFFÉRÉ         -->
<!-- Catégorie : UI                                               -->
<!-- Priorité  : Must                                             -->
<!-- Statut    : Implémenté                                       -->
<!-- Lié à     : REQ-SOL-016                                      -->
<!-- ============================================================ -->

Feature: Signalement des erreurs du joueur
  En tant qu'utilisateur, je veux voir mes erreurs en direct ou les demander quand je
  suis bloqué afin de choisir mon niveau d'aide.

  Rule: The UI shall enable the validation controls only when the oracle is active, starting in deferred mode

    @nominal @ui
    Scenario: REQ-UI-011-S01 : Grille valide validée ou chargée → contrôles actifs en mode DIFFÉRÉ
      Given une grille à solution unique
      When je valide la grille ou je charge une partie
      Then le bouton de validation est actif et affiche DIFFÉRÉ

    @limite @ui
    Scenario: REQ-UI-011-S02 : Grille vide ou ambiguë → contrôles désactivés
      Given une grille sans solution unique
      When l'oracle est initialisé
      Then le bouton de validation et le bouton "Où est mon erreur ?" sont désactivés

  Rule: The UI shall let the player switch between immediate and deferred mode at any time

    @nominal @ui
    Scenario: REQ-UI-011-S03 : Le bouton alterne DIFFÉRÉ et IMMÉDIAT
      Given le mode DIFFÉRÉ
      When je clique deux fois sur le bouton de validation
      Then le mode passe à IMMÉDIAT puis revient à DIFFÉRÉ

  Rule: The UI shall display every wrong placed digit in red on a red background in immediate mode, including errors already present when switching

    @nominal @ui
    Scenario: REQ-UI-011-S04 : Chiffre faux posé en mode IMMÉDIAT → case rouge
      Given le mode IMMÉDIAT
      When je pose un chiffre différent de la solution
      Then la case est affichée sur fond rouge clair et le chiffre en rouge foncé

    @nominal @ui
    Scenario: REQ-UI-011-S05 : Bascule vers IMMÉDIAT avec une erreur en place → signalée
      Given le mode DIFFÉRÉ et un chiffre faux en place
      When je passe en mode IMMÉDIAT
      Then la case erronée est affichée sur fond rouge clair

    @nominal @ui
    Scenario: REQ-UI-011-S06 : Passage en mode DIFFÉRÉ → plus de rouge
      Given le mode IMMÉDIAT et une case erronée
      When je passe en mode DIFFÉRÉ
      Then aucune case n'est affichée en rouge

    @limite @ui
    Scenario: REQ-UI-011-S07 : Les chiffres de l'énoncé et les candidats ne sont jamais signalés
      Given le mode IMMÉDIAT
      When la grille est redessinée
      Then seuls les chiffres joués faux sont en rouge

  Rule: The UI shall locate the first error on request in either mode

    @nominal @ui
    Scenario: REQ-UI-011-S08 : "Où est mon erreur ?" sélectionne la première erreur
      Given une erreur posée par le joueur
      When je clique sur "Où est mon erreur ?"
      Then la case est sélectionnée et le message donne le chiffre posé et le chiffre attendu

    @limite @ui
    Scenario: REQ-UI-011-S09 : Erreur absente du journal (action groupée ou partie sans historique) → trouvée quand même
      Given un chiffre faux sans entrée correspondante dans le journal
      When je clique sur "Où est mon erreur ?"
      Then la première case erronée par ordre de grille est sélectionnée

    @limite @ui
    Scenario: REQ-UI-011-S10 : Aucune erreur → message dédié
      Given aucune erreur dans la partie
      When je clique sur "Où est mon erreur ?"
      Then le message indique qu'aucune erreur n'est détectée

    @limite @ui
    Scenario: REQ-UI-011-S11 : Élimination fautive → message sans sélection
      Given un candidat solution retiré d'une case par le joueur
      When je clique sur "Où est mon erreur ?"
      Then le message indique le candidat et la case, sans changer la sélection

---

## 4. Storage

<!-- ============================================================ -->
<!-- REQ-STO-001 : Sauvegarde et chargement d'une partie          -->
<!-- Catégorie : Storage                                           -->
<!-- Priorité  : Must                                             -->
<!-- Statut    : Testé                                           -->
<!-- ============================================================ -->

Feature: Sauvegarde et restauration complète d'une partie en JSON
  En tant qu'utilisateur, je veux enregistrer ma partie dans un fichier et la
  recharger plus tard afin de reprendre exactement là où je m'étais arrêté.

  Rule: The storage shall persist board state, candidates, exclusions and full undo/redo stacks

    @nominal
    Scenario: REQ-STO-001-S01 : Sauvegarder puis charger préserve valeurs, candidats, exclusions et historique
      Given une grille avec 5 donné en L1C1, 7 joué en L1C2, 4 exclu en L2C2 et 1 Undo en attente
      When j'enregistre puis je recharge la partie
      Then la grille rechargée reproduit exactement l'état, les exclusions et les piles Undo/Redo

    @nominal
    Scenario: REQ-STO-001-S02 : Redo sur la partie rechargée rétablit le coup annulé
      Given une partie rechargée avec 1 entrée Redo
      When j'exécute Redo
      Then le coup est rétabli

    @limite
    Scenario: REQ-STO-001-S03 : Sauvegarder une grille vide sans historique et la recharger
      Given une grille entièrement vide sans historique
      When j'enregistre puis je recharge
      Then toutes les cases sont vides et les piles Undo/Redo sont vides

<!-- ============================================================ -->
<!-- REQ-STO-002 : Validation du format de fichier                -->
<!-- Catégorie : Storage                                           -->
<!-- Priorité  : Must                                             -->
<!-- Statut    : Testé                                           -->
<!-- ============================================================ -->

Feature: Validation et rejet des fichiers de sauvegarde invalides
  En tant qu'assistant sudoku, je veux valider le format du fichier chargé afin
  d'éviter des plantages ou des états incohérents.

  Rule: The storage shall reject files with a schema version other than 2 or 3, malformed JSON or wrong cell count

    @robustesse
    Scenario: REQ-STO-002-S01 : Version de schéma inconnue → ValueError
      Given un fichier JSON avec schema_version=999 (seules les versions 2 et 3 sont acceptées)
      When je tente de charger la partie
      Then une ValueError est levée

    @robustesse
    Scenario: REQ-STO-002-S02 : JSON syntaxiquement invalide → exception
      Given un fichier contenant du texte non-JSON
      When je tente de charger la partie
      Then une JSONDecodeError ou ValueError est levée

    @robustesse
    Scenario: REQ-STO-002-S03 : Board avec 80 cases au lieu de 81 → ValueError
      Given un fichier JSON schema v2 avec 80 cases dans "board"
      When je tente de charger la partie
      Then une ValueError est levée

<!-- ============================================================ -->
<!-- REQ-STO-003 : Annotation des erreurs dans la sauvegarde (schéma 3) -->
<!-- Catégorie : Storage                                          -->
<!-- Priorité  : Must                                             -->
<!-- Statut    : Implémenté                                            -->
<!-- Lié à     : REQ-SOL-016, REQ-STO-001                         -->
<!-- ============================================================ -->

Feature: Journal des erreurs dans le fichier de sauvegarde
  En tant que développeur, je veux que les coups faux soient annotés dans la sauvegarde
  afin d'investiguer ensuite une erreur du joueur ou d'une technique de l'assistant.

  Rule: The storage shall write schema version 3 and still read schema version 2 files

    @nominal
    Scenario: REQ-STO-003-S01 : Une sauvegarde porte schema_version 3
      Given une partie quelconque
      When je l'enregistre
      Then le fichier contient "schema_version": 3

    @nominal
    Scenario: REQ-STO-003-S02 : Les fichiers Grille96, 97 et 98 en version 2 se chargent
      Given un fichier en schéma 2 sans champ error
      When je le charge
      Then la partie est restaurée sans erreur

  Rule: The storage shall add an "error" field (kind, coord, played, expected) to each history entry whose placement or elimination contradicts the solution, when the oracle is active

    @nominal
    Scenario: REQ-STO-003-S03 : Placement faux → champ error de type placement
      Given un chiffre faux posé et un oracle actif
      When j'enregistre la partie
      Then l'entrée d'historique contient error avec kind "placement", la case, le chiffre joué et le chiffre attendu

    @nominal
    Scenario: REQ-STO-003-S04 : Élimination du chiffre solution → champ error de type elimination
      Given le candidat solution d'une case retiré et un oracle actif
      When j'enregistre la partie
      Then l'entrée d'historique contient error avec kind "elimination"

    @nominal
    Scenario: REQ-STO-003-S05 : Placement correct → pas de champ error
      Given un chiffre correct posé et un oracle actif
      When j'enregistre la partie
      Then l'entrée d'historique ne contient pas de champ error

    @limite
    Scenario: REQ-STO-003-S06 : Sans oracle → aucune annotation
      Given une partie contenant un chiffre faux et aucun oracle fourni
      When j'enregistre la partie
      Then aucune entrée ne contient de champ error

  Rule: The storage shall evaluate only the first placement, or failing that the first elimination, of each history entry

    @limite
    Scenario: REQ-STO-003-S07 : Action groupée (Touche magique, boucle Naked Single) → seule la première action est évaluée
      Given une entrée d'historique qui pose plusieurs chiffres dont le deuxième est faux
      When j'enregistre la partie
      Then l'entrée n'est pas annotée

  Rule: The storage shall annotate only the entries present in the undo and redo stacks

    @limite
    Scenario: REQ-STO-003-S08 : Un coup faux annulé puis remplacé par un autre coup n'est pas conservé
      Given un coup faux annulé puis un nouveau coup joué
      When j'enregistre la partie
      Then le coup faux n'apparaît pas dans le fichier

---

## 5. Transverse

<!-- ============================================================ -->
<!-- REQ-TRV-001 : Historique Undo/Redo sans doublon à vide       -->
<!-- Catégorie : Transverse                                        -->
<!-- Priorité  : Must                                             -->
<!-- Statut    : Testé                                           -->
<!-- ============================================================ -->

Feature: Historique Undo/Redo basé sur des snapshots immuables
  En tant qu'assistant sudoku, je veux un historique qui n'enregistre que les
  actions ayant réellement modifié la grille afin d'éviter les Undo fantômes.

  Rule: The history stack shall not record a command that produces no state change

    @nominal
    Scenario: REQ-TRV-001-S01 : Une commande sans effet ne s'empile pas
      Given une grille vide
      When j'exécute SetValueCommand(L1C1, None) (aucun changement)
      Then can_undo est faux

  Rule: The history stack shall restore the exact board state on undo and redo

    @nominal
    Scenario: REQ-TRV-001-S02 : Undo puis Redo restaure l'état exact
      Given la valeur 9 posée en L1C1
      When j'exécute Undo puis Redo
      Then L1C1 est None après Undo et 9 après Redo

<!-- ============================================================ -->
<!-- REQ-TRV-002 : Visualiseur de conflits                        -->
<!-- Catégorie : Transverse                                       -->
<!-- Priorité  : Should                                           -->
<!-- Statut    : Remplacé                                         -->
<!-- Lié à     : REQ-SOL-016, REQ-UI-011, REQ-STO-003             -->
<!-- ============================================================ -->

Feature: Détection des erreurs de jeu
  Cette exigence, initialement fondée sur la détection de doublons dans une maison,
  est remplacée par la comparaison avec la solution de référence.

  Rule: The system shall detect wrong actions by comparing them with the solution instead of searching duplicates in houses

    @nominal
    Scenario: REQ-TRV-002-S01 : Voir REQ-SOL-016 (oracle), REQ-UI-011 (modes d'affichage) et REQ-STO-003 (journal)
      Given une grille à solution unique
      When une action contredit la solution
      Then elle est signalée selon le mode choisi et annotée dans la sauvegarde

  Rule: The system shall not restore the board to the state preceding the first error

    @limite
    Scenario: REQ-TRV-002-S02 : "Revenir au premier conflit" n'est pas retenu
      Given une erreur en place
      When je clique sur "Où est mon erreur ?"
      Then la case est localisée sans modifier la grille ni la pile Undo
<!-- ============================================================ -->
<!-- REQ-TRV-003 : Installation d'un binaire autoporteur          -->
<!-- Catégorie : Transverse                                       -->
<!-- Priorité  : Should                                           -->
<!-- Statut    : Testé                                           -->
<!-- Lié à     : REQ-UI-001                                       -->
<!-- ============================================================ -->

Feature: Installation de l'application en un exécutable autoporteur avec lanceur de bureau
  En tant qu'utilisateur, je veux installer l'assistant dans mon répertoire personnel
  sous la forme d'une commande unique afin de le lancer sans Python, sans variable
  d'environnement et depuis le menu des applications.

  Rule: The installer shall build one executable bundling the interpreter and Tcl/Tk and install it as `sudoku` in the destination directory, `$HOME/bin` by default

    @nominal
    Scenario: REQ-TRV-003-S01 : Installation dans le dossier par défaut
      Given un système avec Python, Tkinter et le module venv
      When je lance install.sh sans option
      Then $HOME/bin/sudoku existe, est exécutable et démarre sans Python ni PYTHONPATH dans l'environnement

    @nominal
    Scenario: REQ-TRV-003-S02 : Installation dans un autre dossier avec --dest
      Given un dossier de destination quelconque
      When je lance install.sh --dest ce dossier
      Then l'exécutable y est installé sous le nom sudoku et le lanceur pointe vers lui

    @limite
    Scenario: REQ-TRV-003-S03 : Le dossier de destination n'existe pas
      Given un dossier de destination inexistant
      When je lance install.sh --dest ce dossier
      Then le dossier est créé et l'exécutable y est installé

    @limite
    Scenario: REQ-TRV-003-S04 : Réinstallation par-dessus une version existante
      Given sudoku déjà installé
      When je relance install.sh
      Then l'exécutable est remplacé par la nouvelle version

    @robustesse
    Scenario: REQ-TRV-003-S05 : Tkinter absent → message explicite et rien n'est installé
      Given un Python sans Tkinter
      When je lance install.sh
      Then le script s'arrête avec un code non nul, indique le paquet à installer et ne crée aucun fichier à destination

    @robustesse
    Scenario: REQ-TRV-003-S06 : Échec de la compilation → l'exécutable existant est conservé
      Given sudoku déjà installé et une compilation qui échoue
      When je lance install.sh
      Then le script s'arrête avec un code non nul et l'exécutable installé est inchangé

    @limite
    Scenario: REQ-TRV-003-S07 : Installer un exécutable déjà compilé avec --binary
      Given un exécutable déjà compilé
      When je lance install.sh --binary ce fichier
      Then il est installé sans compilation, avec le même lanceur et la même icône

    @robustesse
    Scenario: REQ-TRV-003-S08 : Option inconnue → usage et code 2
      Given une option que le script ne connaît pas
      When je lance install.sh avec cette option
      Then le script affiche l'usage, s'arrête avec le code 2 et ne modifie rien

  Rule: The installer shall install a desktop launcher and an SVG icon in the user's XDG data directory

    @nominal
    Scenario: REQ-TRV-003-S09 : Contenu du lanceur
      Given une installation réussie
      When je lis le fichier applications/sudoku.desktop
      Then il déclare Name=Assistant Sudoku, Terminal=false, Categories=Game;LogicGame;, un Exec et un Icon en chemins absolus vers l'exécutable et l'icône installés, et desktop-file-validate l'accepte

    @nominal
    Scenario: REQ-TRV-003-S10 : L'icône est un SVG bien formé
      Given une installation réussie
      When je lis icons/hicolor/scalable/apps/sudoku.svg
      Then c'est un document XML dont la racine est svg

    @limite
    Scenario: REQ-TRV-003-S11 : XDG_DATA_HOME défini
      Given XDG_DATA_HOME pointant vers un dossier quelconque
      When je lance install.sh
      Then le lanceur et l'icône sont installés sous ce dossier et non sous $HOME/.local/share

  Rule: The installer shall check that the executable starts before replacing the installed one, unless no display is available

    @nominal
    Scenario: REQ-TRV-003-S12 : Contrôle de démarrage réussi
      Given un affichage disponible
      When l'installation arrive à l'étape de contrôle
      Then l'exécutable est lancé quelques secondes dans un environnement minimal et le script constate qu'il tourne toujours

    @robustesse
    Scenario: REQ-TRV-003-S13 : Un exécutable qui ne démarre pas n'est pas installé
      Given sudoku déjà installé et un nouvel exécutable qui s'arrête aussitôt
      When je lance install.sh
      Then le script s'arrête avec un code non nul, affiche l'erreur de l'exécutable et l'exécutable installé est inchangé

    @limite
    Scenario: REQ-TRV-003-S14 : Pas d'affichage → contrôle ignoré avec un avertissement
      Given aucune variable DISPLAY ni WAYLAND_DISPLAY
      When l'installation arrive à l'étape de contrôle
      Then le script le signale, n'exécute pas l'exécutable et poursuit l'installation

  Rule: The installer shall remove exactly what it installed on --uninstall and nothing else

    @nominal
    Scenario: REQ-TRV-003-S15 : Désinstallation
      Given une installation réussie et un autre fichier dans le dossier de destination
      When je lance install.sh --uninstall
      Then l'exécutable, le lanceur et l'icône sont supprimés et l'autre fichier est intact

    @limite
    Scenario: REQ-TRV-003-S16 : Désinstallation sans installation préalable
      Given rien d'installé
      When je lance install.sh --uninstall
      Then le script se termine avec succès en indiquant qu'il n'y avait rien à supprimer

  Rule: The installer shall not modify the user's shell configuration files

    @nominal
    Scenario: REQ-TRV-003-S17 : Destination absente du PATH → simple avertissement
      Given un dossier de destination qui n'est pas dans le PATH
      When je lance install.sh --dest ce dossier
      Then le script affiche la ligne à ajouter au PATH et ne modifie aucun fichier de configuration du shell
---

## 6. Web et mobile

<!-- ============================================================ -->
<!-- REQ-WEB-001 : Publication statique sur GitHub Pages          -->
<!-- Catégorie : Web                                              -->
<!-- Priorité  : Must                                             -->
<!-- Statut    : Testé                                           -->
<!-- Lié à     : REQ-WEB-002                                      -->
<!-- ============================================================ -->

Feature: Application web statique publiée sur GitHub Pages
  En tant qu'utilisateur, je veux ouvrir l'assistant à une adresse web afin de l'utiliser sans rien installer
  et sans compte.

  Rule: The build shall produce static files whose URLs are relative to the repository sub-path, `/Assistant-Sudoku-Gael/` by default

    @nominal
    Scenario: REQ-WEB-001-S01 : Construction de production
      Given le projet publié sur GitHub Pages à l'adresse d'un dépôt nommé Assistant-Sudoku-Gael
      When je construis l'application
      Then index.html référence ses scripts et ses styles sous /Assistant-Sudoku-Gael/assets/

    @limite
    Scenario: REQ-WEB-001-S02 : Serveur de développement à la racine
      Given le serveur de développement
      When il sert l'application
      Then les adresses sont à la racine /

    @regression
    Scenario: REQ-WEB-001-S03 : Aperçu local de la construction
      Given une construction de production
      When je la sers avec l'aperçu local (vite preview)
      Then elle est servie sous /Assistant-Sudoku-Gael/, comme sur GitHub Pages, et non à la racine

    @limite
    Scenario: REQ-WEB-001-S04 : Dépôt renommé ou copié
      Given la variable BASE_PATH valant /Autre-Nom/
      When je construis l'application
      Then les adresses commencent par /Autre-Nom/

    @robustesse
    Scenario: REQ-WEB-001-S05 : BASE_PATH sans barres obligatoires est normalisé
      Given la variable BASE_PATH valant Autre-Nom
      When je construis l'application
      Then les adresses commencent par /Autre-Nom/

  Rule: The page shall display the application name and its version

    @nominal
    Scenario: REQ-WEB-001-S06 : Page d'accueil
      Given l'application ouverte
      When la page s'affiche
      Then le titre « Assistant Sudoku » et le numéro de version du paquet sont visibles

  Rule: The deployment workflow shall publish only when lint, tests and build all succeed

    @nominal
    Scenario: REQ-WEB-001-S07 : Publication sur la branche main
      Given un envoi sur la branche main
      When le workflow s'exécute
      Then il lance le lint, les tests et la construction, puis seulement après il déploie

    @robustesse
    Scenario: REQ-WEB-001-S08 : Échec d'une étape → pas de déploiement
      Given un test qui échoue
      When le workflow s'exécute
      Then la tâche de déploiement n'est pas lancée, car elle dépend de la tâche de construction

<!-- ============================================================ -->
<!-- REQ-WEB-002 : Application installable et utilisable hors ligne -->
<!-- Catégorie : Web                                              -->
<!-- Priorité  : Must                                             -->
<!-- Statut    : Testé                                           -->
<!-- Lié à     : REQ-WEB-001                                      -->
<!-- ============================================================ -->

Feature: Application web progressive (PWA)
  En tant qu'utilisateur mobile, je veux installer l'assistant sur mon écran d'accueil et l'ouvrir sans réseau
  afin de jouer n'importe où.

  Rule: The application shall declare a web manifest with its names, French language, standalone display, relative start URL and scope, colours and PNG icons

    @nominal
    Scenario: REQ-WEB-002-S01 : Contenu du manifeste
      Given la construction de production
      When je lis manifest.webmanifest
      Then il contient name « Assistant Sudoku », short_name « Sudoku », lang fr, display standalone, des couleurs de thème et de fond, et des icônes 192, 512 et 512 maskable

    @nominal
    Scenario: REQ-WEB-002-S02 : Les icônes existent aux bonnes dimensions
      Given les icônes déclarées dans le manifeste
      When je lis leur en-tête PNG
      Then elles mesurent 192×192, 512×512 et 512×512 pixels

    @limite
    Scenario: REQ-WEB-002-S03 : Adresses relatives
      Given l'application publiée sous un sous-chemin
      When je lis start_url et scope
      Then ils sont relatifs au manifeste et non à la racine du site

  Rule: The application shall register a service worker that precaches the build so that it opens without network after a first visit

    @nominal
    Scenario: REQ-WEB-002-S04 : Pré-cache de la construction
      Given la construction de production
      When je lis le service worker généré
      Then il pré-charge index.html, les scripts, les styles et les icônes

    @nominal
    Scenario: REQ-WEB-002-S05 : Ouverture hors ligne
      Given une première visite avec réseau, service worker actif
      When je coupe le réseau et recharge la page
      Then l'application s'affiche normalement

  Rule: The page shall carry the mobile metadata (viewport, theme colour, Apple touch icon and web-app capability)

    @nominal
    Scenario: REQ-WEB-002-S06 : En-tête de la page
      Given index.html
      When je le lis
      Then il déclare lang fr, un viewport adapté aux encoches, theme-color, apple-touch-icon et l'indication d'application web

<!-- ============================================================ -->
<!-- REQ-WEB-003 : Fixtures de parité exportées depuis Python v2.3 (v2.5 depuis la v1.7 web, voir REQ-WEB-026) -->
<!-- Catégorie : Web                                              -->
<!-- Priorité  : Must                                             -->
<!-- Statut    : Testé                                           -->
<!-- Lié à     : REQ-SOL-001, REQ-STO-001                         -->
<!-- ============================================================ -->

Feature: Fixtures de parité exportées depuis Python v2.3
  En tant que mainteneur, je veux des fixtures JSON produites par le moteur Python figé au tag v2.3
  afin de prouver que le moteur TypeScript se comporte à l'identique.

  Rule: The exporter shall read the Python repository only when it is at tag v2.3 with a clean working tree

    @nominal
    Scenario: REQ-WEB-003-S01 : Dépôt Python conforme
      Given le dépôt Python au tag v2.3, arbre propre
      When j'exécute l'exporteur
      Then les fixtures sont écrites et le manifeste enregistre le tag et le commit

    @robustesse
    Scenario: REQ-WEB-003-S02 : Dépôt Python hors tag
      Given le dépôt Python sur un autre commit que celui du tag v2.3
      When j'exécute l'exporteur
      Then il s'arrête avec un message d'erreur sans rien écrire

    @robustesse
    Scenario: REQ-WEB-003-S03 : Arbre Python modifié
      Given le dépôt Python au tag v2.3 avec une modification non validée
      When j'exécute l'exporteur
      Then il s'arrête avec un message d'erreur sans rien écrire

  Rule: The exporter shall produce byte-identical output on every run and shall detect drift with a check mode

    @nominal
    Scenario: REQ-WEB-003-S04 : Sortie déterministe
      Given deux exécutions successives de l'exporteur
      When je compare les fichiers produits
      Then ils sont identiques octet pour octet, sans date ni chemin local

    @robustesse
    Scenario: REQ-WEB-003-S05 : Détection de dérive
      Given une fixture modifiée à la main
      When j'exécute l'exporteur avec l'option --check
      Then il signale le fichier divergent, sort en erreur et ne modifie rien

  Rule: The fixtures shall encode every position losslessly (values, givens, candidates, exclusions)

    @nominal
    Scenario: REQ-WEB-003-S06 : Aller-retour d'une position
      Given une position encodée dans une fixture
      When je la décode puis recalcule son empreinte
      Then l'empreinte est celle enregistrée par l'exporteur

    @limite
    Scenario: REQ-WEB-003-S07 : Grille vide
      Given une grille sans aucune donnée
      When je l'encode
      Then les 81 cases ont une valeur nulle et tous les candidats sont présents

  Rule: The fixtures shall record, for every position and every technique, the hint expected from Python

    @nominal
    Scenario: REQ-WEB-003-S08 : Indice de chaque technique
      Given des positions issues des grilles réelles, de constructions synthétiques et de variantes perturbées à graine fixe
      When j'exporte les indices des 17 techniques
      Then chaque position porte, par technique, l'indice complet (titre, texte, case, poses, éliminations, liens) ou nul

    @nominal
    Scenario: REQ-WEB-003-S09 : Couverture des techniques
      Given l'ensemble des positions exportées
      When je compte les indices non nuls par technique
      Then chacune des 17 techniques a au moins une position qui produit un indice

    @limite
    Scenario: REQ-WEB-003-S10 : Filtre par chiffre
      Given une sélection de positions
      When j'exporte les indices avec un filtre de chiffre actif
      Then les variantes filtrées figurent dans les fixtures

  Rule: The fixtures shall record complete step-by-step resolutions for each reference grid under several engine configurations

    @nominal
    Scenario: REQ-WEB-003-S11 : Résolution pas à pas
      Given une grille de data/ et une configuration du moteur
      When j'exporte la suite des indices appliqués jusqu'au blocage ou à la fin
      Then chaque étape porte l'indice et l'empreinte de la position résultante

    @limite
    Scenario: REQ-WEB-003-S12 : Grille bloquée sans technique
      Given Maestro-45 avec la configuration sans AIC
      When j'exporte la résolution
      Then elle se termine à l'étape de blocage avec l'empreinte finale

    @robustesse
    Scenario: REQ-WEB-003-S13 : Techniques complexes verrouillées
      Given un moteur sans autorisation des techniques complexes
      When j'exporte la demande d'une technique complexe
      Then la fixture contient l'erreur de permission et son message

  Rule: The fixtures shall cover the domain operations, the command history, the backtracking solutions and the storage load and save

    @nominal
    Scenario: REQ-WEB-003-S14 : Opérations du domaine
      Given des séquences d'opérations tirées à graine fixe
      When j'exporte les empreintes après chaque opération
      Then le moteur TypeScript peut les rejouer et comparer

    @nominal
    Scenario: REQ-WEB-003-S15 : Sauvegarde et chargement
      Given les fichiers de data/ et des sauvegardes construites
      When j'exporte le résultat du chargement et le contenu de la sauvegarde
      Then les fixtures contiennent l'état restauré, l'historique et les annotations d'erreur

    @robustesse
    Scenario: REQ-WEB-003-S16 : Fichiers invalides
      Given des charges utiles invalides
      When j'exporte leur chargement
      Then les fixtures contiennent le type d'erreur et son message

    @limite
    Scenario: REQ-WEB-003-S17 : Solutions du backtracking
      Given des grilles valides, vides, sans solution et à solutions multiples
      When j'exporte le résultat du résolveur
      Then chaque cas porte la solution unique ou la raison de l'absence d'oracle

<!-- ============================================================ -->
<!-- REQ-WEB-004 : Moteur de grille et historique en TypeScript   -->
<!-- Catégorie : Web                                              -->
<!-- Priorité  : Must                                             -->
<!-- Statut    : Testé                                           -->
<!-- Lié à     : REQ-DOM-001, REQ-DOM-002, REQ-DOM-003, REQ-TRV-001, REQ-SOL-016, REQ-WEB-003 -->
<!-- ============================================================ -->

Feature: Grille, historique Undo/Redo et solution de référence identiques à la version Python
  En tant que joueur, je veux que la grille, les annotations et l'historique se comportent comme dans la
  version Python v2.3 afin de reprendre une partie sans surprise d'une version à l'autre.

  Rule: The engine shall reproduce the Python board operations (set value, add or remove a candidate, fill candidates, reset to givens, allowed digits, snapshot, restore) with the same results, the same errors and the same resulting position

    @nominal
    Scenario: REQ-WEB-004-S01 : Séquences d'opérations de la fixture board-ops
      Given les 6 séquences d'opérations exportées depuis Python v2.3
      When je rejoue chaque opération sur une grille TypeScript
      Then le résultat, l'erreur éventuelle et l'empreinte de la grille sont ceux de Python après chaque opération

    @robustesse
    Scenario: REQ-WEB-004-S02 : Chiffre hors de 1 à 9 → ValueError
      Given une grille vide
      When je pose le chiffre 10, ajoute le candidat 0 ou retire le candidat 10
      Then une erreur de type ValueError est levée et la grille ne change pas

    @robustesse
    Scenario: REQ-WEB-004-S03 : Restaurer un instantané de mauvaise taille → ValueError
      Given un instantané de 80 cases
      When je restaure la grille avec cet instantané
      Then une erreur de type ValueError est levée

    @limite
    Scenario: REQ-WEB-004-S04 : Un instantané restauré redonne exactement la position
      Given une position avec valeurs, énoncés, candidats et exclusions
      When je prends un instantané, modifie la grille puis restaure l'instantané
      Then la position est identique à l'originale, exclusions comprises

  Rule: The history shall push an entry only when a command changes the board, clear the redo stack on every new entry, and restore the exact position on undo and redo

    @nominal
    Scenario: REQ-WEB-004-S05 : Séquences de commandes de la fixture history-ops
      Given les 4 séquences de commandes avec Undo et Redo exportées depuis Python v2.3
      When je les rejoue sur une grille TypeScript
      Then les libellés, les tailles des deux piles et l'empreinte après chaque opération, puis les piles finales, sont ceux de Python

    @limite
    Scenario: REQ-WEB-004-S06 : Une commande sans effet n'empile rien
      Given une grille vide et un historique vierge
      When j'exécute la commande d'effacer une case déjà vide
      Then l'historique reste vide et can_undo est faux

    @limite
    Scenario: REQ-WEB-004-S07 : Undo et Redo sur des piles vides ne font rien
      Given un historique vierge
      When j'exécute Undo puis Redo
      Then les deux retournent null et la grille ne change pas

    @nominal
    Scenario: REQ-WEB-004-S08 : Une nouvelle commande vide la pile Redo
      Given une commande annulée
      When j'exécute une autre commande
      Then la pile Redo est vide

  Rule: The solver shall return the unique solution of a grid, or null when it has no solution or several, and the oracle shall judge placements and eliminations against it

    @nominal
    Scenario: REQ-WEB-004-S09 : Solutions de la fixture grids
      Given les 14 grilles de la fixture grids (9 grilles de data, vide, conflit, solutions multiples, sans solution, complète)
      When je les résous à partir de leurs énoncés
      Then la solution, ou son absence, est celle de Python, et l'état de l'oracle aussi

    @nominal
    Scenario: REQ-WEB-004-S10 : Contrôles de l'oracle
      Given les 24 contrôles de pose et d'élimination de chaque grille
      When j'interroge l'oracle
      Then chaque verdict est celui de Python

    @limite
    Scenario: REQ-WEB-004-S11 : Oracle inactif → tout est accepté
      Given une grille à plusieurs solutions
      When je contrôle une pose et une élimination
      Then les deux verdicts sont corrects et l'oracle est inactif

<!-- ============================================================ -->
<!-- REQ-WEB-005 : Sauvegarde et chargement JSON (schéma 3)       -->
<!-- Catégorie : Web                                              -->
<!-- Priorité  : Must                                             -->
<!-- Statut    : Testé                                           -->
<!-- Lié à     : REQ-STO-001, REQ-STO-002, REQ-STO-003, REQ-WEB-004 -->
<!-- ============================================================ -->

Feature: Fichier de partie échangeable avec la version Python
  En tant que joueur, je veux enregistrer ma grille et tout son historique dans un fichier JSON identique à
  celui de la version Python afin d'ouvrir la même partie dans l'une ou l'autre version.

  Rule: The save shall be a JSON text of schema 3 with the board and the full undo and redo stacks, annotating each wrong entry when the oracle is active

    @nominal
    Scenario: REQ-WEB-005-S01 : Parties de la fixture storage-save
      Given les 3 parties jouées avec erreurs volontaires exportées depuis Python v2.3
      When je les enregistre avec l'oracle actif
      Then le contenu JSON est celui de Python, champs error compris

    @nominal
    Scenario: REQ-WEB-005-S02 : Sans oracle ou avec un oracle inactif, aucune annotation
      Given les mêmes parties
      When je les enregistre sans oracle, puis avec un oracle inactif
      Then aucune entrée ne porte de champ error

    @nominal
    Scenario: REQ-WEB-005-S03 : Texte identique octet pour octet aux fichiers Python
      Given les 9 fichiers de data copiés dans les fixtures
      When je les charge puis les enregistre avec l'oracle
      Then le texte produit est identique à celui du fichier d'origine, au numéro de schéma près pour les fichiers de schéma 2

    @limite
    Scenario: REQ-WEB-005-S04 : Aller-retour d'une partie jouée
      Given une partie avec des annulations et des rétablissements possibles
      When je l'enregistre puis la recharge
      Then la grille et les deux piles sont identiques, et Undo puis Redo donnent les mêmes positions

  Rule: The loader shall accept schemas 2 and 3 and reject any other file with the same message as the Python version

    @nominal
    Scenario: REQ-WEB-005-S05 : Chargement des 9 fichiers de data
      Given les 9 fichiers de data copiés dans les fixtures
      When je les charge
      Then la grille, l'empreinte et les tailles des piles sont ceux de la fixture storage-load

    @robustesse
    Scenario: REQ-WEB-005-S06 : Fichiers invalides de la fixture storage-invalid
      Given les 15 fichiers invalides (JSON mal formé, version absente ou inconnue, snapshot court, valeur hors bornes, piles qui ne sont pas des listes)
      When je les charge
      Then chaque chargement échoue avec le type et le message d'erreur de Python

    @limite
    Scenario: REQ-WEB-005-S07 : Fichiers tolérés de la fixture storage-invalid
      Given les 4 fichiers tolérés (schéma 2 sans historique, candidats hors bornes, entrée sans libellé, donnée sans valeur)
      When je les charge
      Then la grille et l'historique sont ceux de la fixture

<!-- ============================================================ -->
<!-- REQ-WEB-006 : Interface de jeu avec annotations et Undo/Redo -->
<!-- Catégorie : Web                                              -->
<!-- Priorité  : Must                                             -->
<!-- Statut    : Testé                                           -->
<!-- Lié à     : REQ-UI-001, REQ-UI-002, REQ-UI-003, REQ-UI-004, REQ-UI-005, REQ-WEB-004 -->
<!-- ============================================================ -->

Feature: Jouer une grille au doigt ou au clavier avec annotations et Undo/Redo illimité
  En tant que joueur, je veux poser des chiffres et des annotations, puis annuler ou rétablir tous mes
  coups, sur un téléphone comme sur un ordinateur.

  Rule: The UI shall display the 9×9 grid with given digits, placed digits, and candidates as small digits in a 3×3 layout inside each empty cell

    @nominal @ui
    Scenario: REQ-WEB-006-S01 : Affichage d'une partie
      Given une grille avec des énoncés, une valeur posée et des candidats
      When la partie s'affiche
      Then 81 cases sont visibles, les énoncés se distinguent des valeurs posées et chaque candidat est à la place de son chiffre

    @nominal @ui
    Scenario: REQ-WEB-006-S02 : Sélection d'une case
      Given une grille affichée
      When je touche ou clique la case L3C4
      Then L3C4 est sélectionnée, annoncée comme telle aux lecteurs d'écran

    @limite @ui
    Scenario: REQ-WEB-006-S03 : Navigation aux flèches avec rebouclage
      Given L1C1 sélectionnée
      When j'appuie sur Haut puis Droite
      Then la sélection est L9C2

  Rule: The UI shall place a digit in digit mode and toggle a candidate in annotation mode, from an on-screen keypad and from the keyboard, and never overwrite a given digit

    @nominal @ui
    Scenario: REQ-WEB-006-S04 : Mode chiffre → le chiffre est posé
      Given le mode chiffre et une case vide sélectionnée
      When je touche 4 sur le pavé
      Then la case vaut 4, n'est pas un énoncé, et l'historique compte une entrée de plus

    @nominal @ui
    Scenario: REQ-WEB-006-S05 : Mode annotation → le candidat bascule
      Given le mode annotation et une case vide sélectionnée
      When je touche 7 deux fois
      Then 7 est d'abord ajouté aux candidats, puis retiré, et l'historique compte deux entrées de plus

    @robustesse @ui
    Scenario: REQ-WEB-006-S06 : Un énoncé ne s'écrase pas
      Given une case d'énoncé sélectionnée
      When je touche 9 en mode chiffre
      Then la case garde sa valeur et l'historique ne change pas

    @limite @ui
    Scenario: REQ-WEB-006-S07 : Un chiffre déjà posé dans une maison de la case ne devient pas candidat
      Given 9 posé en L1C1
      When j'ajoute le candidat 9 en L1C7 en mode annotation
      Then le candidat n'est pas ajouté et l'historique ne change pas

    @nominal @ui
    Scenario: REQ-WEB-006-S08 : Effacer une case
      Given une case avec une valeur posée sélectionnée
      When je touche Effacer
      Then la case est vide et l'historique compte une entrée de plus

    @nominal @ui
    Scenario: REQ-WEB-006-S10 : Saisie au clavier
      Given une case sélectionnée
      When j'appuie sur un chiffre de 1 à 9, sur 0, Suppr ou Retour arrière, ou sur Espace
      Then le chiffre est posé ou basculé selon le mode, la case est effacée, ou le mode change

  Rule: The UI shall offer undo and redo of every command since the start of the game, with buttons that are disabled when there is nothing to undo or redo

    @nominal @ui
    Scenario: REQ-WEB-006-S11 : Annuler puis rétablir
      Given trois coups joués
      When j'annule trois fois, puis je rétablis une fois
      Then la grille est celle d'avant le premier coup, puis celle après le premier coup

    @limite @ui
    Scenario: REQ-WEB-006-S12 : Boutons désactivés
      Given une partie vierge
      When je regarde les boutons Annuler et Rétablir
      Then les deux sont désactivés, et Rétablir le reste tant qu'aucun coup n'a été annulé

    @nominal @ui
    Scenario: REQ-WEB-006-S13 : Raccourcis clavier
      Given un coup joué
      When j'appuie sur Ctrl+Z puis sur Ctrl+Y (ou Ctrl+Maj+Z)
      Then le coup est annulé puis rétabli

    @nominal @ui
    Scenario: REQ-WEB-006-S14 : Un nouveau coup après une annulation vide Rétablir
      Given un coup annulé
      When je joue un autre coup
      Then le bouton Rétablir est désactivé

  Rule: The UI shall let the player enter a grid by hand, locking the given digits on validation and starting with an empty history

    @nominal @ui
    Scenario: REQ-WEB-006-S15 : Saisir puis valider une grille
      Given l'écran de saisie d'une nouvelle grille
      When je tape 5 en L1C1 puis je touche « Commencer la partie »
      Then L1C1 vaut 5 en énoncé, non modifiable, et l'historique est vierge

    @robustesse @ui
    Scenario: REQ-WEB-006-S16 : Grille avec un conflit refusée
      Given deux 5 dans la ligne 1 à l'écran de saisie
      When je touche « Commencer la partie »
      Then un message nomme le conflit et la partie ne commence pas

<!-- ============================================================ -->
<!-- REQ-WEB-007 : Export, import et reprise automatique          -->
<!-- Catégorie : Web                                              -->
<!-- Priorité  : Must                                             -->
<!-- Statut    : Testé                                           -->
<!-- Lié à     : REQ-WEB-005, REQ-WEB-006, REQ-STO-001            -->
<!-- ============================================================ -->

Feature: Garder ses parties : fichier JSON et reprise automatique
  En tant que joueur, je veux enregistrer ma partie dans un fichier, la rouvrir plus tard et retrouver ma
  partie en cours en rouvrant l'application, parce que le stockage d'un site peut être effacé sur iOS.

  Rule: The UI shall export the current game, with its whole history, as a downloadable JSON file, and import such a file

    @nominal @ui
    Scenario: REQ-WEB-007-S01 : Exporter la partie
      Given une partie avec des coups annulables
      When j'ouvre le menu puis je touche « Enregistrer »
      Then un fichier JSON de schéma 3 est proposé au téléchargement, avec la grille et les deux piles

    @nominal @ui
    Scenario: REQ-WEB-007-S02 : Importer un fichier de la version Python
      Given un fichier enregistré par la version Python
      When j'ouvre le menu et je le choisis avec « Ouvrir »
      Then la partie s'affiche avec son historique, et Annuler fonctionne

    @robustesse @ui
    Scenario: REQ-WEB-007-S03 : Fichier invalide → message, partie en cours intacte
      Given une partie en cours
      When j'ouvre un fichier qui n'est pas une sauvegarde
      Then un message explique l'échec et la partie en cours est inchangée

  Rule: The UI shall save the current game automatically in the browser after every change and offer to resume it on the next visit

    @nominal @ui
    Scenario: REQ-WEB-007-S04 : Reprise après rechargement
      Given une partie en cours avec des coups
      When je recharge la page
      Then la partie et ses piles Undo et Redo sont rétablies

    @robustesse @ui
    Scenario: REQ-WEB-007-S05 : Stockage plein ou refusé → la partie continue
      Given un navigateur qui refuse l'écriture dans le stockage local
      When je joue un coup
      Then le coup est joué, et un avertissement indique que la reprise automatique est indisponible

    @limite @ui
    Scenario: REQ-WEB-007-S06 : Contenu local illisible → ignoré
      Given un contenu enregistré illisible
      When j'ouvre l'application
      Then l'écran d'accueil s'affiche sans erreur

<!-- ============================================================ -->
<!-- REQ-WEB-008 : Touche magique (évaluation complète)           -->
<!-- Catégorie : Web                                              -->
<!-- Priorité  : Must                                             -->
<!-- Statut    : Testé                                           -->
<!-- Lié à     : REQ-SOL-014, REQ-SOL-002, REQ-SOL-003, REQ-UI-009, REQ-WEB-004, REQ-WEB-006 -->
<!-- ============================================================ -->

Feature: Remplir les candidats et poser les singles évidents en un clic
  En tant que joueur, je veux la même Touche magique que dans la version Python afin de partir d'une grille dont
  les annotations sont à jour et dont les singles évidents sont posés.

  Rule: The engine shall evaluate the digits 1 to 9 in a loop until a full pass changes nothing, filling allowed candidates, applying pointing eliminations and placing hidden singles, like the Python version

    @nominal
    Scenario: REQ-WEB-008-S01 : Parité avec Python sur les grilles de data
      Given les évaluations complètes des 8 grilles de la fixture engine-runs
      When je les rejoue sur une grille TypeScript
      Then le nombre de passes, les totaux, le détail de chaque cycle et la grille obtenue sont ceux de Python

    @limite
    Scenario: REQ-WEB-008-S02 : Une seconde évaluation ne change plus rien
      Given une grille déjà évaluée
      When je lance une seconde évaluation
      Then une seule passe est faite et rien n'est ajouté, éliminé ni posé

    @nominal
    Scenario: REQ-WEB-008-S03 : Un seul coup annulable
      Given une grille d'énoncé
      When j'exécute la Touche magique, puis Annuler
      Then la grille est celle de l'énoncé, l'historique compte une seule entrée « Évaluation complète (Touche magique) », et une seconde exécution sans effet n'empile rien

    @nominal
    Scenario: REQ-WEB-008-S04 : Un candidat retiré à la main n'est pas remis
      Given un candidat retiré à la main d'une case
      When j'exécute la Touche magique
      Then ce candidat reste absent

  Rule: The UI shall offer the magic key and report what it did

    @nominal @ui
    Scenario: REQ-WEB-008-S05 : Bouton et compte rendu
      Given une partie en cours
      When je touche « Touche magique »
      Then les candidats sont remplis, les hidden singles posés, le nombre de passes, de candidats, de pointages et de hidden singles est annoncé, et un second appui annonce qu'il n'y a plus rien à ajouter

<!-- ============================================================ -->
<!-- REQ-WEB-009 : Boutons Naked Single et Hidden Single          -->
<!-- Catégorie : Web                                              -->
<!-- Priorité  : Should                                           -->
<!-- Statut    : Testé                                           -->
<!-- Lié à     : REQ-SOL-001, REQ-SOL-002, REQ-WEB-008, REQ-WEB-006 -->
<!-- ============================================================ -->

Feature: Poser d'un clic les singles évidents
  En tant que joueur, je veux poser en un clic tous les Naked Singles ou tous les Hidden Singles d'après mes
  annotations, à côté de la Touche magique, pour avancer sans tout poser à la main.

  Rule: The engine shall find the same first Naked Single and first Hidden Single as the Python version

    @nominal
    Scenario: REQ-WEB-009-S01 : Premier Naked Single sur les 157 positions de la fixture
      Given les 157 positions de la fixture positions
      When je cherche le premier Naked Single
      Then la case et le chiffre sont ceux de Python, ou aucun quand Python n'en trouve pas

    @nominal
    Scenario: REQ-WEB-009-S02 : Premier Hidden Single sur les 157 positions de la fixture
      Given les 157 positions de la fixture positions
      When je cherche le premier Hidden Single
      Then la case et le chiffre sont ceux de Python, ou aucun quand Python n'en trouve pas

    @nominal
    Scenario: REQ-WEB-009-S03 : Boucle des Naked Singles après la Touche magique
      Given les 8 grilles de la fixture engine-runs après la Touche magique
      When je pose les Naked Singles jusqu'à épuisement
      Then les poses, dans l'ordre, leur nombre et la grille obtenue sont ceux de Python

  Rule: The engine shall repeat the placement until no single is left, since a placement can create new singles, and shall never add a candidate

    @nominal
    Scenario: REQ-WEB-009-S04 : Naked Singles en cascade
      Given L1C1 avec le seul candidat 7 et L1C2 avec les candidats 7 et 5
      When je pose les Naked Singles jusqu'à épuisement
      Then L1C1 reçoit 7 puis L1C2 reçoit 5

    @nominal
    Scenario: REQ-WEB-009-S05 : Hidden Singles d'après les candidats présents
      Given une grille sans candidat, puis la même grille avec les candidats remplis
      When je pose les Hidden Singles jusqu'à épuisement
      Then rien n'est posé la première fois, des chiffres sont posés la seconde, sans aucun candidat ajouté

    @limite
    Scenario: REQ-WEB-009-S06 : Une boucle tient en un seul coup annulable
      Given une grille évaluée
      When je lance chaque boucle puis j'annule
      Then chaque boucle ajoute au plus une entrée d'historique, et une boucle sans effet n'en ajoute aucune

  Rule: The UI shall offer the two buttons next to the magic key and report the placements

    @nominal @ui
    Scenario: REQ-WEB-009-S07 : Boutons à côté de la Touche magique (remplacé par REQ-WEB-025-S01)
      Given une partie en cours
      When je regarde les aides à la résolution
      Then les boutons Touche magique, Naked Single et Hidden Single sont dans le même groupe

    @nominal @ui
    Scenario: REQ-WEB-009-S08 : Hidden Single pose et annonce (remplacé par REQ-WEB-021-S02)
      Given des candidats remplis
      When je touche « Hidden Single »
      Then depuis la v1.3, l'indice est d'abord illustré et le chiffre n'est posé qu'à « Valider le coup » (REQ-WEB-021)

    @limite @ui
    Scenario: REQ-WEB-009-S09 : Aucun single (remplacé par REQ-WEB-021-S04)
      Given une grille sans candidat, puis après la Touche magique
      When je touche « Naked Single »
      Then depuis la v1.3, le message est celui des autres techniques (REQ-WEB-021)

<!-- ============================================================ -->
<!-- REQ-WEB-010 : Barre d'outils compacte et menu                -->
<!-- Catégorie : Web                                              -->
<!-- Priorité  : Should                                           -->
<!-- Statut    : Testé                                           -->
<!-- Lié à     : REQ-WEB-006, REQ-WEB-007                         -->
<!-- ============================================================ -->

Feature: Un écran de jeu moins chargé
  En tant que joueur, je veux des commandes compactes et les actions rares rangées dans un menu afin de garder la grille
  et les outils de jeu à portée du pouce.

  Rule: The UI shall show undo and redo as two small arrow buttons that carry the number of moves available

    @nominal @ui
    Scenario: REQ-WEB-010-S01 : Deux boutons fléchés avec le nombre de coups
      Given une partie en cours
      When je regarde la barre d'outils
      Then Annuler (↶) et Rétablir (↷) sont deux petits boutons portant le nombre de coups annulables et rétablissables, grisés quand il n'y a rien à faire

  Rule: The UI shall switch between digit mode and annotation mode with a single toggle button that shows the current mode

    @nominal @ui
    Scenario: REQ-WEB-010-S02 : Un seul bouton de mode
      Given le mode chiffre
      When je touche le bouton de mode trois fois
      Then il affiche « Mode : Annotation », « Mode : Candidat » puis « Mode : Chiffre », et les chiffres touchés sont des candidats en annotation, puis des valeurs en mode chiffre
    @nominal @ui
    Scenario: REQ-WEB-010-S03 : La touche Espace change aussi de mode
      Given le mode chiffre
      When j'appuie trois fois sur Espace
      Then l'étiquette du bouton suit : Annotation, Candidat puis Chiffre

  Rule: The UI shall keep Save, Open, Reset and New grid in a collapsible menu that is closed by default

    @nominal @ui
    Scenario: REQ-WEB-010-S04 : Menu fermé au départ
      Given une partie en cours
      When l'écran s'affiche
      Then Enregistrer, Ouvrir, Réinitialiser et Nouvelle grille ne sont pas visibles et le bouton de menu indique qu'il est fermé
    @nominal @ui
    Scenario: REQ-WEB-010-S05 : Ouvrir, choisir, refermer
      Given le menu fermé
      When je touche le bouton de menu, puis Nouvelle grille ; puis je rouvre le menu et j'appuie sur Échap ; puis je le rouvre et je touche ailleurs
      Then le menu s'ouvre et affiche les quatre actions, Nouvelle grille est exécutée et le referme, Échap le referme, un appui en dehors le referme

<!-- ============================================================ -->
<!-- REQ-WEB-011 : Validation par l'oracle et « Où est mon erreur ? » (devenu « Indice ? » en v1.12, REQ-WEB-033) -->
<!-- Catégorie : Web                                              -->
<!-- Priorité  : Should                                           -->
<!-- Statut    : Testé                                           -->
<!-- Lié à     : REQ-UI-011, REQ-SOL-016, REQ-STO-003, REQ-WEB-004, REQ-WEB-006 -->
<!-- ============================================================ -->

Feature: Voir ses erreurs en direct ou les demander quand on est bloqué
  En tant que joueur, je veux choisir mon niveau d'aide : voir mes chiffres faux dès que je les pose, ou demander où est
  l'erreur seulement quand je suis bloqué, comme dans la version Python.

  Rule: The UI shall enable the validation controls only when the grid has a unique solution, starting in deferred mode

    @nominal @ui
    Scenario: REQ-WEB-011-S01 : Grille à solution unique → contrôles actifs en mode DIFFÉRÉ
      Given une grille à solution unique
      When la partie s'affiche
      Then le bouton de validation affiche « Validation : DIFFÉRÉ » et « Indice ? » est actif
    @limite @ui
    Scenario: REQ-WEB-011-S02 : Grille sans solution unique → contrôles désactivés
      Given une grille à plusieurs solutions
      When la partie s'affiche
      Then le bouton de validation affiche « Validation : OFF » et est désactivé ; « Indice ? » reste actif mais ne contrôle pas les erreurs (REQ-WEB-033)

  Rule: The UI shall let the player switch between immediate and deferred mode at any time

    @nominal @ui
    Scenario: REQ-WEB-011-S03 : Le bouton alterne DIFFÉRÉ et IMMÉDIAT
      Given le mode DIFFÉRÉ
      When je touche deux fois le bouton de validation
      Then le mode passe à IMMÉDIAT puis revient à DIFFÉRÉ

  Rule: The UI shall display every wrong placed digit in dark red on a light red background in immediate mode, including errors already present when switching, and never flag givens or candidates

    @nominal @ui
    Scenario: REQ-WEB-011-S04 : Chiffre faux posé en mode IMMÉDIAT → case rouge
      Given le mode IMMÉDIAT
      When je pose un chiffre différent de la solution
      Then la case est signalée en rouge et annoncée « erreur » aux lecteurs d'écran, alors qu'un chiffre juste ne l'est pas
    @nominal @ui
    Scenario: REQ-WEB-011-S05 : Bascule vers IMMÉDIAT avec une erreur en place → signalée
      Given le mode DIFFÉRÉ et un chiffre faux en place
      When je passe en mode IMMÉDIAT
      Then la case erronée est signalée
    @nominal @ui
    Scenario: REQ-WEB-011-S06 : Retour en DIFFÉRÉ → plus de rouge
      Given le mode IMMÉDIAT et une case erronée
      When je repasse en mode DIFFÉRÉ
      Then aucune case n'est signalée
    @limite @ui
    Scenario: REQ-WEB-011-S07 : Énoncés et candidats jamais signalés
      Given le mode IMMÉDIAT, des candidats remplis et un chiffre faux joué
      When la grille s'affiche
      Then seule la case du chiffre faux joué est signalée

  Rule: The UI shall locate the first error on request in either mode, without changing the grid or the history

    @nominal @ui
    Scenario: REQ-WEB-011-S08 : « Indice ? » (depuis la v1.12, REQ-WEB-033) sélectionne la première erreur
      Given deux chiffres posés, dont un faux
      When je touche « Indice ? » (depuis la v1.12, REQ-WEB-033)
      Then la case erronée est sélectionnée, le message donne le chiffre posé et le chiffre attendu, et l'historique n'a pas changé
    @limite @ui
    Scenario: REQ-WEB-011-S09 : Erreur absente de l'historique → trouvée quand même
      Given une partie ouverte sans historique qui contient deux chiffres faux
      When je touche « Indice ? » (depuis la v1.12, REQ-WEB-033)
      Then la première case erronée par ordre de grille est sélectionnée
    @limite @ui
    Scenario: REQ-WEB-011-S10 : Aucune erreur → message dédié
      Given aucun chiffre faux
      When je touche « Indice ? » (depuis la v1.12, REQ-WEB-033)
      Then le message indique qu'aucune erreur n'est détectée
    @limite @ui
    Scenario: REQ-WEB-011-S11 : Élimination fautive → message sans changer la sélection
      Given un candidat solution retiré d'une case par le joueur
      When je touche « Indice ? » (depuis la v1.12, REQ-WEB-033)
      Then le message nomme le candidat et la case, et la sélection ne change pas

  Rule: The engine shall find the first error as the Python version does: in the order of the moves, then in grid order, skipping errors already corrected

    @nominal
    Scenario: REQ-WEB-011-S12 : Première erreur dans l'ordre des coups
      Given un chiffre faux posé en dernière case, puis un autre en première case
      When je cherche la première erreur
      Then c'est le chiffre posé le premier qui est signalé, avec le chiffre attendu
    @limite
    Scenario: REQ-WEB-011-S13 : Erreur déjà corrigée
      Given un chiffre faux remplacé par le bon chiffre
      When je cherche la première erreur
      Then aucune erreur n'est détectée
    @robustesse
    Scenario: REQ-WEB-011-S14 : La recherche ne modifie rien
      Given une partie avec un chiffre faux
      When je cherche la première erreur et les cases fausses
      Then le contenu enregistré de la partie est identique avant et après

<!-- ============================================================ -->
<!-- REQ-WEB-012 : Réinitialiser la grille à l'énoncé             -->
<!-- Catégorie : Web                                              -->
<!-- Priorité  : Should                                           -->
<!-- Statut    : Testé                                            -->
<!-- Lié à     : REQ-UI-006, REQ-DOM-003, REQ-TRV-001, REQ-WEB-010 -->
<!-- ============================================================ -->
Feature: Repartir de l'énoncé sans le ressaisir
  En tant que joueur, je veux revenir à l'énoncé d'un clic depuis le menu et repartir d'une partie vierge, historique compris
  (comportement de la v1.4 ; jusqu'à la v1.3, la réinitialisation était un coup annulable).

  Rule: The UI shall restore only the given digits, erase every played digit, candidate and exclusion, and clear the whole undo and redo history, after asking for confirmation

    @nominal @ui
    Scenario: REQ-WEB-012-S01 : Réinitialiser garde l'énoncé et efface tout le reste, historique compris
      Given une partie avec des valeurs jouées, des candidats, des candidats retirés et un historique
      When j'ouvre le menu, je touche « Réinitialiser » et je confirme
      Then seuls les chiffres de l'énoncé restent, l'historique est vide (Annuler et Rétablir sont grisés), le menu se referme et un message l'annonce

    @nominal @ui
    Scenario: REQ-WEB-012-S02 : La réinitialisation ne se défait pas
      Given une grille réinitialisée
      When je regarde Annuler et Rétablir
      Then ils sont grisés et la partie d'avant n'est plus récupérable

    @limite @ui
    Scenario: REQ-WEB-012-S03 : Grille déjà à l'énoncé
      Given une grille sans aucun coup ni historique
      When je touche « Réinitialiser »
      Then le message indique qu'elle est déjà à son état initial, sans demande de confirmation

    @limite @ui
    Scenario: REQ-WEB-012-S04 : Les candidats retirés à la main sont oubliés
      Given un candidat retiré à la main puis la grille réinitialisée
      When je lance la Touche magique
      Then ce candidat est de nouveau présent

    @limite @ui
    Scenario: REQ-WEB-012-S05 : Confirmation refusée
      Given une partie avec des coups
      When je touche « Réinitialiser » et je refuse la confirmation
      Then la grille, les candidats et l'historique restent inchangés

    @limite @ui
    Scenario: REQ-WEB-012-S06 : Historique seul à effacer
      Given une grille revenue à l'énoncé par Annuler, avec des coups rétablissables
      When je touche « Réinitialiser » et je confirme
      Then l'historique est vidé et le message annonce la réinitialisation

<!-- ============================================================ -->
<!-- REQ-WEB-013 : Mode Candidat (cycle d'un chiffre)             -->
<!-- Catégorie : Web                                              -->
<!-- Priorité  : Should                                           -->
<!-- Statut    : Testé                                           -->
<!-- Lié à     : REQ-UI-007, REQ-SOL-014, REQ-SOL-002, REQ-SOL-003, REQ-WEB-008, REQ-WEB-010 -->
<!-- ============================================================ -->

Feature: Évaluer un chiffre en un toucher
  En tant que joueur, je veux, comme avec le tableau de suivi de la version Python, toucher un chiffre pour remplir ses
  candidats, appliquer ses pointages (paires et triplets alignés) et poser ses hidden singles, sans choisir de case.

  Rule: The engine shall run the cycle of one digit like the Python version: fill its allowed candidates, apply its pointing eliminations and place its hidden singles until nothing changes

    @nominal
    Scenario: REQ-WEB-013-S01 : Parité avec Python, chiffre par chiffre
      Given les 8 grilles de la fixture engine-runs
      When j'évalue les chiffres 1 à 9 l'un après l'autre, comme la première passe de la Touche magique
      Then les candidats ajoutés, les pointages et les hidden singles de chaque chiffre sont ceux de Python
    @nominal
    Scenario: REQ-WEB-013-S02 : Un seul coup annulable au libellé de Python
      Given une grille d'énoncé
      When j'évalue le chiffre 5, puis une seconde fois, puis j'annule
      Then l'historique a une entrée « Cycle candidats & singles (5) », la seconde évaluation sans effet n'en ajoute pas, et Annuler retrouve la grille
    @limite
    Scenario: REQ-WEB-013-S03 : Un candidat retiré à la main n'est pas remis
      Given le chiffre 3 évalué puis un de ses candidats retiré à la main
      When j'évalue de nouveau le chiffre 3
      Then ce candidat reste absent

  Rule: The UI shall offer a third mode, Candidat, in which touching a digit evaluates that digit on the whole grid

    @nominal @ui
    Scenario: REQ-WEB-013-S04 : Toucher un chiffre en mode Candidat
      Given le mode Candidat, sans case sélectionnée
      When je touche le chiffre 5
      Then les candidats du 5 sont remplis, ses pointages appliqués et ses hidden singles posés, les autres chiffres ne sont pas évalués, l'historique gagne une entrée et un message donne le compte
    @nominal @ui
    Scenario: REQ-WEB-013-S05 : La dernière case posée est sélectionnée
      Given le mode Candidat
      When un chiffre touché pose des hidden singles
      Then la dernière case posée est sélectionnée et le message nomme les cases
    @limite @ui
    Scenario: REQ-WEB-013-S06 : Rien à faire
      Given un chiffre déjà évalué
      When je le touche de nouveau
      Then le message indique « aucun changement, historique inchangé » et l'historique n'a pas d'entrée de plus
    @nominal @ui
    Scenario: REQ-WEB-013-S07 : Le chiffre évalué est mis en évidence
      Given le mode Candidat et le chiffre 5 évalué
      When je regarde le pavé et la grille
      Then la touche 5 est enfoncée et les candidats 5 sont mis en évidence ; en quittant le mode Candidat, plus rien ne l'est
    @nominal @ui
    Scenario: REQ-WEB-013-S08 : Clavier et Annuler
      Given le mode Candidat
      When j'appuie sur la touche 7 du clavier, puis sur Annuler
      Then les candidats du 7 apparaissent, puis disparaissent

<!-- ============================================================ -->
<!-- REQ-WEB-014 : Réduction ligne → bloc (pointage dans l'autre sens) -->
<!-- Catégorie : Web                                              -->
<!-- Priorité  : Should                                           -->
<!-- Statut    : Testé                                           -->
<!-- Lié à     : REQ-SOL-003, REQ-WEB-008, REQ-WEB-013            -->
<!-- ============================================================ -->

Feature: Retirer d'un bloc le chiffre qu'une ligne ou une colonne y enferme
  En tant que joueur, je veux que la Touche magique et le mode Candidat appliquent aussi le pointage dans l'autre sens, afin de ne pas
  laisser des candidats évidemment faux : si dans une ligne (ou une colonne) un chiffre n'a plus que des places situées dans un même
  bloc, ce chiffre est dans ce bloc, sur cette ligne, et il est retiré des autres cases du bloc.

  Rule: The engine shall remove a digit from the other cells of a box when all its candidate places in a row or column are in that box, in the full evaluation and in the cycle of a digit

    @nominal
    Scenario: REQ-WEB-014-S01 : Cas de Maestro102-82 : le 2 de la ligne 6
      Given Maestro102-82 après la Touche magique, où le 2 n'a que L6C4 et L6C6 dans la ligne 6
      When l'évaluation s'achève
      Then le 2 est retiré de L5C4 et L5C6 et ne reste, dans le bloc central, qu'en L6C4 et L6C6
    @nominal
    Scenario: REQ-WEB-014-S02 : Lignes et colonnes
      Given un chiffre enfermé dans un bloc par une ligne, puis par une colonne
      When je cherche la réduction
      Then les cases du bloc hors de la ligne, ou hors de la colonne, sont retirées
    @limite
    Scenario: REQ-WEB-014-S03 : Rien à retirer
      Given une ligne dont les places débordent du bloc, une ligne qui n'a qu'une place, un bloc sans autre place
      When je cherche la réduction
      Then aucune élimination n'est trouvée
    @nominal
    Scenario: REQ-WEB-014-S04 : Cycle d'un chiffre
      Given Maestro102-82
      When j'évalue le chiffre 2 avec la réduction, puis sans
      Then la réduction ne retire jamais moins de candidats que le seul pointage
    @nominal
    Scenario: REQ-WEB-014-S05 : Jamais de chiffre solution retiré
      Given les 9 grilles de data et Maestro102-82
      When je lance l'évaluation complète
      Then chaque valeur posée est celle de la solution et chaque case vide garde son chiffre solution parmi ses candidats
    @limite
    Scenario: REQ-WEB-014-S06 : Désactivée, le comportement est celui de Python v2.3
      Given l'option de réduction désactivée
      When je lance l'évaluation complète sur Maestro102-82
      Then L5C4 et L5C6 gardent le 2, et les fixtures de parité de la Touche magique, du cycle d'un chiffre et des Naked Singles restent identiques à celles de Python
    @nominal @ui
    Scenario: REQ-WEB-014-S07 : La Touche magique retire ces candidats à l'écran
      Given Maestro102-82 à l'écran
      When je touche « Touche magique »
      Then L6C4 et L6C6 gardent le candidat 2 et L5C4 et L5C6 ne l'ont plus

<!-- ============================================================ -->
<!-- REQ-WEB-015 : Naked Pair, Hidden Pair, Naked Triple, Hidden Triple (moteur) -->
<!-- Catégorie : Web                                              -->
<!-- Priorité  : Must                                             -->
<!-- Statut    : Testé                                            -->
<!-- Lié à     : REQ-SOL-004, REQ-SOL-005, REQ-SOL-006, REQ-SOL-007, REQ-WEB-003 -->
<!-- ============================================================ -->
Feature: Trouver un indice de paire ou de triplet
  En tant que joueur, je veux que le moteur web trouve les mêmes indices que la version Python pour les paires et triplets nus et
  cachés, afin de les retrouver à l'identique : titre, explication, cases mises en avant, candidats à éliminer et liens.

  Rule: The engine shall find the same Naked Pair, Hidden Pair, Naked Triple and Hidden Triple hint as Python v2.3, with the same title, explanation, focus cells, eliminations and links

    @nominal
    Scenario: REQ-WEB-015-S01 : Parité du Naked Pair
      Given les 157 positions de la fixture de parité
      When je cherche un Naked Pair dans chacune
      Then l'indice est identique à celui de Python (ou absent comme en Python), avec deux liens forts, un par chiffre de la paire

    @nominal
    Scenario: REQ-WEB-015-S02 : Parité du Hidden Pair
      Given les 157 positions de la fixture de parité
      When je cherche un Hidden Pair dans chacune
      Then l'indice est identique à celui de Python, éliminations par case puis par chiffre croissant, avec deux liens forts

    @nominal
    Scenario: REQ-WEB-015-S03 : Parité du Naked Triple
      Given les 157 positions de la fixture de parité
      When je cherche un Naked Triple dans chacune
      Then l'indice est identique à celui de Python, sans lien

    @nominal
    Scenario: REQ-WEB-015-S04 : Parité du Hidden Triple
      Given les 157 positions de la fixture de parité
      When je cherche un Hidden Triple dans chacune
      Then l'indice est identique à celui de Python, sans lien

    @nominal
    Scenario: REQ-WEB-015-S05 : Parité avec un chiffre imposé
      Given les variantes de la fixture où un chiffre est imposé
      When je cherche chacune des quatre techniques en imposant ce chiffre
      Then l'indice est identique à celui de Python : seuls sont retenus les groupes qui contiennent ce chiffre

    @limite
    Scenario: REQ-WEB-015-S06 : Une paire ou un triplet sans élimination n'est pas un indice
      Given une paire nue dont les chiffres n'existent dans aucune autre case de la maison
      When je cherche un Naked Pair
      Then aucun indice n'est trouvé

    @limite
    Scenario: REQ-WEB-015-S07 : Grille sans candidats
      Given une grille dont aucune case n'a de candidats
      When je cherche chacune des quatre techniques
      Then aucun indice n'est trouvé

    @nominal
    Scenario: REQ-WEB-015-S08 : Triplet nu aux cases de deux ou trois candidats
      Given trois cases d'une ligne de candidats {1,2}, {2,3} et {1,3}
      When je cherche un Naked Triple
      Then les chiffres 1, 2 et 3 sont éliminés des autres cases de la ligne

    @nominal
    Scenario: REQ-WEB-015-S09 : Appliquer un indice
      Given un indice d'élimination
      When je l'applique
      Then chaque candidat éliminé est retiré et mémorisé comme exclusion, en un seul coup annulable portant le titre de l'indice

    @limite
    Scenario: REQ-WEB-015-S10 : Appliquer un indice périmé
      Given un indice dont les candidats ont déjà été retirés
      When je l'applique
      Then la grille et l'historique restent inchangés

<!-- ============================================================ -->
<!-- REQ-WEB-016 : Chercher et valider un indice de technique (écran de jeu) -->
<!-- Catégorie : Web                                              -->
<!-- Priorité  : Must                                             -->
<!-- Statut    : Testé                                            -->
<!-- Lié à     : REQ-WEB-015                                      -->
<!-- ============================================================ -->
Feature: Chercher, lire et valider un indice
  En tant que joueur, je veux choisir une technique, voir où elle s'applique et la valider d'un geste, afin d'apprendre la méthode
  en la voyant sur ma grille, comme avec « Valider le coup » de la version Python.

  Rule: The game screen shall let the player choose a technique, show its hint on the grid with an explanation, and apply it as one undoable move

    @nominal @ui
    Scenario: REQ-WEB-016-S01 : Choisir une technique et chercher
      Given une grille avec candidats où une paire nue élimine des candidats
      When je choisis « Naked Pair » dans la liste des techniques et je touche « Chercher »
      Then l'explication de l'indice s'affiche et le bouton « Valider le coup » devient actif

    @nominal @ui
    Scenario: REQ-WEB-016-S02 : L'indice est visible sur la grille
      Given un indice affiché
      When je regarde la grille
      Then les cases de l'indice sont en jaune, les cases où des candidats seront éliminés en vert, et ces candidats sont cerclés de rouge

    @nominal @ui
    Scenario: REQ-WEB-016-S03 : Valider le coup
      Given un indice affiché
      When je touche « Valider le coup »
      Then les candidats sont retirés, le message dit « <titre> appliqué (<n> action(s)). », l'indice disparaît et Annuler compte un coup de plus

    @nominal @ui
    Scenario: REQ-WEB-016-S04 : Annuler un indice validé
      Given un indice validé
      When je touche Annuler
      Then les candidats éliminés reviennent en un seul coup

    @limite @ui
    Scenario: REQ-WEB-016-S05 : Aucun indice
      Given une grille avec candidats sans indice pour la technique choisie
      When je touche « Chercher »
      Then le message dit « Aucun indice détecté pour <technique>. » et rien n'est surligné

    @limite @ui
    Scenario: REQ-WEB-016-S06 : Grille sans candidats
      Given une grille sans aucun candidat
      When je touche « Chercher »
      Then le message ajoute d'annoter la grille ou de lancer la Touche magique

    @limite @ui
    Scenario: REQ-WEB-016-S07 : L'indice ne survit pas à un autre coup
      Given un indice affiché
      When je pose un chiffre, annote, annule, rétablis, change de technique ou lance une aide
      Then l'indice, son surlignage et le bouton « Valider le coup » disparaissent

    @nominal @ui
    Scenario: REQ-WEB-016-S08 : Les quatre techniques sont proposées
      Given l'écran de jeu
      When j'ouvre la liste des techniques
      Then elle propose Naked Pair, Hidden Pair, Naked Triple et Hidden Triple

<!-- ============================================================ -->
<!-- REQ-WEB-017 : Unique Rectangle, Hidden Rectangle, BUG+1 (moteur) -->
<!-- Catégorie : Web                                              -->
<!-- Priorité  : Must                                             -->
<!-- Statut    : Testé                                            -->
<!-- Lié à     : REQ-SOL-011, REQ-SOL-012, REQ-SOL-013, REQ-SOL-021, REQ-WEB-015 -->
<!-- ============================================================ -->
Feature: Trouver un indice de rectangle ou de BUG+1
  En tant que joueur, je veux que le moteur web trouve les mêmes indices Unique Rectangle, Hidden Rectangle et BUG+1 que la version
  Python, afin de les retrouver à l'identique. Ces trois techniques supposent que la grille a une solution unique.

  Rule: The engine shall find the same Unique Rectangle, Hidden Rectangle and BUG+1 hint as Python v2.3, with the same title, explanation, focus cells, placements, eliminations and links

    @nominal
    Scenario: REQ-WEB-017-S01 : Parité du Unique Rectangle
      Given les 157 positions de la fixture de parité
      When je cherche un Unique Rectangle (types 1 et 2) dans chacune
      Then l'indice est identique à celui de Python, ou absent comme en Python

    @nominal
    Scenario: REQ-WEB-017-S02 : Parité du Hidden Rectangle
      Given les 157 positions de la fixture de parité
      When je cherche un Hidden Rectangle dans chacune
      Then l'indice est identique à celui de Python, avec ses quatre liens forts

    @nominal
    Scenario: REQ-WEB-017-S03 : Parité du BUG+1
      Given les 157 positions de la fixture de parité
      When je cherche un BUG+1 dans chacune
      Then l'indice est identique à celui de Python : une pose, sans élimination

    @nominal
    Scenario: REQ-WEB-017-S04 : Parité avec un chiffre imposé
      Given les variantes de la fixture où un chiffre est imposé
      When je cherche chacune des trois techniques en imposant ce chiffre
      Then l'indice est identique à celui de Python

    @nominal
    Scenario: REQ-WEB-017-S05 : Unique Rectangle Type 1
      Given un rectangle sur deux blocs dont trois coins sont {1,2} et le quatrième {1,2,5}
      When je cherche un Unique Rectangle
      Then 1 et 2 sont éliminés du quatrième coin

    @nominal
    Scenario: REQ-WEB-017-S06 : Unique Rectangle Type 2
      Given un rectangle sur deux blocs dont deux coins sont {1,2} et deux coins alignés {1,2,5}, et une case de leur ligne avec le 5
      When je cherche un Unique Rectangle
      Then le 5 est éliminé des cases qui voient les deux coins en plus

    @limite
    Scenario: REQ-WEB-017-S07 : Rectangle dans un seul bloc ou sans élimination
      Given un rectangle dans un seul bloc, puis un rectangle dont le quatrième coin n'a pas les chiffres de la paire
      When je cherche un Unique Rectangle
      Then aucun indice n'est trouvé

    @nominal
    Scenario: REQ-WEB-017-S08 : BUG+1 est une pose
      Given une position de la fixture où toutes les cases vides ont deux candidats sauf une qui en a trois
      When j'applique l'indice BUG+1
      Then le chiffre est posé dans la case, en un seul coup annulable

    @limite
    Scenario: REQ-WEB-017-S09 : Deux cases à trois candidats
      Given une grille dont deux cases ont trois candidats
      When je cherche un BUG+1
      Then aucun indice n'est trouvé

<!-- ============================================================ -->
<!-- REQ-WEB-018 : Indices de rectangle et de BUG+1 dans l'écran de jeu -->
<!-- Catégorie : Web                                              -->
<!-- Priorité  : Must                                             -->
<!-- Statut    : Testé                                            -->
<!-- Lié à     : REQ-WEB-016, REQ-WEB-017                         -->
<!-- ============================================================ -->
Feature: Chercher et valider un rectangle ou un BUG+1
  En tant que joueur, je veux retrouver ces trois techniques dans la liste des techniques, afin de les chercher et de les valider
  comme les paires et les triplets.

  Rule: The game screen shall offer Unique Rectangle, Hidden Rectangle and BUG+1, and apply a BUG+1 hint by placing the digit

    @nominal @ui
    Scenario: REQ-WEB-018-S01 : La liste des techniques
      Given l'écran de jeu
      When j'ouvre la liste des techniques
      Then elle propose aussi Unique Rectangle, Hidden Rectangle et BUG+1

    @nominal @ui
    Scenario: REQ-WEB-018-S02 : Unique Rectangle à l'écran
      Given une grille avec un Unique Rectangle Type 1
      When je choisis Unique Rectangle, je cherche, puis je valide le coup
      Then les quatre coins sont en jaune, puis les deux chiffres sont retirés du coin en plus, en un coup annulable

    @nominal @ui
    Scenario: REQ-WEB-018-S03 : BUG+1 pose le chiffre
      Given une position BUG+1
      When je choisis BUG+1, je cherche, puis je valide le coup
      Then la case est en jaune avec l'explication, le chiffre est posé, la case est sélectionnée et le message dit « BUG+1 (d en LxCy) appliqué »

    @nominal @ui
    Scenario: REQ-WEB-018-S04 : Annuler un BUG+1
      Given un BUG+1 validé
      When je touche Annuler
      Then la case redevient vide avec ses candidats

<!-- ============================================================ -->
<!-- REQ-WEB-019 : X-Wing, Swordfish, Sashimi X-Wing (moteur)     -->
<!-- Catégorie : Web                                              -->
<!-- Priorité  : Must                                             -->
<!-- Statut    : Testé                                            -->
<!-- Lié à     : REQ-SOL-010, REQ-SOL-018, REQ-SOL-020, REQ-WEB-015 -->
<!-- ============================================================ -->
Feature: Trouver un indice de poisson
  En tant que joueur, je veux que le moteur web trouve les mêmes indices X-Wing, Swordfish et Sashimi X-Wing que la version Python,
  afin de les retrouver à l'identique : titre, explication, cases mises en avant et candidats à éliminer.

  Rule: The engine shall find the same X-Wing, Swordfish and Sashimi X-Wing hint as Python v2.3, with the same title, explanation, focus cells and eliminations

    @nominal
    Scenario: REQ-WEB-019-S01 : Parité du X-Wing
      Given les 157 positions de la fixture de parité
      When je cherche un X-Wing dans chacune
      Then l'indice est identique à celui de Python, ou absent comme en Python

    @nominal
    Scenario: REQ-WEB-019-S02 : Parité du Swordfish
      Given les 157 positions de la fixture de parité
      When je cherche un Swordfish dans chacune
      Then l'indice est identique à celui de Python, ou absent comme en Python

    @nominal
    Scenario: REQ-WEB-019-S03 : Parité du Sashimi X-Wing
      Given les 157 positions de la fixture de parité
      When je cherche un Sashimi X-Wing dans chacune
      Then l'indice est identique à celui de Python, ou absent comme en Python

    @nominal
    Scenario: REQ-WEB-019-S04 : Parité avec un chiffre imposé
      Given les variantes de la fixture où un chiffre est imposé
      When je cherche chacune des trois techniques en imposant ce chiffre
      Then l'indice est identique à celui de Python

    @nominal
    Scenario: REQ-WEB-019-S05 : X-Wing sur des lignes
      Given un chiffre qui n'a que deux places, dans les mêmes deux colonnes, sur deux lignes, et une autre place dans l'une de ces colonnes
      When je cherche un X-Wing
      Then le chiffre est éliminé de cette autre place, et l'explication nomme les lignes et les colonnes

    @nominal
    Scenario: REQ-WEB-019-S06 : Swordfish sur des lignes
      Given un chiffre dont les places sur trois lignes tiennent dans trois colonnes, et une autre place dans l'une de ces colonnes
      When je cherche un Swordfish
      Then le chiffre est éliminé de cette autre place

    @limite
    Scenario: REQ-WEB-019-S07 : Poisson sans élimination
      Given un X-Wing dont les colonnes n'ont aucune autre place pour le chiffre
      When je cherche un X-Wing
      Then aucun indice n'est trouvé

    @limite
    Scenario: REQ-WEB-019-S08 : Grille sans candidats
      Given une grille dont aucune case n'a de candidats
      When je cherche chacune des trois techniques
      Then aucun indice n'est trouvé

<!-- ============================================================ -->
<!-- REQ-WEB-020 : Suggestion de la Touche magique et poissons à l'écran -->
<!-- Catégorie : Web                                              -->
<!-- Priorité  : Must                                             -->
<!-- Statut    : Testé                                            -->
<!-- Lié à     : REQ-WEB-008, REQ-WEB-016, REQ-WEB-019            -->
<!-- ============================================================ -->
Feature: Quand la Touche magique ne trouve plus rien, suggérer la technique qui permet d'avancer
  En tant que joueur, je veux que la Touche magique, quand elle n'a plus rien à ajouter, cherche la technique la plus simple qui
  fasse progresser la grille et me propose de la chercher, afin de savoir quoi essayer ensuite sans parcourir toute la liste.

  Rule: The engine shall find the simplest technique that makes progress, by increasing complexity, without changing the board

    @nominal
    Scenario: REQ-WEB-020-S01 : Ordre de complexité
      Given les 157 positions de la fixture de parité
      When je cherche la prochaine étape
      Then c'est la première de Hidden Single, Naked Single, Naked Pair, Hidden Pair, Naked Triple, Hidden Triple, X-Wing, Swordfish, Sashimi X-Wing, Unique Rectangle, Hidden Rectangle, BUG+1 dont l'indice existe dans la fixture, ou aucune

    @limite
    Scenario: REQ-WEB-020-S02 : Grille sans candidats
      Given une grille sans aucun candidat
      When je cherche la prochaine étape
      Then aucune étape n'est trouvée

    @limite
    Scenario: REQ-WEB-020-S03 : La recherche ne modifie pas la grille
      Given une position de la fixture
      When je cherche la prochaine étape
      Then la grille est identique avant et après

  Rule: The game screen shall offer the suggested technique when the magic touch finds nothing more to add, and shall offer the three fish techniques in its list

    @nominal @ui
    Scenario: REQ-WEB-020-S04 : La Touche magique suggère une technique (bouton remplacé par la présélection, REQ-WEB-025-S03)
      Given une grille évaluée où la Touche magique n'a plus rien à ajouter et où une technique permet d'avancer
      When je touche « Touche magique »
      Then le message annonce qu'il n'y a plus rien à ajouter et nomme la technique suggérée, avec un bouton « Chercher <technique> »

    @nominal @ui
    Scenario: REQ-WEB-020-S05 : Chercher la technique suggérée (remplacé par REQ-WEB-025-S04)
      Given une technique suggérée
      When je touche « Chercher <technique> »
      Then la technique est choisie dans la liste, l'indice s'affiche avec son explication et « Valider le coup » devient actif

    @limite @ui
    Scenario: REQ-WEB-020-S06 : Aucune technique ne permet d'avancer
      Given une grille évaluée où aucune technique disponible ne trouve d'indice
      When je touche « Touche magique »
      Then le message dit qu'aucune technique disponible ne permet d'avancer, sans bouton de suggestion

    @limite @ui
    Scenario: REQ-WEB-020-S07 : Pas de suggestion quand la Touche magique a travaillé
      Given une grille où la Touche magique ajoute des candidats
      When je touche « Touche magique »
      Then le message est le compte rendu habituel, sans suggestion

    @limite @ui
    Scenario: REQ-WEB-020-S08 : La suggestion ne survit pas à un autre coup (sans objet depuis REQ-WEB-025 : la liste garde sa valeur)
      Given une technique suggérée
      When je pose un chiffre, annote, annule ou lance une aide
      Then la suggestion disparaît

    @nominal @ui
    Scenario: REQ-WEB-020-S09 : Suggestion d'un single (remplacé par REQ-WEB-025-S05)
      Given une grille où la Touche magique n'a plus rien à ajouter mais où un Naked Single existe
      When je touche « Touche magique »
      Then le message nomme Naked Single et le bouton « Lancer Naked Single » le pose comme le bouton d'aide

    @nominal @ui
    Scenario: REQ-WEB-020-S10 : Les poissons sont dans la liste
      Given l'écran de jeu
      When j'ouvre la liste des techniques
      Then elle propose X-Wing, Swordfish et Sashimi X-Wing, de la plus simple à la plus complexe

<!-- ============================================================ -->
<!-- REQ-WEB-021 : Naked Single et Hidden Single comme indices à valider -->
<!-- Catégorie : Web                                              -->
<!-- Priorité  : Must                                             -->
<!-- Statut    : Testé                                            -->
<!-- Lié à     : REQ-SOL-001, REQ-SOL-002, REQ-WEB-009, REQ-WEB-016, REQ-WEB-020 -->
<!-- ============================================================ -->
Feature: Illustrer un single avant de le poser
  En tant que joueur, je veux que Naked Single et Hidden Single montrent la solution et attendent « Valider le coup », comme les autres
  techniques et comme dans la version Python, afin de comprendre chaque pose au lieu de voir la grille se remplir d'un coup.

  Rule: The engine shall find the same Naked Single and Hidden Single hint as Python v2.3, with the same title, explanation, focus cells and placement

    @nominal
    Scenario: REQ-WEB-021-S01 : Parité des deux singles
      Given les 157 positions de la fixture de parité et leurs variantes à chiffre imposé
      When je cherche un Naked Single, puis un Hidden Single
      Then l'indice est identique à celui de Python : titre « Naked Single (d) » ou « Hidden Single (d) », explication, case ou maison mise en avant, une pose et aucune élimination

  Rule: The game screen shall show a single as a hint and place its digit only on « Valider le coup », in one undoable move

    @nominal @ui
    Scenario: REQ-WEB-021-S02 : Le bouton illustre, il ne pose pas
      Given des candidats remplis et un Hidden Single
      When je choisis Hidden Single dans la liste des techniques et je touche « Chercher » (depuis la v1.6, REQ-WEB-025)
      Then l'explication s'affiche, la maison est surlignée en jaune, la case où le chiffre sera posé en vert avec son chiffre mis en évidence, « Valider le coup » est actif et rien n'est posé

    @nominal @ui
    Scenario: REQ-WEB-021-S03 : Valider pose un seul chiffre
      Given un single illustré
      When je touche « Valider le coup »
      Then le chiffre est posé, la case est sélectionnée, le message dit « <titre> appliqué (1 action). », l'indice disparaît et Annuler retire ce chiffre en un seul coup

    @limite @ui
    Scenario: REQ-WEB-021-S04 : Aucun single
      Given une grille sans candidat, puis après la Touche magique
      When je choisis Naked Single dans la liste et je touche « Chercher »
      Then le message invite à lancer la Touche magique ou à annoter la première fois, et dit « Aucun indice détecté pour Naked Single. » la seconde, sans rien poser

    @nominal @ui
    Scenario: REQ-WEB-021-S05 : Les singles sont dans la liste des techniques
      Given l'écran de jeu
      When j'ouvre la liste des techniques
      Then Hidden Single et Naked Single en sont les deux premières entrées (depuis la v1.6, il n'y a plus de bouton séparé, REQ-WEB-025)

    @nominal @ui
    Scenario: REQ-WEB-021-S06 : La suggestion de la Touche magique passe par l'indice
      Given une grille évaluée où un Naked Single existe
      When je touche « Touche magique » puis « Chercher » (la liste est déjà sur Naked Single, REQ-WEB-025)
      Then le single est illustré et attend « Valider le coup », comme toute autre technique

<!-- ============================================================ -->
<!-- REQ-WEB-022 : XY-Wing, XYZ-Wing, X-Chain (moteur)            -->
<!-- Catégorie : Web                                              -->
<!-- Priorité  : Must                                             -->
<!-- Statut    : Testé                                            -->
<!-- Lié à     : REQ-SOL-008, REQ-SOL-009, REQ-SOL-019, REQ-SOL-015, REQ-WEB-015 -->
<!-- ============================================================ -->
Feature: Trouver un indice d'aile ou de chaîne
  En tant que joueur, je veux que le moteur web trouve les mêmes indices XY-Wing, XYZ-Wing et X-Chain que la version Python, afin de
  les retrouver à l'identique : titre, explication, cases mises en avant, candidats à éliminer et liens de la chaîne.

  Rule: The engine shall find the same XY-Wing, XYZ-Wing and X-Chain hint as Python v2.3, with the same title, explanation, focus cells, eliminations and links

    @nominal
    Scenario: REQ-WEB-022-S01 : Parité du XY-Wing et du XYZ-Wing
      Given les 157 positions de la fixture de parité
      When je cherche un XY-Wing, puis un XYZ-Wing, dans chacune
      Then l'indice est identique à celui de Python, ou absent comme en Python

    @nominal
    Scenario: REQ-WEB-022-S02 : Parité de la X-Chain
      Given les 157 positions de la fixture de parité
      When je cherche une X-Chain dans chacune
      Then l'indice est identique à celui de Python : la même chaîne (la plus courte, puis celle qui élimine le plus), les mêmes liens forts et faibles et les mêmes éliminations

    @nominal
    Scenario: REQ-WEB-022-S03 : Parité avec un chiffre imposé
      Given les variantes de la fixture où un chiffre est imposé
      When je cherche chacune des trois techniques en imposant ce chiffre
      Then l'indice est identique à celui de Python

    @nominal
    Scenario: REQ-WEB-022-S04 : XY-Wing
      Given un pivot {1,2}, une pince {1,3} dans sa ligne, une pince {2,3} dans sa colonne et une case voyant les deux pinces avec le 3
      When je cherche un XY-Wing
      Then le 3 est éliminé de cette case, et l'explication nomme le pivot et les pinces

    @nominal
    Scenario: REQ-WEB-022-S05 : XYZ-Wing, et case qui ne voit pas le pivot
      Given un pivot {1,2,3} et les mêmes pinces, puis une case qui voit les deux pinces sans voir le pivot
      When je cherche un XYZ-Wing et un XY-Wing
      Then le XYZ-Wing élimine les cases qui voient aussi le pivot ; la case qui ne voit pas le pivot n'est éliminée que par le XY-Wing

    @limite
    Scenario: REQ-WEB-022-S06 : Aile sans élimination
      Given des pinces sans case commune portant le chiffre, ou des pinces dont le chiffre commun diffère
      When je cherche un XY-Wing
      Then aucun indice n'est trouvé

    @nominal
    Scenario: REQ-WEB-022-S07 : Forme de la X-Chain
      Given une position de la fixture avec une X-Chain
      When je lis l'indice
      Then les liens alternent fort, faible, fort…, leur nombre est impair et au moins 3, la liste des cases compte un lien de plus, et l'explication écrit la chaîne avec « = » pour un lien fort et « - » pour un lien faible

    @limite
    Scenario: REQ-WEB-022-S08 : Grille sans candidats
      Given une grille dont aucune case n'a de candidats
      When je cherche chacune des trois techniques
      Then aucun indice n'est trouvé

<!-- ============================================================ -->
<!-- REQ-WEB-023 : Ailes et chaînes dans l'écran de jeu           -->
<!-- Catégorie : Web                                              -->
<!-- Priorité  : Must                                             -->
<!-- Statut    : Testé                                            -->
<!-- Lié à     : REQ-WEB-016, REQ-WEB-020, REQ-WEB-022            -->
<!-- ============================================================ -->
Feature: Chercher et valider une aile ou une chaîne
  En tant que joueur, je veux retrouver XY-Wing, XYZ-Wing et X-Chain dans la liste des techniques et dans la suggestion de la Touche
  magique, afin de les chercher et de les valider comme les autres.

  Rule: The game screen shall offer XY-Wing, XYZ-Wing and X-Chain between X-Wing and Swordfish, show the cells of the pattern, and apply them as one undoable move

    @nominal @ui
    Scenario: REQ-WEB-023-S01 : Ordre de la liste
      Given l'écran de jeu
      When j'ouvre la liste des techniques
      Then XY-Wing, XYZ-Wing et X-Chain sont entre X-Wing et Swordfish

    @nominal @ui
    Scenario: REQ-WEB-023-S02 : XY-Wing à l'écran
      Given une grille avec un XY-Wing
      When je choisis XY-Wing, je cherche, puis je valide le coup
      Then le pivot et les deux pinces sont en jaune, la case touchée en vert avec son 3 cerclé, puis le 3 est retiré en un coup annulable

    @nominal @ui
    Scenario: REQ-WEB-023-S03 : X-Chain à l'écran
      Given une position de la fixture avec une X-Chain
      When je choisis X-Chain et je cherche
      Then toutes les cases de la chaîne sont en jaune, les cases touchées en vert, et l'explication écrit la chaîne

    @nominal @ui
    Scenario: REQ-WEB-023-S04 : La suggestion de la Touche magique couvre les nouvelles techniques
      Given une grille évaluée où seule une aile ou une chaîne permet d'avancer
      When je touche « Touche magique »
      Then le message suggère cette technique avec un bouton « Chercher <technique> »

<!-- ============================================================ -->
<!-- REQ-WEB-024 : Visualiser le chiffre et les liens d'un indice -->
<!-- Catégorie : Web                                              -->
<!-- Priorité  : Should                                           -->
<!-- Statut    : Testé                                            -->
<!-- Lié à     : REQ-SOL-015, REQ-SOL-009, REQ-SOL-010, REQ-SOL-018, REQ-SOL-020, REQ-WEB-016, REQ-WEB-022 -->
<!-- ============================================================ -->
Feature: Voir le chiffre et les liens d'un indice
  En tant que joueur, je veux que l'indice d'un poisson ou d'une chaîne matérialise le chiffre concerné et trace ses liens forts et
  faibles sur la grille, comme la version Python le fait pour la X-Chain, afin de suivre le raisonnement au lieu de le déduire du texte.
  Le X-Wing, le Swordfish et le Sashimi X-Wing gagnent en plus des liens que Python ne trace pas.

  Rule: The engine shall give the digit and the strong and weak links to draw for the X-Wing, Swordfish and Sashimi X-Wing hints, without changing the links that Python exports

    @nominal
    Scenario: REQ-WEB-024-S01 : Le lien est fort quand la maison n'a que deux places
      Given deux cases d'une même ligne qui sont les deux seules places du chiffre dans cette ligne
      When je cherche le lien entre elles
      Then le lien est fort et nomme la ligne ; s'il y avait une troisième place dans la ligne, il serait faible

    @nominal
    Scenario: REQ-WEB-024-S02 : X-Wing
      Given un X-Wing sur le chiffre 1, lignes L1 et L5, colonnes C3 et C7, la colonne C3 portant une autre place du 1 et la colonne C7 aucune
      When je lis l'indice
      Then le chiffre est 1 ; les liens tracés sont deux liens forts dans les lignes de base, un lien faible dans la colonne C3 et un lien fort dans la colonne C7 ; les liens exportés par Python (aucun) ne changent pas

    @nominal
    Scenario: REQ-WEB-024-S03 : Swordfish
      Given un Swordfish sur trois lignes
      When je lis l'indice
      Then le chiffre est connu et les cases consécutives de chaque ligne de base et de chaque colonne de couverture sont reliées

    @nominal
    Scenario: REQ-WEB-024-S04 : Sashimi X-Wing
      Given un Sashimi X-Wing avec un aileron
      When je lis l'indice
      Then les deux cases de la ligne pleine sont reliées, la case de la colonne du coin est reliée au coin, et le coin est relié à chaque aileron

    @nominal
    Scenario: REQ-WEB-024-S05 : X-Chain
      Given une X-Chain
      When je lis l'indice
      Then le chiffre est celui de la chaîne et les liens à tracer sont ceux de la chaîne

    @limite
    Scenario: REQ-WEB-024-S06 : Parité conservée
      Given les 157 positions de la fixture de parité
      When je cherche chaque technique
      Then les champs exportés par Python (titre, explication, cases, éliminations, liens) restent identiques

  Rule: The game screen shall mark the digit in the cells of the hint and draw its links over the grid, strong links as solid red lines, weak links as dashed blue lines, with a legend

    @nominal @ui
    Scenario: REQ-WEB-024-S07 : Le chiffre est matérialisé
      Given un X-Wing affiché sur le chiffre 1
      When je regarde les cases de l'indice
      Then le candidat 1 y est mis en évidence, et les candidats à éliminer restent cerclés de rouge

    @nominal @ui
    Scenario: REQ-WEB-024-S08 : Les liens sont tracés
      Given un X-Wing ou une X-Chain affiché
      When je regarde la grille
      Then chaque lien est un trait entre les deux candidats : plein et rouge pour un lien fort, pointillé et bleu pour un lien faible, avec un anneau à chaque extrémité

    @nominal @ui
    Scenario: REQ-WEB-024-S09 : Légende
      Given un indice avec des liens
      When je regarde sous l'explication
      Then une légende explique le trait plein rouge et le pointillé bleu ; elle n'apparaît pas pour un indice sans lien

    @limite @ui
    Scenario: REQ-WEB-024-S10 : Les liens disparaissent avec l'indice
      Given un indice avec des liens affiché
      When je valide le coup, change de technique ou joue autre chose
      Then les traits, les anneaux et la légende disparaissent

    @limite @ui
    Scenario: REQ-WEB-024-S11 : Les liens ne gênent pas la saisie
      Given un indice avec des liens affiché
      When je touche une case de la grille
      Then la case est sélectionnée comme sans indice

<!-- ============================================================ -->
<!-- REQ-WEB-025 : Aides compactes et suggestion par présélection -->
<!-- Catégorie : Web                                              -->
<!-- Priorité  : Should                                           -->
<!-- Statut    : Testé                                            -->
<!-- Lié à     : REQ-WEB-008, REQ-WEB-016, REQ-WEB-020, REQ-WEB-021 -->
<!-- ============================================================ -->
Feature: Une zone d'aides plus compacte
  En tant que joueur, je veux la liste des techniques à côté de la Touche magique, sans boutons en double pour les singles, et que
  la Touche magique, quand elle ne trouve plus rien, choisisse elle-même la bonne technique dans la liste, afin de gagner de la place
  et de n'avoir qu'à toucher « Chercher ». Depuis la v1.6, cette présélection remplace le bouton « Chercher <technique> » de REQ-WEB-020.

  Rule: The game screen shall put the Magic touch and the technique list side by side, with « Chercher » and « Valider le coup » on the next line, and no separate Naked Single or Hidden Single button

    @nominal @ui
    Scenario: REQ-WEB-025-S01 : Touche magique et liste côte à côte
      Given l'écran de jeu
      When je regarde les aides à la résolution
      Then le groupe contient la Touche magique et la liste des techniques, et aucun bouton Naked Single ni Hidden Single

    @nominal @ui
    Scenario: REQ-WEB-025-S02 : Chercher et Valider le coup sous les aides
      Given l'écran de jeu
      When je regarde la ligne sous les aides
      Then elle contient « Chercher » et « Valider le coup » ; Naked Single et Hidden Single restent des entrées de la liste

  Rule: The game screen shall, when the Magic touch finds nothing to add, select in the technique list the simplest technique that makes progress and say so in the message, without a suggestion button

    @nominal @ui
    Scenario: REQ-WEB-025-S03 : La liste est prépositionnée
      Given une grille évaluée où la Touche magique n'a plus rien à ajouter et où une technique permet d'avancer
      When je touche « Touche magique »
      Then la liste se place sur cette technique, le message dit « Technique suggérée : <technique> » et invite à toucher « Chercher », sans bouton de plus, la grille et l'historique étant inchangés

    @nominal @ui
    Scenario: REQ-WEB-025-S04 : Chercher montre l'indice de la technique choisie
      Given la liste prépositionnée par la Touche magique
      When je touche « Chercher »
      Then l'indice de cette technique s'affiche avec son explication et « Valider le coup » devient actif

    @nominal @ui
    Scenario: REQ-WEB-025-S05 : Un single peut être suggéré
      Given une grille évaluée où la Touche magique n'a plus rien à ajouter mais où un Naked Single existe
      When je touche « Touche magique » puis « Chercher »
      Then la liste est sur Naked Single et le single est illustré, en attente de « Valider le coup »

    @limite @ui
    Scenario: REQ-WEB-025-S06 : Aucune technique ne permet d'avancer
      Given une grille évaluée où aucune technique disponible ne trouve d'indice
      When je touche « Touche magique »
      Then le message le dit et la liste garde la technique choisie par le joueur

    @limite @ui
    Scenario: REQ-WEB-025-S07 : La Touche magique a travaillé
      Given une grille où la Touche magique ajoute des candidats
      When je touche « Touche magique »
      Then la liste garde la technique choisie par le joueur et le message est le compte rendu habituel

    @limite @ui
    Scenario: REQ-WEB-025-S08 : Le joueur garde la main
      Given la liste prépositionnée par la Touche magique
      When je choisis une autre technique dans la liste, puis je touche « Chercher »
      Then c'est l'autre technique qui est cherchée

<!-- ============================================================ -->
<!-- REQ-WEB-026 : ALS-XZ, AIC, AIC groupée (moteur)              -->
<!-- Catégorie : Web                                              -->
<!-- Priorité  : Must                                             -->
<!-- Statut    : Testé                                            -->
<!-- Lié à     : REQ-SOL-017, REQ-SOL-022, REQ-SOL-023, REQ-SOL-015, REQ-WEB-003, REQ-WEB-022 -->
<!-- ============================================================ -->
Feature: Trouver un indice d'ALS-XZ, d'AIC ou d'AIC groupée
  En tant que joueur, je veux que le moteur web trouve les mêmes indices ALS-XZ, AIC et AIC groupée que la version Python v2.5, afin de
  les retrouver à l'identique : titre, explication, cases mises en avant, candidats à éliminer et liens de la chaîne. Les fixtures de
  parité sont désormais exportées depuis le tag v2.5 de la version Python.

  Rule: The parity fixtures shall be exported from Python v2.5 and cover the 19 techniques of its engine, group links included

    @nominal
    Scenario: REQ-WEB-026-S01 : Fixtures v2.5
      Given l'exporteur lancé sur le dépôt Python au tag v2.5
      When je lis le manifeste et les positions
      Then le tag est v2.5, les 19 techniques sont dans l'ordre du moteur, chacune a au moins une position productive, et les liens d'une AIC groupée gardent les cases de leurs groupes

    @limite
    Scenario: REQ-WEB-026-S02 : Les techniques déjà portées restent identiques
      Given les nouvelles fixtures
      When je relance les tests de parité des techniques déjà portées
      Then ils passent sans modification de la logique

  Rule: The engine shall find the same ALS-XZ, AIC and grouped AIC hint as Python v2.5, with the same title, explanation, focus cells, eliminations and links

    @nominal
    Scenario: REQ-WEB-026-S03 : Parité de l'ALS-XZ
      Given les positions de la fixture de parité
      When je cherche un ALS-XZ dans chacune
      Then l'indice est identique à celui de Python : même paire d'ensembles (le moins de cases, puis le plus d'éliminations), mêmes éliminations, pas de lien

    @nominal
    Scenario: REQ-WEB-026-S04 : Parité de l'AIC
      Given les positions de la fixture de parité
      When je cherche une AIC dans chacune
      Then l'indice est identique à celui de Python : même chaîne (la plus courte, puis celle qui élimine le plus), mêmes liens forts et faibles, y compris entre deux chiffres d'une même case

    @nominal
    Scenario: REQ-WEB-026-S05 : Parité de l'AIC groupée
      Given les positions de la fixture de parité
      When je cherche une AIC groupée dans chacune
      Then l'indice est identique à celui de Python : même chaîne contenant au moins un groupe, mêmes liens avec leurs groupes de cases, mêmes éliminations

    @nominal
    Scenario: REQ-WEB-026-S06 : Le chiffre imposé est ignoré
      Given une position et un chiffre imposé
      When je cherche chacune des trois techniques
      Then l'indice est celui de la recherche sans chiffre, comme en Python

    @nominal
    Scenario: REQ-WEB-026-S07 : ALS-XZ construit
      Given deux cases {1,3} d'une même colonne et une troisième case {1,5} de cette colonne
      When je cherche un ALS-XZ
      Then le 1 est éliminé de la troisième case, et l'explication nomme les deux ensembles, le chiffre restreint et la case

    @limite
    Scenario: REQ-WEB-026-S08 : Forme d'une AIC
      Given une position de la fixture avec une AIC
      When je lis l'indice
      Then les liens alternent fort, faible, fort…, leur nombre est impair, au moins 3 et au plus 10, la chaîne ne repasse pas par un candidat, et l'explication écrit « chiffre@case » avec « = » pour un lien fort et « - » pour un lien faible

    @limite
    Scenario: REQ-WEB-026-S09 : Forme d'une AIC groupée
      Given une position de la fixture avec une AIC groupée
      When je lis l'indice
      Then un des nœuds au moins est un groupe de deux ou trois cases alignées d'un bloc, et les nœuds de la chaîne ne se recouvrent pas

    @limite
    Scenario: REQ-WEB-026-S10 : Aucun indice
      Given une grille sans candidats, puis une grille vide dont tous les candidats sont présents
      When je cherche chacune des trois techniques
      Then aucun indice n'est trouvé

    @nominal
    Scenario: REQ-WEB-026-S11 : Aucune élimination fausse
      Given les neuf grilles de la fixture de parité résolues pas à pas : Touche magique, puis la technique la plus simple qui avance, jusqu'à la fin
      When j'applique chaque indice trouvé
      Then aucun chiffre de la solution n'est éliminé

<!-- ============================================================ -->
<!-- REQ-WEB-027 : ALS-XZ, AIC et AIC groupée dans l'écran de jeu -->
<!-- Catégorie : Web                                              -->
<!-- Priorité  : Must                                             -->
<!-- Statut    : Testé                                            -->
<!-- Lié à     : REQ-WEB-016, REQ-WEB-024, REQ-WEB-025, REQ-WEB-026 -->
<!-- ============================================================ -->
Feature: Chercher et valider une chaîne ou un ensemble presque verrouillé
  En tant que joueur, je veux retrouver ALS-XZ, AIC et AIC groupée dans la liste des techniques et voir leur chaîne tracée sur la grille,
  y compris les liens entre deux chiffres d'une même case et les nœuds de plusieurs cases.

  Rule: The game screen shall offer ALS-XZ, AIC and grouped AIC after BUG+1, in the engine order, and apply them as one undoable move

    @nominal @ui
    Scenario: REQ-WEB-027-S01 : Ordre de la liste
      Given l'écran de jeu
      When j'ouvre la liste des techniques
      Then ALS-XZ, AIC et AIC groupée sont les trois dernières entrées, après BUG+1, dans cet ordre

    @nominal @ui
    Scenario: REQ-WEB-027-S02 : ALS-XZ à l'écran
      Given une grille avec deux ensembles presque verrouillés
      When je choisis ALS-XZ, je cherche, puis je valide le coup
      Then les cases des deux ensembles sont en jaune, les cases touchées en vert, les candidats éliminés cerclés de rouge, puis ils sont retirés en un coup annulable

    @nominal @ui
    Scenario: REQ-WEB-027-S03 : AIC à l'écran
      Given une position de la fixture avec une AIC
      When je choisis AIC et je cherche
      Then les liens de la chaîne sont tracés, ceux qui relient deux chiffres d'une même case l'étant à l'intérieur de la case, et l'explication écrit la chaîne

    @nominal @ui
    Scenario: REQ-WEB-027-S04 : AIC groupée à l'écran
      Given une position de la fixture avec une AIC groupée
      When je choisis AIC groupée et je cherche
      Then chaque nœud de groupe est matérialisé par un anneau sur chacune de ses cases, reliées entre elles par un trait fin, et le lien part du milieu du groupe

    @limite @ui
    Scenario: REQ-WEB-027-S05 : Pas de chiffre unique mis en évidence
      Given une AIC qui change de chiffre en cours de route
      When je regarde les cases de la chaîne
      Then aucun chiffre n'est mis en évidence à part les extrémités des liens, cerclées

    @nominal @ui
    Scenario: REQ-WEB-027-S06 : La Touche magique peut suggérer ces techniques
      Given une grille évaluée où seule l'une de ces techniques permet d'avancer
      When je touche « Touche magique »
      Then la liste se place sur cette technique et le message la nomme

<!-- ============================================================ -->
<!-- REQ-WEB-028 : ALS-XY-Wing et Sue de Coq (moteur)             -->
<!-- Catégorie : Web                                              -->
<!-- Priorité  : Should                                           -->
<!-- Statut    : Testé                                            -->
<!-- Lié à     : REQ-SOL-023, REQ-WEB-026                         -->
<!-- ============================================================ -->
Feature: Trouver un indice d'ALS-XY-Wing ou de Sue de Coq
  En tant que joueur, je veux que l'assistant trouve aussi les ALS-XY-Wing et les Sue de Coq. Ces deux techniques n'existent pas dans
  la version Python v2.5 : il n'y a donc pas de fixture de parité. Leur justesse est établie par des cas construits, par la vérification
  qu'aucune solution n'est jamais éliminée sur les positions des fixtures et sur des résolutions pas à pas, et par une recherche
  indépendante du chiffre imposé.

  Rule: The engine shall find an ALS-XY-Wing from three disjoint almost locked sets A, B and C where A and B share a restricted common digit X, B and C share a restricted common digit Y different from X, and A and C share a digit Z different from X and Y

    @nominal
    Scenario: REQ-WEB-028-S01 : ALS-XY-Wing construit
      Given trois cases bivaluées A {1,2}, B {2,3}, C {3,4} dont A voit B et B voit C, un chiffre Z commun à A et C, et une case qui voit A et C avec ce chiffre
      When je cherche un ALS-XY-Wing
      Then le chiffre Z est éliminé de cette case, et l'explication nomme les trois ensembles, les deux chiffres restreints et le chiffre éliminé

    @nominal
    Scenario: REQ-WEB-028-S02 : Forme d'un ALS-XY-Wing trouvé
      Given les positions des fixtures de parité
      When je lis chaque ALS-XY-Wing trouvé
      Then les trois ensembles n'ont aucune case commune et les chiffres X, Y et Z sont trois chiffres distincts

    @nominal
    Scenario: REQ-WEB-028-S03 : Positions réelles
      Given les positions des fixtures de parité
      When je cherche un ALS-XY-Wing dans chacune
      Then il y en a au moins cinquante, trouvés en moins d'une seconde chacun

    @nominal
    Scenario: REQ-WEB-028-S04 : Forme d'un Sue de Coq trouvé
      Given les positions des fixtures de parité
      When je lis chaque Sue de Coq trouvé
      Then le croisement compte 2 ou 3 cases, l'ensemble de la ligne est hors du bloc, celui du bloc hors de la ligne, leurs chiffres sont disjoints et le croisement porte exactement autant de chiffres que les cases des trois groupes

  Rule: The engine shall find a Sue de Coq from the empty cells I at the crossing of a box and a line, an almost locked set A in the rest of the line and an almost locked set B in the rest of the box, when the digits of I are exactly as many as the cells of I, A and B together

    @nominal
    Scenario: REQ-WEB-028-S05 : Sue de Coq construit
      Given deux cases d'un croisement bloc-ligne portant {1,2,3,4}, une case {1,2} dans le reste de la ligne et une case {3,4} dans le reste du bloc
      When je cherche un Sue de Coq
      Then 1 et 2 sont éliminés des autres cases de la ligne, 3 et 4 des autres cases du bloc, et l'explication nomme le croisement et les deux ensembles

    @nominal
    Scenario: REQ-WEB-028-S06 : Chiffre en trop dans le croisement
      Given un croisement de trois cases dont les candidats comptent un chiffre de plus que ceux des deux ensembles
      When je cherche un Sue de Coq
      Then ce chiffre en trop est éliminé du reste de la ligne et du reste du bloc

    @limite
    Scenario: REQ-WEB-028-S07 : Ensembles aux chiffres communs
      Given des ensembles de la ligne et du bloc qui ont un chiffre en commun
      When je cherche un Sue de Coq
      Then ils ne sont pas retenus

    @limite
    Scenario: REQ-WEB-028-S08 : Nombre de chiffres du croisement
      Given un croisement dont le nombre de chiffres ne vaut pas le nombre de ses cases plus celles des deux ensembles
      When je cherche un Sue de Coq
      Then aucun indice n'est trouvé

  Rule: The engine shall never eliminate a digit of the solution with these two techniques, shall ignore the digit asked for, and shall find nothing on a grid without candidates

    @nominal
    Scenario: REQ-WEB-028-S09 : Aucune solution éliminée
      Given les positions cohérentes des fixtures de parité (celles où chaque case garde le chiffre de sa solution) et les étapes de la résolution de neuf grilles
      When je cherche un ALS-XY-Wing et un Sue de Coq
      Then aucun chiffre de la solution n'est éliminé par les indices trouvés

    @limite
    Scenario: REQ-WEB-028-S10 : Grille sans candidats ou pleine de candidats
      Given une grille sans candidats, puis une grille vide dont tous les candidats sont présents
      When je cherche chacune des deux techniques
      Then aucun indice n'est trouvé

    @limite
    Scenario: REQ-WEB-028-S11 : Chiffre imposé ignoré
      Given une position avec un indice et un chiffre imposé
      When je cherche la technique en imposant ce chiffre
      Then l'indice est celui de la recherche sans chiffre

<!-- ============================================================ -->
<!-- REQ-WEB-029 : ALS-XY-Wing et Sue de Coq dans l'écran de jeu  -->
<!-- Catégorie : Web                                              -->
<!-- Priorité  : Should                                           -->
<!-- Statut    : Testé                                            -->
<!-- Lié à     : REQ-WEB-016, REQ-WEB-025, REQ-WEB-028            -->
<!-- ============================================================ -->
Feature: Chercher et valider un ALS-XY-Wing ou un Sue de Coq
  En tant que joueur, je veux retrouver ces deux techniques dans la liste, voir les ensembles concernés et valider l'indice comme les autres.

  Rule: The game screen shall offer Sue de Coq before ALS-XZ and ALS-XY-Wing right after it, and apply them as one undoable move

    @nominal @ui
    Scenario: REQ-WEB-029-S01 : Ordre de la liste
      Given l'écran de jeu
      When j'ouvre la liste des techniques
      Then Sue de Coq est juste avant ALS-XZ et ALS-XY-Wing juste après, par ordre de complexité croissante

    @nominal @ui
    Scenario: REQ-WEB-029-S02 : Sue de Coq à l'écran
      Given une grille avec un Sue de Coq
      When je choisis Sue de Coq, je cherche, puis je valide le coup
      Then les cases du croisement et des deux ensembles sont en jaune, les cases touchées en vert, les candidats éliminés cerclés de rouge, puis retirés en un coup annulable

    @nominal @ui
    Scenario: REQ-WEB-029-S03 : ALS-XY-Wing à l'écran
      Given une grille avec un ALS-XY-Wing
      When je choisis ALS-XY-Wing, je cherche, puis je valide le coup
      Then les cases des trois ensembles sont en jaune, la case touchée en vert, le candidat éliminé cerclé de rouge, puis retiré en un coup annulable

    @nominal @ui
    Scenario: REQ-WEB-029-S04 : La Touche magique peut les suggérer
      Given une grille évaluée où l'une de ces techniques est la plus simple qui avance
      When je touche « Touche magique »
      Then la liste se place sur cette technique

<!-- ============================================================ -->
<!-- REQ-WEB-030 : Unique Rectangle Type 4 (paire conjuguée)      -->
<!-- Catégorie : Web                                              -->
<!-- Priorité  : Should                                           -->
<!-- Statut    : Testé                                            -->
<!-- Lié à     : REQ-SOL-011, REQ-SOL-012, REQ-WEB-017, REQ-WEB-024 -->
<!-- ============================================================ -->
Feature: Unique Rectangle Type 4
  En tant que joueur, je veux que l'assistant reconnaisse le Unique Rectangle de type 4, afin de ne pas laisser passer des rectangles
  comme celui de L2C4, L2C6, L4C4 et L4C6 : deux cases {2,6} en L2C4 et L2C6, et en L4C4 et L4C6 un 6 qui n'a plus que ces deux places dans
  la ligne (lien fort). Un 2 dans L4C4 ou L4C6 forcerait le 6 dans l'autre case et dans les deux cases du dessus un motif mortel
  (deux solutions) : le 2 est retiré de L4C4 et de L4C6. La version Python ne connaît que les types 1 et 2 ; ce type est propre à la version
  web et reste sous le nom « Unique Rectangle » dans la liste. Comme les types 1 et 2, il suppose une solution unique.

  Rule: The engine shall, when Python's Unique Rectangle types 1 and 2 find nothing, find a rectangle on two boxes whose two floor cells hold exactly the pair {a, b} and whose two roof cells share a house where one digit of the pair has no other place than the two roof cells, and remove the other digit of the pair from both roof cells

    @nominal
    Scenario: REQ-WEB-030-S01 : Le cas de L2C4, L2C6, L4C4, L4C6
      Given les cases L2C4 et L2C6 {2,6}, L4C4 {1,2,5,6} et L4C6 {2,4,5,6}, et aucun autre 6 dans la ligne 4
      When je cherche un Unique Rectangle
      Then le 2 est éliminé de L4C4 et de L4C6, l'indice est un Type 4 {2, 6}, et l'explication nomme le rectangle, le chiffre conjugué et la maison

    @nominal
    Scenario: REQ-WEB-030-S02 : Lien fort dans une colonne
      Given le même motif tourné d'un quart de tour, avec le lien fort dans une colonne
      When je cherche un Unique Rectangle
      Then le 2 est éliminé des deux cases du toit

    @nominal
    Scenario: REQ-WEB-030-S03 : L'autre chiffre de la paire
      Given le même motif où c'est le 2 qui n'a plus que les deux places du toit
      When je cherche un Unique Rectangle
      Then le 6 est éliminé des deux cases du toit

    @limite
    Scenario: REQ-WEB-030-S04 : Pas de lien fort
      Given le même motif avec un troisième 6 dans la ligne 4 et dans le bloc des deux cases du toit
      When je cherche un Unique Rectangle
      Then aucun indice n'est trouvé

    @limite
    Scenario: REQ-WEB-030-S05 : Rectangle dans un seul bloc ou dont les cases du toit ne se voient pas
      Given un rectangle dans un seul bloc, puis un rectangle dont les cases de la paire sont en diagonale
      When je cherche un Unique Rectangle
      Then aucun indice n'est trouvé

    @limite
    Scenario: REQ-WEB-030-S06 : Les types 1 et 2 gardent la priorité et la parité avec Python
      Given les positions des fixtures de parité
      When je cherche un Unique Rectangle
      Then l'indice est celui de Python quand Python en trouve un ; quand Python n'en trouve pas, il n'y en a pas, ou c'est un Type 4

    @nominal
    Scenario: REQ-WEB-030-S07 : Aucune solution éliminée
      Given les positions cohérentes des fixtures de parité et les étapes de la résolution de neuf grilles
      When je cherche un Unique Rectangle de type 4
      Then aucun chiffre de la solution n'est éliminé

    @nominal @ui
    Scenario: REQ-WEB-030-S08 : À l'écran
      Given le motif de L2C4, L2C6, L4C4 et L4C6
      When je choisis Unique Rectangle, je cherche, puis je valide le coup
      Then les quatre cases sont en jaune, le lien fort du 6 entre L4C4 et L4C6 est tracé en rouge avec le 6 mis en évidence, les 2 de L4C4 et L4C6 sont cerclés de rouge, puis retirés en un coup annulable

<!-- ============================================================ -->
<!-- REQ-WEB-031 : Unique Rectangle étendu (six cases)            -->
<!-- Catégorie : Web                                              -->
<!-- Priorité  : Should                                           -->
<!-- Statut    : Testé                                            -->
<!-- Lié à     : REQ-SOL-011, REQ-WEB-017, REQ-WEB-030            -->
<!-- ============================================================ -->
Feature: Unique Rectangle étendu à trois lignes
  En tant que joueur, je veux que l'assistant reconnaisse le motif mortel de six cases (deux colonnes sur trois lignes, ou deux lignes sur
  trois colonnes), afin de ne pas laisser passer des cas comme celui-ci : L2C4 et L2C6 {2,6}, L4C4 et L4C6 {5,6}, L9C4 {2,5} et L9C6
  {2,4,5}. Si L9C6 valait 2 ou 5, ces six cases pourraient échanger leurs deux colonnes sans rien changer aux lignes, aux colonnes ni
  aux blocs : deux solutions. Par unicité de la solution, L9C6 ne peut être ni 2 ni 5. Ce motif n'existe pas dans la version Python ; il
  reste sous le nom « Unique Rectangle » dans la liste, comme le type 4. Il suppose une solution unique.

  Rule: The engine shall, when Python's Unique Rectangle types 1 and 2 and the type 4 find nothing, search six-cell patterns made of three lines and two crossing lines, and eliminate every digit of a cell that appears only in assignments of the six cells that could be swapped for another one without changing the digits of any row, column or box

    @nominal
    Scenario: REQ-WEB-031-S01 : Le cas de L9C6
      Given L2C4 et L2C6 {2,6}, L4C4 et L4C6 {5,6}, L9C4 {2,5} et L9C6 {2,4,5}
      When je cherche un Unique Rectangle
      Then le 2 et le 5 sont éliminés de L9C6, l'indice est un Unique Rectangle étendu {2, 5, 6} sur les six cases, et l'explication les nomme

    @nominal
    Scenario: REQ-WEB-031-S02 : Deux lignes sur trois colonnes
      Given le même motif tourné d'un quart de tour
      When je cherche un Unique Rectangle
      Then le 2 et le 5 sont éliminés de la case qui porte le 4

    @limite
    Scenario: REQ-WEB-031-S03 : Motif non mortel
      Given le même motif où L4C4 et L4C6 sont {5,7}, de sorte que les paires ne forment plus un triangle de trois chiffres
      When je cherche un Unique Rectangle
      Then aucun indice n'est trouvé

    @limite
    Scenario: REQ-WEB-031-S04 : Colonnes dans deux piles de blocs
      Given le même motif avec une colonne dans le bloc de gauche et une dans le bloc de droite
      When je cherche un Unique Rectangle
      Then aucun indice n'est trouvé, car l'échange changerait le contenu des blocs

    @limite
    Scenario: REQ-WEB-031-S05 : Motif déjà contradictoire
      Given le même motif où L9C6 n'a aussi que {2,5}
      When je cherche un Unique Rectangle
      Then aucun indice n'est trouvé : la grille serait invalide, et l'assistant ne retire pas tous les candidats d'une case

    @nominal
    Scenario: REQ-WEB-031-S06 : Priorité et parité avec Python
      Given les positions des fixtures de parité
      When je cherche un Unique Rectangle
      Then l'indice est celui de Python quand Python en trouve un ; sinon il n'y en a pas, ou c'est un type 4 ou un rectangle étendu

    @nominal
    Scenario: REQ-WEB-031-S07 : Aucune solution éliminée
      Given les positions cohérentes des fixtures de parité et les étapes de la résolution de neuf grilles
      When je cherche un Unique Rectangle étendu
      Then aucun chiffre de la solution n'est éliminé

    @nominal @ui
    Scenario: REQ-WEB-031-S08 : À l'écran
      Given le motif de L9C6
      When je choisis Unique Rectangle, je cherche, puis je valide le coup
      Then les six cases sont en jaune, les 2 et 5 de L9C6 sont cerclés de rouge, puis retirés en un coup annulable, et L9C6 n'a plus que le 4

<!-- ============================================================ -->
<!-- REQ-WEB-032 : Touche magique compacte et modifications mises en valeur -->
<!-- Catégorie : Web                                              -->
<!-- Priorité  : Should                                           -->
<!-- Statut    : Testé                                            -->
<!-- Lié à     : REQ-WEB-008, REQ-WEB-025                         -->
<!-- ============================================================ -->
Feature: Voir ce que la Touche magique vient de changer
  En tant que joueur, je veux un bouton de Touche magique plus petit, pour que la liste des techniques soit mieux affichée, et voir ce qu'elle
  vient de modifier quand ce n'est pas sa première utilisation, afin de repérer d'un coup d'œil les chiffres posés et les annotations changées.

  Rule: The game screen shall show the Magic touch as a compact wand-and-stars button that keeps its name for assistive technologies

    @nominal @ui
    Scenario: REQ-WEB-032-S01 : Bouton compact
      Given l'écran de jeu
      When je regarde la Touche magique
      Then le bouton affiche une baguette et des étoiles à la place du texte, garde le nom accessible « Touche magique » et une infobulle, et laisse plus de place à la liste des techniques

  Rule: The game screen shall, from the second use of the Magic touch in a game, highlight the digits it placed, the candidates it added and the candidates it removed, until the next action

    @nominal @ui
    Scenario: REQ-WEB-032-S02 : Première utilisation
      Given une partie où la Touche magique n'a jamais servi
      When je touche « Touche magique »
      Then rien n'est mis en valeur, puisque tous les candidats sont nouveaux

    @nominal @ui
    Scenario: REQ-WEB-032-S03 : Chiffres posés
      Given une partie où la Touche magique a déjà servi et où une nouvelle pose est possible
      When je touche « Touche magique »
      Then la case du chiffre posé est mise en valeur

    @nominal @ui
    Scenario: REQ-WEB-032-S04 : Candidats ajoutés et retirés
      Given une partie où la Touche magique a déjà servi et où elle ajoute et retire des candidats
      When je touche « Touche magique »
      Then les candidats ajoutés sont en vert, les candidats retirés restent visibles barrés en rouge, et une légende l'explique

    @limite @ui
    Scenario: REQ-WEB-032-S05 : La mise en valeur ne dure que jusqu'à l'action suivante
      Given des modifications mises en valeur
      When je pose un chiffre, annote, annule, rétablis, cherche une technique ou touche de nouveau la Touche magique
      Then la mise en valeur et la légende disparaissent (ou se limitent aux nouvelles modifications)

    @limite @ui
    Scenario: REQ-WEB-032-S06 : Rien à modifier
      Given une grille évaluée où la Touche magique n'a plus rien à faire
      When je touche « Touche magique »
      Then le message le dit et rien n'est mis en valeur

    @nominal @ui
    Scenario: REQ-WEB-032-S07 : Partie reprise
      Given une partie rouverte dont l'historique contient déjà une Touche magique
      When je touche « Touche magique »
      Then ses modifications sont mises en valeur

    @limite @ui
    Scenario: REQ-WEB-032-S08 : Historique effacé
      Given une partie réinitialisée, donc sans historique
      When je touche « Touche magique »
      Then c'est de nouveau une première utilisation, sans mise en valeur

<!-- ============================================================ -->
<!-- REQ-WEB-033 : Bouton « Indice ? » (erreur ou prochaine action) -->
<!-- Catégorie : Web                                              -->
<!-- Priorité  : Should                                           -->
<!-- Statut    : Testé                                            -->
<!-- Lié à     : REQ-WEB-011, REQ-WEB-020, REQ-WEB-025            -->
<!-- ============================================================ -->
Feature: Demander un indice
  En tant que joueur, je veux un bouton « Indice ? » qui signale mon erreur si j'en ai fait une et sinon me conseille la prochaine action,
  comme la Touche magique le fait quand elle ne trouve plus rien, mais sans passer par ses passes sur les hidden singles, afin d'être guidé sans
  que l'application joue à ma place. Il remplace « Où est mon erreur ? ».

  Rule: The game screen shall offer an « Indice ? » button, always enabled, in place of « Où est mon erreur ? »

    @nominal @ui
    Scenario: REQ-WEB-033-S01 : Le bouton remplace « Où est mon erreur ? »
      Given l'écran de jeu
      When je regarde la ligne de validation
      Then le bouton « Indice ? » est là, « Où est mon erreur ? » n'existe plus, et « Indice ? » reste actif même quand la validation est désactivée faute de solution unique

  Rule: The game screen shall, when the player made an error, select it and describe it exactly as « Où est mon erreur ? » did

    @nominal @ui
    Scenario: REQ-WEB-033-S02 : Chiffre faux
      Given un chiffre faux posé
      When je touche « Indice ? »
      Then la case est sélectionnée et le message donne le chiffre posé et le chiffre attendu, sans modifier la grille ni l'historique

    @limite @ui
    Scenario: REQ-WEB-033-S03 : Candidat solution retiré
      Given un candidat qui est la solution d'une case, retiré par le joueur
      When je touche « Indice ? »
      Then le message nomme le candidat et la case, et la sélection ne change pas

  Rule: The game screen shall, when there is no error, advise the next action without changing the grid: complete the annotations first if candidates are missing, then a single if there is one, then a pending pointing, then the simplest technique

    @nominal @ui
    Scenario: REQ-WEB-033-S04 : Candidats manquants
      Given aucune erreur et une grille à laquelle il manque des candidats (annotations incomplètes)
      When je touche « Indice ? »
      Then le message conseille de compléter les annotations, avec la Touche magique ou à la main, sans ton d'erreur, et rien n'est modifié

    @nominal @ui
    Scenario: REQ-WEB-033-S05 : Technique conseillée
      Given aucune erreur et des candidats à jour où une technique permet d'avancer
      When je touche « Indice ? »
      Then la liste se place sur la plus simple de ces techniques et le message la nomme en invitant à toucher « Chercher », la grille et l'historique restant inchangés

    @nominal @ui
    Scenario: REQ-WEB-033-S06 : Un single en attente est conseillé avant un pointage
      Given des candidats complets, un pointage encore à faire, et un Hidden Single (ou un Naked Single) à poser
      When je touche « Indice ? »
      Then le conseil est « Hidden Single » (ou « Naked Single »), et non de lancer la Touche magique pour le pointage

    @nominal @ui
    Scenario: REQ-WEB-033-S12 : Un pointage en attente passe avant les techniques plus complexes
      Given des candidats complets, un pointage encore à faire, et aucun single, la technique la plus simple étant plus complexe qu'un pointage
      When je touche « Indice ? »
      Then le message dit qu'un pointage est possible et conseille la Touche magique, la liste restant inchangée

    @limite @ui
    Scenario: REQ-WEB-033-S13 : Pointage en attente sans autre technique
      Given des candidats complets, un pointage encore à faire et aucune technique disponible
      When je touche « Indice ? »
      Then le message conseille la Touche magique pour le pointage plutôt que de dire qu'aucune technique n'avance

    @limite @ui
    Scenario: REQ-WEB-033-S07 : Aucune technique
      Given des candidats à jour où aucune technique disponible ne trouve d'indice
      When je touche « Indice ? »
      Then le message le dit et la liste garde le choix du joueur

    @limite @ui
    Scenario: REQ-WEB-033-S08 : Grille complète
      Given une grille remplie sans erreur
      When je touche « Indice ? »
      Then le message dit que la grille est complète

    @limite @ui
    Scenario: REQ-WEB-033-S09 : Sans solution unique
      Given une grille sans solution unique, donc sans contrôle d'erreur
      When je touche « Indice ? »
      Then le conseil de technique est donné comme d'habitude

    @limite @ui
    Scenario: REQ-WEB-033-S10 : L'indice précédent est effacé
      Given un indice de technique affiché
      When je touche « Indice ? »
      Then l'indice affiché disparaît et le nouveau conseil le remplace

  Rule: The engine shall be able to evaluate a copy of the grid without the hidden singles pass

    @nominal
    Scenario: REQ-WEB-033-S11 : Évaluation sans hidden singles
      Given une grille dont la Touche magique poserait des hidden singles
      When j'évalue une copie avec l'option sans hidden singles
      Then les candidats sont ajoutés et les pointages appliqués, mais aucun chiffre n'est posé

<!-- ============================================================ -->
<!-- REQ-WEB-034 : Explication d'une technique proposée (lien)    -->
<!-- Catégorie : Web                                              -->
<!-- Priorité  : Should                                           -->
<!-- Statut    : Testé                                            -->
<!-- Lié à     : REQ-WEB-025, REQ-WEB-033                         -->
<!-- ============================================================ -->
Feature: Ouvrir l'explication d'une technique proposée
  En tant que joueur, je veux que le nom d'une technique proposée par la Touche magique ou par « Indice ? » soit un lien vers une page qui
  l'explique, ouverte dans un nouvel onglet, afin de comprendre la technique avant de l'utiliser. Les pages viennent du site Sudoku Megastar
  (sudoku.megastar.fr) quand il en a une pour la technique, d'un autre site français sinon.

  Rule: The application shall know a page that explains each technique of the list, and shall use Sudoku Megastar when it has one

    @nominal
    Scenario: REQ-WEB-034-S01 : Une page par technique
      Given la liste des techniques
      When je cherche le lien de chacune
      Then toutes ont un lien https vers une page d'explication, la grande majorité sur sudoku.megastar.fr

    @nominal
    Scenario: REQ-WEB-034-S02 : Les pages de Sudoku Megastar
      Given les techniques que Sudoku Megastar explique
      When je regarde leur lien
      Then Hidden Single, Naked Pair, Hidden Pair, Naked Triple, Hidden Triple, X-Wing, XY-Wing, XYZ-Wing, X-Chain, Swordfish, Sashimi X-Wing, Unique Rectangle, Hidden Rectangle, BUG+1, Sue de Coq, ALS-XZ, ALS-XY-Wing et AIC pointent vers la page de ce site qui les traite, et le pointage vers sa page « Réductions (locked candidate) »

    @limite
    Scenario: REQ-WEB-034-S03 : Techniques sans page propre
      Given Naked Single, XYZ-Wing et AIC groupée
      When je regarde leur lien
      Then XYZ-Wing mène à la page XY-Wing de Sudoku Megastar, qui traite aussi le XYZ-Wing, AIC groupée à sa page AIC, et Naked Single à une page française d'un autre site, car Sudoku Megastar n'en a pas pour le Sudoku

  Rule: The game screen shall make the technique named in a suggestion a link opened in a new tab

    @nominal @ui
    Scenario: REQ-WEB-034-S04 : Suggestion de la Touche magique
      Given une grille évaluée où une technique permet d'avancer
      When je touche « Touche magique »
      Then le nom de la technique suggérée, dans le message, est un lien qui s'ouvre dans un nouvel onglet

    @nominal @ui
    Scenario: REQ-WEB-034-S05 : Conseil de « Indice ? »
      Given aucune erreur et une technique à conseiller
      When je touche « Indice ? »
      Then le nom de la technique conseillée est un lien vers son explication, dans un nouvel onglet

    @nominal @ui
    Scenario: REQ-WEB-034-S06 : Conseil de pointage
      Given un pointage en attente conseillé par « Indice ? »
      When je lis le message
      Then le mot « pointage » est un lien vers la page des réductions de Sudoku Megastar

    @limite @ui
    Scenario: REQ-WEB-034-S07 : Messages sans technique
      Given une erreur signalée, des candidats manquants, une grille complète ou aucune technique disponible
      When je lis le message
      Then il n'y a aucun lien

    @limite @ui
    Scenario: REQ-WEB-034-S08 : Le lien disparaît avec le message
      Given un message avec un lien
      When je fais une autre action, par exemple Chercher, poser un chiffre ou toucher Annuler
      Then le message suivant n'a pas de lien, sauf s'il en propose un lui-même

    @nominal @ui
    Scenario: REQ-WEB-034-S09 : Lien sûr et accessible
      Given un lien d'explication
      When je regarde ses attributs
      Then il s'ouvre dans un nouvel onglet sans donner accès à la page d'origine ni lui transmettre l'adresse (noopener, noreferrer), son texte est le nom de la technique et une infobulle nomme le site

<!-- ============================================================ -->
<!-- REQ-WEB-035 : Écran de jeu repensé (version 2.0)             -->
<!-- Catégorie : Web                                              -->
<!-- Priorité  : Should                                           -->
<!-- Statut    : Spécifié                                         -->
<!-- Lié à     : REQ-WEB-006, REQ-WEB-010, REQ-WEB-016, REQ-WEB-025, REQ-WEB-033 -->
<!-- ============================================================ -->
Feature: Un écran de jeu plus lisible et mieux organisé
  En tant que joueur, je veux un écran de jeu où l'on voit tout de suite où l'on est (barre d'application), où le message se lit juste sous la grille, où les
  commandes sont rangées par usage et où les actions principales se distinguent des autres, sur un téléphone comme sur un grand écran, sans rien changer à ce que
  font les boutons.

  Rule: The game screen shall have an application bar with the brand, the validation mode and the menu, and shall keep every control and its accessible name

    @nominal @ui
    Scenario: REQ-WEB-035-S01 : Barre d'application
      Given une partie en cours
      When je regarde le haut de l'écran
      Then une barre porte le logo et le nom de l'application, le bouton de validation (« Validation : … ») et le menu ☰, et tous les boutons gardent leur nom accessible (Annuler, Rétablir, Mode, Indice ?, chiffres, Effacer, Touche magique, liste Technique, Chercher, Valider le coup)

    @nominal @ui
    Scenario: REQ-WEB-035-S02 : Le message sous la grille
      Given une partie en cours
      When la Touche magique, un indice ou une recherche produit un message
      Then le message s'affiche dans une carte placée juste après la grille, avant les commandes, avec la légende des liens ou de la Touche magique quand elle s'applique

    @limite @ui
    Scenario: REQ-WEB-035-S03 : Carte de message vide
      Given une partie qui vient de s'ouvrir, sans message
      When je regarde sous la grille
      Then la carte existe, avec une invite discrète (« Touchez une case pour jouer, ou demandez un indice »), qui n'est pas annoncée comme un message par les lecteurs d'écran

    @nominal @ui
    Scenario: REQ-WEB-035-S04 : Commandes rangées par usage
      Given une partie en cours
      When je lis les commandes dans l'ordre
      Then viennent d'abord l'historique, le mode et « Indice ? », puis le pavé de chiffres, puis les aides (Touche magique et liste des techniques), puis « Chercher » et « Valider le coup »

    @nominal @ui
    Scenario: REQ-WEB-035-S05 : Actions principales distinguées
      Given une partie en cours
      When je regarde « Chercher », « Valider le coup » et la Touche magique
      Then « Chercher » est le bouton principal, « Valider le coup » prend la teinte de réussite quand un indice est affiché, et la Touche magique garde sa teinte propre

    @nominal @ui
    Scenario: REQ-WEB-035-S06 : Menu complété par le guide
      Given le menu ☰ ouvert
      When je lis ses entrées
      Then Enregistrer, Ouvrir, Réinitialiser, Nouvelle grille et « Guide d'utilisation » y figurent, ce dernier étant un lien (REQ-WEB-036)

  Rule: The game screen shall adapt its layout to the screen: one column on a phone, two columns (grid and controls) on a wide screen

    @nominal
    Scenario: REQ-WEB-035-S07 : Présentation adaptative
      Given les captures de l'écran de jeu sur un téléphone, une tablette et un ordinateur
      When je les compare
      Then le téléphone montre une colonne (barre, grille, message, commandes), l'ordinateur deux colonnes centrées (grille et message à gauche, commandes à droite), sans défilement horizontal ni zone vide démesurée

<!-- ============================================================ -->
<!-- REQ-WEB-036 : Accueil renouvelé et lien vers le guide d'utilisation -->
<!-- Catégorie : Web                                              -->
<!-- Priorité  : Should                                           -->
<!-- Statut    : Spécifié                                         -->
<!-- Lié à     : REQ-WEB-001, REQ-WEB-004, REQ-WEB-035            -->
<!-- ============================================================ -->
Feature: Un accueil qui explique et un guide à portée de main
  En tant que joueur, je veux un écran d'accueil qui dit ce que fait l'application et qui met en avant la bonne première action, et un lien vers le guide
  d'utilisation depuis l'accueil et depuis le jeu, afin de retrouver l'aide sans la chercher.

  Rule: The home screen shall present the application, put the most useful action first and keep every action and its name

    @nominal @ui
    Scenario: REQ-WEB-036-S01 : Présentation
      Given l'écran d'accueil
      When je le regarde
      Then il montre le logo, le nom « Assistant Sudoku », une phrase qui dit ce que fait l'application et la version

    @nominal @ui
    Scenario: REQ-WEB-036-S02 : Action principale
      Given l'accueil sans partie enregistrée, puis avec une partie enregistrée
      When je regarde le bouton principal
      Then c'est « Photographier une grille » dans le premier cas et « Reprendre la partie en cours » dans le second ; « Photographier une grille », « Choisir une image », « Saisir une grille » et « Ouvrir une sauvegarde » gardent leur nom et leur effet

  Rule: The application shall link to the user guide from the home screen and from the game menu, in a new tab

    @nominal @ui
    Scenario: REQ-WEB-036-S03 : Lien depuis l'accueil
      Given l'écran d'accueil
      When je cherche le guide
      Then un lien « Guide d'utilisation » mène à doc/USER_GUIDE.md du dépôt (https://github.com/gaelblet/Assistant-Sudoku-Gael/blob/main/doc/USER_GUIDE.md), s'ouvre dans un nouvel onglet avec noopener et noreferrer

    @nominal @ui
    Scenario: REQ-WEB-036-S04 : Lien depuis le jeu
      Given une partie en cours et le menu ☰ ouvert
      When je choisis « Guide d'utilisation »
      Then le même guide s'ouvre dans un nouvel onglet, le menu se referme et la partie n'est pas modifiée

    @limite @ui
    Scenario: REQ-WEB-036-S05 : Hors ligne
      Given un appareil sans connexion
      When je touche le lien du guide
      Then le navigateur annonce que la page est inaccessible, sans affecter le jeu, et le guide est décrit comme demandant une connexion

<!-- ============================================================ -->
<!-- REQ-WEB-037 : Charte visuelle et accessibilité de l'interface -->
<!-- Catégorie : Web                                              -->
<!-- Priorité  : Should                                           -->
<!-- Statut    : Spécifié                                         -->
<!-- Lié à     : REQ-WEB-035, REQ-WEB-036                         -->
<!-- ============================================================ -->
Feature: Une interface cohérente, tactile et accessible
  En tant que joueur, je veux une interface au style homogène (couleurs, formes, ombres), facile à toucher et à utiliser au clavier, qui respecte
  mes réglages de mouvement réduit, afin que l'application soit agréable et utilisable par tous.

  Rule: The style sheet shall define the visual identity once, as named design tokens, and every screen shall use it

    @nominal
    Scenario: REQ-WEB-037-S01 : Jetons de style
      Given la feuille de style
      When je la lis
      Then elle définit les couleurs de marque, de surface, de texte, de réussite, d'avertissement et d'erreur, les rayons et les ombres sous forme de variables, utilisées par l'accueil, la saisie et le jeu

  Rule: The interface shall be comfortable to touch and to use with a keyboard

    @nominal
    Scenario: REQ-WEB-037-S02 : Cibles tactiles
      Given la feuille de style
      When je lis la règle des boutons
      Then chaque bouton fait au moins 2,75 rem de haut (environ 44 px)

    @nominal
    Scenario: REQ-WEB-037-S03 : Focus visible
      Given la feuille de style
      When je la lis
      Then un contour de focus visible, bien contrasté, est défini pour les boutons, liens, listes et cases

    @nominal
    Scenario: REQ-WEB-037-S04 : Mouvement réduit
      Given la feuille de style
      When je la lis
      Then les transitions et animations sont supprimées pour les utilisateurs qui demandent un mouvement réduit

    @nominal @ui
    Scenario: REQ-WEB-037-S05 : Semantique conservée
      Given les écrans d'accueil, de saisie et de jeu
      When j'utilise un lecteur d'écran
      Then les repères restent : un titre de niveau 1 par écran, des groupes nommés pour les commandes, un message annoncé poliment (statut) et des icônes décoratives cachées

    @nominal
    Scenario: REQ-WEB-037-S06 : Contrastes
      Given les couleurs du texte et des boutons principaux
      When je calcule leur contraste avec leur fond
      Then il atteint au moins 4,5 pour 1 pour le texte courant et 3 pour 1 pour les grands textes et les contours

---
## 7. Caméra
<!-- ============================================================ -->
<!-- REQ-CAM-001 : Choisir ou prendre une photo de la grille      -->
<!-- Catégorie : Web                                              -->
<!-- Priorité  : Must                                             -->
<!-- Statut    : Testé                                           -->
<!-- Lié à     : REQ-CAM-002                                      -->
<!-- ============================================================ -->

Feature: Charger une grille à partir d'une photo
  En tant que joueur, je veux photographier une grille imprimée, ou choisir une capture d'écran, afin de ne
  pas la recopier à la main.

  Rule: The app shall let the user take a photo with the device camera or pick an image file, and shall process it entirely in the browser without sending it anywhere

    @nominal @ui
    Scenario: REQ-CAM-001-S01 : Prendre une photo avec l'appareil
      Given l'écran d'accueil sur un téléphone
      When je touche « Photographier une grille »
      Then l'appareil photo arrière s'ouvre directement

    @nominal @ui
    Scenario: REQ-CAM-001-S02 : Choisir une image existante
      Given l'écran d'accueil
      When je touche « Choisir une image »
      Then le sélecteur de fichiers ou la galerie du système s'ouvre, sans forcer l'appareil photo

    @nominal
    Scenario: REQ-CAM-001-S03 : Orientation EXIF respectée
      Given une photo de téléphone dont l'orientation est inscrite dans les métadonnées EXIF
      When l'image est décodée
      Then elle est redressée dans le bon sens avant toute analyse

    @robustesse
    Scenario: REQ-CAM-001-S04 : Fichier qui n'est pas une image
      Given un fichier texte choisi à la place d'une image
      When l'application tente de le décoder
      Then un message demande une photo ou une capture d'écran, et aucune grille n'est créée

    @nominal
    Scenario: REQ-CAM-001-S05 : Aucune donnée n'est envoyée
      Given la reconnaissance d'une grille
      When je regarde les requêtes réseau pendant l'analyse
      Then aucune requête ne transporte l'image

<!-- ============================================================ -->
<!-- REQ-CAM-002 : Localiser et redresser la grille               -->
<!-- Catégorie : Web                                              -->
<!-- Priorité  : Must                                             -->
<!-- Statut    : Testé                                           -->
<!-- Lié à     : REQ-CAM-001, REQ-CAM-003                         -->
<!-- ============================================================ -->

Feature: Trouver la grille dans l'image et la ramener à un carré
  En tant que joueur, je veux que l'application retrouve la grille même si la photo est de travers, afin de
  ne pas avoir à cadrer parfaitement.

  Rule: The vision code shall work on plain byte arrays so that it can be tested without a browser

    @nominal
    Scenario: REQ-CAM-002-S01 : Fonctions sans dépendance au navigateur
      Given une image en niveaux de gris sous forme de tableau d'octets
      When j'appelle la localisation et le redressement
      Then ils s'exécutent sous Node, sans canevas ni DOM

  Rule: The vision code shall find the four corners of the largest grid-like quadrilateral and warp it to a square image

    @nominal
    Scenario: REQ-CAM-002-S02 : Capture d'écran droite
      Given les deux captures d'écran des fixtures de vision
      When je localise la grille
      Then les quatre coins forment un carré aligné sur les axes, à moins de 1 % de la largeur de la grille près

    @nominal
    Scenario: REQ-CAM-002-S03 : Photo de papier de travers
      Given les deux photos de papier des fixtures de vision
      When je localise la grille
      Then les quatre coins sont trouvés et, dans le carré redressé de 720 pixels, les 10 traits verticaux et les 10 traits horizontaux tombent aux multiples de 80 pixels, à 5 pixels près

    @robustesse
    Scenario: REQ-CAM-002-S04 : Image sans grille
      Given une image sans grille
      When je localise la grille
      Then le résultat est « grille introuvable » et l'application invite à reprendre la photo

<!-- ============================================================ -->
<!-- REQ-CAM-003 : Reconnaître les chiffres des 81 cases          -->
<!-- Catégorie : Web                                              -->
<!-- Priorité  : Must                                             -->
<!-- Statut    : Testé                                           -->
<!-- Lié à     : REQ-CAM-002, REQ-CAM-004                         -->
<!-- ============================================================ -->

Feature: Lire les chiffres imprimés de la grille
  En tant que joueur, je veux que les chiffres de l'énoncé soient reconnus automatiquement.

  Rule: The recognizer shall return, for each of the 81 cells, empty or a digit from 1 to 9 with a confidence

    @nominal
    Scenario: REQ-CAM-003-S01 : Cases vides et cases remplies
      Given le carré redressé d'une fixture de vision
      When je reconnais les 81 cases
      Then chaque case est vide ou porte un chiffre de 1 à 9, avec une confiance entre 0 et 1

    @nominal
    Scenario: REQ-CAM-003-S02 : Précision sur les fixtures
      Given les 4 fixtures de vision et leurs énoncés attendus
      When je compare la reconnaissance à l'énoncé
      Then les deux captures d'écran sont lues sans erreur et il y a au plus une case fausse sur les 324 cases des quatre fixtures

    @limite
    Scenario: REQ-CAM-003-S03 : Chiffres fantômes du verso
      Given la photo d'un papier mince dont le verso transparaît
      When je reconnais les cases
      Then aucun chiffre du verso n'est lu comme un énoncé

<!-- ============================================================ -->
<!-- REQ-CAM-004 : Écran de vérification éditable                 -->
<!-- Catégorie : Web                                              -->
<!-- Priorité  : Must                                             -->
<!-- Statut    : Testé                                           -->
<!-- Lié à     : REQ-CAM-003, REQ-WEB-006, REQ-WEB-004            -->
<!-- ============================================================ -->

Feature: Vérifier et corriger la grille reconnue avant de jouer
  En tant que joueur, je veux voir ce qui a été reconnu et le corriger avant de commencer, parce qu'une
  reconnaissance n'est jamais sûre à 100 %.

  Rule: The UI shall show the recognized grid, highlight the uncertain cells, and let the player fix any cell before starting

    @nominal @ui
    Scenario: REQ-CAM-004-S01 : Cases incertaines mises en évidence
      Given une reconnaissance dont certaines cases ont une faible confiance
      When l'écran de vérification s'affiche
      Then ces cases sont mises en évidence et la photo redressée reste visible avec la grille

    @nominal @ui
    Scenario: REQ-CAM-004-S02 : Corriger une case
      Given l'écran de vérification
      When je corrige un chiffre ou j'efface une case
      Then la grille affichée change et l'historique n'existe pas encore

  Rule: The UI shall check the grid with the solver before the game starts and say whether it has no solution or several

    @nominal @ui
    Scenario: REQ-CAM-004-S03 : Grille à solution unique
      Given une grille reconnue correctement
      When le contrôle s'exécute
      Then l'écran annonce une solution unique et propose « Commencer la partie »

    @robustesse @ui
    Scenario: REQ-CAM-004-S04 : Grille sans solution
      Given une grille où un chiffre a été mal lu
      When le contrôle s'exécute
      Then l'écran annonce qu'il n'y a pas de solution, nomme les conflits visibles et laisse corriger

    @limite @ui
    Scenario: REQ-CAM-004-S05 : Plusieurs solutions
      Given une grille où un chiffre n'a pas été reconnu
      When le contrôle s'exécute
      Then l'écran annonce plusieurs solutions et laisse corriger ou commencer quand même

    @nominal @ui
    Scenario: REQ-CAM-004-S06 : Commencer la partie
      Given une grille vérifiée
      When je touche « Commencer la partie »
      Then les chiffres reconnus deviennent des énoncés, l'historique est vierge et l'écran de jeu s'ouvre

<!-- ============================================================ -->
<!-- REQ-CAM-005 : Orientation de la grille photographiée         -->
<!-- Catégorie : Web                                              -->
<!-- Priorité  : Must                                             -->
<!-- Statut    : Testé                                           -->
<!-- Lié à     : REQ-CAM-001, REQ-CAM-003, REQ-CAM-004            -->
<!-- ============================================================ -->

Feature: Lire une grille photographiée à l'envers ou de travers
  En tant que joueur, je veux photographier la grille sans me soucier du sens du téléphone, parce que
  l'orientation EXIF n'est pas fiable quand l'appareil est à plat au-dessus de la page.

  Rule: The recognizer shall put a turned grid back upright, keeping the orientation in which the digits are read with the highest confidence

    @nominal
    Scenario: REQ-CAM-005-S01 : Grille retournée d'un demi-tour
      Given une photo de Maestro-80 tournée de 180°
      When je lis la grille
      Then les 81 cases sont celles de la photo à l'endroit et la rotation de retour est de 180°

    @nominal
    Scenario: REQ-CAM-005-S02 : Grille tournée d'un quart de tour
      Given la même photo tournée de 90° puis de 270°
      When je lis la grille
      Then les 81 cases sont celles de la photo à l'endroit et la rotation de retour est de 270° puis de 90°

    @limite
    Scenario: REQ-CAM-005-S03 : Grille à l'endroit → aucune autre orientation essayée
      Given la photo de Maestro-80 à l'endroit
      When je lis la grille
      Then chaque chiffre est reconnu une seule fois, l'échantillon d'orientation servant à la lecture

    @nominal
    Scenario: REQ-CAM-005-S04 : Photos prises avec le téléphone à plat
      Given six photos de grilles Giga et Maestro prises à plat, trois à l'endroit et trois à l'envers
      When je les lis
      Then chacune est remise à l'endroit, compte au moins 17 chiffres, n'a aucune case douteuse et a une solution unique

  Rule: The UI shall say when fewer digits than a grid needs were read, and let the player turn the recognized grid by a quarter turn

    @robustesse @ui
    Scenario: REQ-CAM-005-S05 : Moins de 17 chiffres lus
      Given une lecture qui compte moins de 17 chiffres
      When l'écran de vérification s'affiche
      Then il invite à reprendre la photo et laisse corriger ou commencer

    @nominal @ui
    Scenario: REQ-CAM-005-S06 : Pivoter la grille lue
      Given l'écran de vérification d'une photo
      When je touche « Pivoter la grille »
      Then les chiffres, les cases à vérifier et la photo tournent d'un quart de tour, et quatre quarts de tour redonnent la grille de départ
