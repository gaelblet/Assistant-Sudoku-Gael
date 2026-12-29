# Fixtures de parité

Le moteur TypeScript doit se comporter exactement comme le moteur Python v2.3. Un script Python exporte le
comportement de référence en JSON, et les tests TypeScript comparent. Exigence : REQ-WEB-003.

## Utilisation

```bash
python3 tools/export_fixtures.py            # écrit tests/fixtures/parity/
python3 tools/export_fixtures.py --check    # compare sans écrire, code 1 en cas de dérive
tools/run_tests.sh                          # tests de l'exporteur, environ 2 minutes
```

Options : `--python-repo` (sinon `$SUDOKU_PYTHON_REPO`, sinon `../Sudoku`) et `--out`.
Python 3.12 suffit, sans dépendance. L'exporteur importe `src/` et `tests/position_helpers.py` du dépôt Python,
qui n'est jamais modifié. Il refuse de travailler si HEAD n'est pas le commit du tag `v2.3` ou si l'arbre
contient des modifications. Un export complet dure environ 45 s.

## Déterminisme

La sortie ne contient ni date ni chemin local. Le hasard vient d'un générateur congruentiel maison (`rng.py`),
indépendant de la version de Python. Le test de l'exporteur lance deux processus avec des `PYTHONHASHSEED`
différents et exige des fichiers identiques octet pour octet.

## Contenu de `tests/fixtures/parity/` (environ 2 Mo)

| Fichier | Contenu |
|---|---|
| `manifest.json` | tag, commit, ordre des 17 techniques, techniques complexes, configurations, couverture, format d'empreinte |
| `topology.json` | maisons, libellés LxCy, blocs, voisins |
| `grids.json` | 14 grilles (9 de `data/`, vide, conflit, solutions multiples, sans solution, complète) avec solution, état de l'oracle et 24 contrôles de pose et d'élimination |
| `positions.json` | 157 positions et, pour chacune, l'indice de chaque technique (ou `null`) ; variantes filtrées par chiffre sur les positions réelles |
| `engine-runs.json` | résolutions pas à pas de 8 grilles dans 4 configurations (`default`, `no_aic`, `reduced`, `locked`) |
| `locks.json` | `PermissionError`, `KeyError`, `ValueError` du moteur |
| `board-ops.json` | 6 séquences aléatoires d'opérations de grille, avec résultat, erreur et empreinte après chaque opération |
| `history-ops.json` | 4 séquences de commandes avec Undo/Redo, et piles finales |
| `storage-load.json` | résultat du chargement des 9 fichiers de `data/` (grille, historique, nouvelle sauvegarde avec oracle) |
| `storage-invalid.json` | 15 fichiers invalides (type et message d'erreur) et 4 fichiers tolérés |
| `storage-save.json` | 3 parties jouées avec erreurs volontaires, enregistrées avec oracle actif, sans oracle et avec oracle inactif |
| `saves/*.json` | copie fidèle des fichiers de `data/`, à charger côté TypeScript |

## Encodage

- Une position : `values` (chiffre ou `null`), `givens` (0/1), `cands` et `excl` en masques de bits
  (bit `d-1` pour le chiffre `d`). Les cases sont numérotées de 0 à 80, ligne par ligne.
- Empreinte : `sha1` tronqué à 16 caractères hexadécimaux de `v[g]:masqueCandidats:masqueExclusions` par case,
  joint par `|` (`v` vaut `-` pour une case vide, `g` marque un énoncé). Le test TypeScript la recalcule.
- Indice : `strategy_id`, `title`, `explanation`, `focus`, `placements` `[case, chiffre]`, `eliminations`,
  `links` (`kind`, `digit`, `source`, `target`, `house`). L'ordre des listes est celui de Python.
- Erreur : `{type, message}`. Le message d'une erreur JSON est propre à Python, donc `null`.

## Positions

Quatre sources, dédupliquées par empreinte :
1. positions réelles, avant et après la boucle des Naked Singles, à chaque étape des résolutions ;
2. variantes perturbées (candidats retirés, chiffres justes posés, candidats ajoutés), graine fixe ;
3. positions synthétiques : grille vide, grille complète, candidats complets, rectangle mortel de BUG+1 ;
4. les 17 techniques doivent chacune produire au moins un indice, sinon l'export échoue.

## Limites

- L'ordre des éliminations ou des liens suit les itérations d'ensembles de Python. Le portage devra le reproduire
  ou comparer après tri, décision à prendre au premier échec de comparaison.
- `LinkGraphService` n'a pas de fixture propre : ses résultats apparaissent dans les liens des indices.
- Les positions perturbées peuvent être incohérentes (pas de solution) : le moteur doit quand même répondre comme Python.

## Passage au tag v2.5 (web v1.7, REQ-WEB-026)

Les fixtures sont désormais exportées depuis le tag **v2.5** de la version Python (19 techniques : ALS-XZ, AIC et AIC groupée
s'ajoutent à celles de la v2.3). `export_fixtures.py` prend `--tag` (v2.5 par défaut) ; le dépôt Python local étant au-delà du tag,
on exporte depuis un clone du tag (`git clone --branch v2.5 ../Sudoku /tmp/sudoku-v25`, puis
`SUDOKU_PYTHON_REPO=/tmp/sudoku-v25 tools/run_tests.sh` et `python3 tools/export_fixtures.py --python-repo /tmp/sudoku-v25`).

- Les liens d'une AIC groupée relient des **nœuds de groupe** : `source` et `target` gardent la première case, et `source_cells` /
  `target_cells` listent toutes les cases quand le nœud en compte plusieurs.
- Les positions passent de 157 à 167 (les résolutions pas à pas utilisent les nouvelles techniques) ; les indices des techniques déjà
  portées sont retrouvés à l'identique sur ces positions, sans toucher à leur logique.
- Avec les techniques de la v2.5, Maestro-45 se résout aussi dans la configuration sans AIC ; seule la configuration verrouillée
  (`locked`) le bloque.
