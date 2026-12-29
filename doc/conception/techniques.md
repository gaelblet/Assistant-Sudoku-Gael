# Indices des techniques (REQ-WEB-015, REQ-WEB-016)

Première série de techniques portées depuis Python v2.3 : Naked Pair, Hidden Pair, Naked Triple, Hidden Triple.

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
