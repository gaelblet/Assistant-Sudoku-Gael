#!/usr/bin/env python3
"""Exporte les fixtures de parité depuis le dépôt Python figé au tag v2.3.

Usage : python3 tools/export_fixtures.py [--python-repo CHEMIN] [--out DOSSIER] [--check]

Le dépôt Python n'est jamais modifié. La sortie est déterministe : ni date, ni chemin local.
"""
from __future__ import annotations

import argparse
import json
import os
import shutil
import subprocess
import sys
from pathlib import Path

EXPECTED_TAG = "v2.5"  # remplacé par --tag
PROJECT = Path(__file__).resolve().parent.parent
DEFAULT_OUT = PROJECT / "tests" / "fixtures" / "parity"


class ExportError(Exception):
    """Erreur d'usage ou de précondition : message destiné à l'utilisateur."""


def git(repo: Path, *args: str) -> str:
    result = subprocess.run(["git", "-C", str(repo), *args], capture_output=True, text=True)
    if result.returncode != 0:
        raise ExportError(f"git {' '.join(args)} a échoué dans {repo} : {result.stderr.strip()}")
    return result.stdout.strip()


def check_python_repo(repo: Path) -> str:
    """Vérifie tag et arbre propre ; retourne le commit."""
    if not (repo / "src" / "solver.py").is_file():
        raise ExportError(f"{repo} ne ressemble pas au dépôt Sudoku Python (src/solver.py absent).")
    head = git(repo, "rev-parse", "HEAD")
    try:
        tagged = git(repo, "rev-parse", f"{EXPECTED_TAG}^{{commit}}")
    except ExportError:
        raise ExportError(f"Le tag {EXPECTED_TAG} est introuvable dans {repo}.") from None
    if head != tagged:
        raise ExportError(
            f"Le dépôt Python n'est pas au tag {EXPECTED_TAG} (HEAD {head[:7]}, tag {tagged[:7]})."
        )
    if git(repo, "status", "--porcelain"):
        raise ExportError("Le dépôt Python contient des modifications non validées.")
    return head


def dump_json(value) -> bytes:
    """JSON stable : une ligne par élément de premier niveau, le reste compact."""
    compact = lambda v: json.dumps(v, ensure_ascii=False, separators=(",", ":"))
    if isinstance(value, list):
        text = "[\n" + ",\n".join(compact(v) for v in value) + "\n]"
    elif isinstance(value, dict):
        text = "{\n" + ",\n".join(f"{compact(k)}:{compact(v)}" for k, v in value.items()) + "\n}"
    else:
        text = compact(value)
    return (text + "\n").encode("utf-8")


def build(repo: Path, commit: str) -> dict[str, bytes]:
    """Calcule tous les fichiers (chemin relatif → contenu)."""
    sys.dont_write_bytecode = True
    sys.path[:0] = [str(repo / "src"), str(repo / "tests"), str(Path(__file__).parent)]
    from parity import scenarios as sc
    from parity.encoding import encode_topology

    files: dict[str, bytes] = {}

    def put(name: str, value) -> None:
        files[name] = dump_json(value)

    stages: list = []
    runs = []
    for grid in sc.RESOLUTION_GRIDS:
        for config in [*sc.CONFIGS, sc.LOCKED]:
            runs.append(sc.run_resolution(grid, config, stages))
    positions = [sc.position_record(src, board, i)
                 for i, (src, board, _sol) in enumerate(sc.collect_positions(runs, stages))]
    coverage = {sid: sum(1 for p in positions if p["hints"][sid] is not None)
                for sid in sc.strategy_order()}
    missing = [sid for sid, n in coverage.items() if n == 0]
    if missing:
        raise ExportError(f"Techniques sans aucune position productive : {missing}")

    put("manifest.json", {
        "python_tag": EXPECTED_TAG,
        "python_commit": commit,
        "strategy_order": sc.strategy_order(),
        "complex_ids": sorted(sc.COMPLEX_STRATEGY_IDS),
        "configs": {name: list(ex) for name, ex in sc.CONFIGS.items()},
        "hash": "sha1 hexadécimal tronqué à 16 caractères de « v[g]:masqueCandidats:masqueExclusions » "
                "par case (v = '-' si vide, g si énoncé), cases jointes par '|' ; "
                "masque : bit (d-1) pour le chiffre d",
        "hint_coverage": coverage,
        "counts": {"positions": len(positions), "runs": len(runs)},
    })
    put("topology.json", encode_topology())
    put("grids.json", sc.grid_cases())
    put("positions.json", positions)
    put("engine-runs.json", runs)
    put("locks.json", sc.locks_report())
    put("board-ops.json", [sc.board_ops_scenario(seed, start)
                           for seed, start in [(1, None), (2, None), (3, "Grille96"),
                                               (4, "Maestro-78"), (5, "Giga-101"), (6, None)]])
    put("history-ops.json", [sc.history_ops_scenario(seed, grid)[0]
                             for seed, grid in [(21, "Grille96"), (22, "Maestro-45"),
                                                (23, "Giga-99"), (24, "Grille97")]])
    data_dir = repo / "data"
    saves = {}
    for grid in sc.GRID_NAMES:
        source = data_dir / f"{grid}.json"
        files[f"saves/{grid}.json"] = source.read_bytes()
        saves[grid] = sc.load_summary(source)
    put("storage-load.json", saves)
    put("storage-invalid.json", [{"name": name, "text": text, "expected": sc.load_payload_text(text)}
                                 for name, text in sc.invalid_payloads()])
    put("storage-save.json", sc.storage_scenarios())
    return files


def existing(out: Path) -> dict[str, bytes]:
    if not out.is_dir():
        return {}
    return {str(p.relative_to(out)): p.read_bytes() for p in sorted(out.rglob("*")) if p.is_file()}


def main(argv: list[str] | None = None) -> int:
    global EXPECTED_TAG
    parser = argparse.ArgumentParser(description=__doc__)
    default_repo = os.environ.get("SUDOKU_PYTHON_REPO") or str(PROJECT.parent / "Sudoku")
    parser.add_argument("--python-repo", default=default_repo, help="dépôt Python au tag attendu")
    parser.add_argument("--tag", default=EXPECTED_TAG, help="tag attendu du dépôt Python")
    parser.add_argument("--out", default=str(DEFAULT_OUT), help="dossier des fixtures")
    parser.add_argument("--check", action="store_true", help="compare sans rien écrire")
    args = parser.parse_args(argv)
    repo, out = Path(args.python_repo).resolve(), Path(args.out).resolve()
    EXPECTED_TAG = args.tag
    try:
        commit = check_python_repo(repo)
        files = build(repo, commit)
    except ExportError as exc:
        print(f"Erreur : {exc}", file=sys.stderr)
        return 2
    current = existing(out)
    drift = sorted(
        [n for n in files if current.get(n) != files[n]] + [n for n in current if n not in files]
    )
    if args.check:
        if drift:
            print("Fixtures divergentes :", *drift, sep="\n  ", file=sys.stderr)
            return 1
        print(f"Fixtures à jour ({len(files)} fichiers).")
        return 0
    for name in [n for n in current if n not in files]:
        (out / name).unlink()
    for name, content in files.items():
        if current.get(name) != content:
            target = out / name
            target.parent.mkdir(parents=True, exist_ok=True)
            target.write_bytes(content)
    print(f"{len(files)} fichiers dans {out} ({len(drift)} modifiés).")
    return 0


if __name__ == "__main__":
    sys.exit(main())
