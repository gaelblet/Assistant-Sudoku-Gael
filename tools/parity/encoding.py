"""Encodage des positions, indices et erreurs du moteur Python en JSON déterministe."""
from __future__ import annotations

import hashlib
from typing import Any

from domain import BoardSnapshot, BoardTopology, SudokuBoard


def mask(digits) -> int:
    """Ensemble de chiffres → masque de bits (bit d-1 pour le chiffre d)."""
    m = 0
    for d in digits:
        m |= 1 << (d - 1)
    return m


def encode_snapshot(snap: BoardSnapshot) -> dict[str, list]:
    values, givens, cands, excl = [], [], [], []
    for value, given, c, e in snap.cells:
        values.append(value)
        givens.append(1 if given else 0)
        cands.append(mask(c))
        excl.append(mask(e))
    return {"values": values, "givens": givens, "cands": cands, "excl": excl}


def encode_board(board: SudokuBoard) -> dict[str, list]:
    return encode_snapshot(board.snapshot())


def snapshot_hash(snap: BoardSnapshot) -> str:
    """Empreinte sha1 (16 premiers caractères hexadécimaux) de la forme canonique.

    Forme canonique : pour chaque case « v[g]:masqueCandidats:masqueExclusions »,
    v valant « - » pour une case vide, suivi de « g » pour un énoncé ; cases jointes par « | ».
    """
    parts = []
    for value, given, c, e in snap.cells:
        v = "-" if value is None else str(value)
        parts.append(f"{v}{'g' if given else ''}:{mask(c)}:{mask(e)}")
    return hashlib.sha1("|".join(parts).encode("ascii")).hexdigest()[:16]


def board_hash(board: SudokuBoard) -> str:
    return snapshot_hash(board.snapshot())


def encode_hint(hint) -> dict[str, Any] | None:
    if hint is None:
        return None
    return {
        "strategy_id": hint.strategy_id,
        "title": hint.title,
        "explanation": hint.explanation,
        "focus": [c.index for c in hint.focus_coords],
        "placements": [[p.coord.index, p.digit] for p in hint.placements],
        "eliminations": [[e.coord.index, e.digit] for e in hint.eliminations],
        "links": [encode_link(link) for link in hint.links],
    }
def _anchor(node) -> list[int]:
    """[case, chiffre] d'un nœud ; pour un nœud de groupe, la première case."""
    coord = node.coords[0] if hasattr(node, "coords") else node.coord
    return [coord.index, node.digit]
def encode_link(link) -> dict[str, Any]:
    """Lien d'un indice. Un nœud de groupe (AIC groupée) garde ses cases dans `source_cells` / `target_cells`."""
    encoded: dict[str, Any] = {
        "kind": link.kind.value,
        "digit": link.digit,
        "source": _anchor(link.source),
        "target": _anchor(link.target),
        "house": None
        if link.house is None
        else {"kind": link.house.kind.value, "index": link.house.index},
    }
    for key, node in (("source_cells", link.source), ("target_cells", link.target)):
        if hasattr(node, "coords") and len(node.coords) > 1:
            encoded[key] = [c.index for c in node.coords]
    return encoded


def encode_topology() -> dict[str, Any]:
    topo = BoardTopology.default()
    return {
        "houses": [
            {"kind": h.kind.value, "index": h.index, "label": h.label,
             "cells": [c.index for c in h.coords]}
            for h in topo.houses
        ],
        "labels": [c.label for c in topo.coords],
        "boxes": [c.box for c in topo.coords],
        "peers": [sorted(p.index for p in topo.peers_by_coord[c]) for c in topo.coords],
    }


def decode_board(enc: dict[str, list]) -> SudokuBoard:
    """Reconstruit une grille depuis son encodage (inverse de `encode_board`)."""
    cells = []
    for i in range(81):
        cands = frozenset(d for d in range(1, 10) if enc["cands"][i] >> (d - 1) & 1)
        excl = frozenset(d for d in range(1, 10) if enc["excl"][i] >> (d - 1) & 1)
        cells.append((enc["values"][i], bool(enc["givens"][i]), cands, excl))
    board = SudokuBoard()
    board.restore(BoardSnapshot(cells=tuple(cells)))
    return board
