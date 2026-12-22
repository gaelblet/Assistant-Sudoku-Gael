"""Construction des scénarios exportés : résolutions, positions, opérations, sauvegardes."""
from __future__ import annotations

import json
import tempfile
from pathlib import Path
from typing import Any

from commands import (
    HistoryStack,
    PopulateDigitCandidatesCommand,
    ResetToGivensCommand,
    SetValueCommand,
    ToggleCandidateCommand,
)
from domain import BoardTopology, SudokuBoard
from graph import LinkGraphService
from oracle import ValidationOracle
from position_helpers import deadly_rectangle_board, engine_without, givens_board
from solver import COMPLEX_STRATEGY_IDS, BacktrackingSolver, SolverEngine
from storage import load_game, save_game

from .encoding import (
    board_hash,
    decode_board,
    encode_board,
    encode_hint,
    encode_snapshot,
    snapshot_hash,
)
from .rng import Rng

TOPO = BoardTopology.default()

GRID_NAMES = [
    "Grille96", "Grille97", "Grille98", "Maestro-45", "Maestro-71",
    "Maestro-78", "Giga-99", "Giga-101", "grille-bug-annotation",
]
RESOLUTION_GRIDS = GRID_NAMES[:-1]

# Configurations du moteur : nom → techniques retirées (None = mode verrouillé).
CONFIGS: dict[str, tuple[str, ...]] = {
    "default": (),
    "no_aic": ("aic",),
    "reduced": ("aic", "x_wing", "xyz_wing", "sashimi_x_wing", "bug_plus_one"),
}
LOCKED = "locked"


def strategy_order() -> list[str]:
    return [s.strategy_id for s in SolverEngine(topology=TOPO).strategies]


def error_of(exc: BaseException) -> dict[str, Any]:
    """Erreur sérialisée. Le message d'une erreur JSON est propre à Python : on l'omet."""
    if isinstance(exc, json.JSONDecodeError):
        return {"type": "JSONDecodeError", "message": None}
    message = exc.args[0] if exc.args else ""
    return {"type": type(exc).__name__, "message": str(message)}


# --------------------------------------------------------------------------- grilles

def solved_values(board: SudokuBoard) -> list[int | None]:
    return [board.value(c) for c in TOPO.coords]


def grid_from_values(values: list[int | None]) -> SudokuBoard:
    board = SudokuBoard(TOPO)
    for coord, v in zip(TOPO.coords, values):
        if v is not None:
            board.set_value(coord, v, given=True, cleanup_peers=False)
    return board


def grid_cases() -> list[dict[str, Any]]:
    cases: list[tuple[str, str, list[int | None]]] = []
    for name in GRID_NAMES:
        cases.append((name, "data", solved_values(givens_board(name))))
    base = solved_values(givens_board("Grille96"))
    cases.append(("vide", "empty", [None] * 81))
    conflict_row = [None] * 81
    conflict_row[0] = conflict_row[1] = 5
    cases.append(("conflit-ligne", "conflict", conflict_row))
    # Plusieurs solutions : l'énoncé de Grille96 amputé de la plupart de ses chiffres.
    sparse = [v if i % 4 == 0 else None for i, v in enumerate(base)]
    cases.append(("plusieurs-solutions", "multiple", sparse))
    # Aucune solution sans conflit direct : la case L1C9 n'admet aucun chiffre.
    dead = [None] * 81
    for c in range(8):
        dead[c] = c + 1
    dead[9 + 8] = 9
    cases.append(("sans-solution", "no_solution", dead))
    # Grille complète valide.
    solution = BacktrackingSolver().solve(givens_board("Grille96"))
    cases.append(("complete", "complete", list(solution)))

    out = []
    for name, kind, values in cases:
        board = grid_from_values(values)
        solution = BacktrackingSolver().solve(board)
        oracle = ValidationOracle(solution=solution)
        rng = Rng(len(out) + 1)
        checks = []
        for _ in range(24):
            idx, digit = rng.below(81), 1 + rng.below(9)
            coord = TOPO.coords[idx]
            checks.append([idx, digit, oracle.check_placement(coord, digit),
                           oracle.check_elimination(coord, digit)])
        out.append({
            "name": name,
            "case": kind,
            "givens": values,
            "solution": list(solution) if solution is not None else None,
            "oracle_active": oracle.is_active(),
            "oracle_checks": checks,
        })
    return out


# --------------------------------------------------------------------------- résolutions

def make_engine(config: str) -> SolverEngine:
    exclude = () if config == LOCKED else CONFIGS[config]
    return engine_without(TOPO, *exclude)


def encode_full_report(report) -> dict[str, Any]:
    return {
        "passes": report.passes,
        "added": report.total_added_candidates,
        "pointing": report.total_pointing_eliminations,
        "hidden": report.total_hidden_singles_applied,
        "digits": [
            [r.digit, r.added_candidates, r.pointing_eliminations, len(r.applied_hints)]
            for r in report.digit_reports
        ],
    }


def run_resolution(name: str, config: str, stages: list) -> dict[str, Any]:
    """Résolution pas à pas ; ajoute à `stages` les positions rencontrées (instantanés)."""
    board = givens_board(name)
    graph = LinkGraphService(board, TOPO)
    engine = make_engine(config)
    allow_complex = config != LOCKED
    steps: list[dict[str, Any]] = []

    def full_evaluation() -> None:
        report = engine.run_full_evaluation(board, graph)
        steps.append({"phase": "full_evaluation", "report": encode_full_report(report),
                      "hash": board_hash(board)})

    full_evaluation()
    status = "blocked"
    for _ in range(600):
        stages.append((f"{name}/{config}/avant-naked-singles", board.snapshot()))
        loop = engine.apply_naked_singles_until_exhausted(board, graph)
        steps.append({"phase": "naked_singles", "count": loop.count,
                      "hints": [encode_hint(h) for h in loop.applied_hints],
                      "hash": board_hash(board)})
        stages.append((f"{name}/{config}/apres-naked-singles", board.snapshot()))
        hint = engine.find_first(board, graph, allow_complex=allow_complex)
        if hint is None:
            break
        applied = engine.apply_hint(board, hint)
        steps.append({"phase": "hint", "hint": encode_hint(hint), "applied": applied,
                      "hash": board_hash(board)})
        if applied == 0:
            status = "stalled"
            break
        full_evaluation()
    if all(board.value(c) is not None for c in TOPO.coords):
        status = "solved"
    return {"grid": name, "config": config, "steps": steps, "status": status,
            "final_hash": board_hash(board), "final": solved_values(board)}


def locks_report() -> dict[str, Any]:
    """Verrouillage des techniques complexes et erreurs de `find_by_strategy`."""
    board = givens_board("Grille96")
    graph = LinkGraphService(board, TOPO)
    engine = SolverEngine(topology=TOPO)
    engine.run_full_evaluation(board, graph)
    per_strategy = {}
    for sid in strategy_order():
        try:
            hint = engine.find_by_strategy(sid, board, graph, allow_complex=False)
            per_strategy[sid] = {"hint": encode_hint(hint), "error": None}
        except PermissionError as exc:
            per_strategy[sid] = {"hint": None, "error": error_of(exc)}
    try:
        engine.find_by_strategy("inconnue", board, graph)
        unknown = None
    except KeyError as exc:
        unknown = error_of(exc)
    try:
        engine.run_digit_cycle(board, graph, 0)
        bad_digit = None
    except ValueError as exc:
        bad_digit = error_of(exc)
    return {"position": encode_board(board), "hash": board_hash(board),
            "complex_ids": sorted(COMPLEX_STRATEGY_IDS),
            "find_by_strategy_locked": per_strategy,
            "unknown_strategy": unknown, "digit_cycle_invalid": bad_digit}


# --------------------------------------------------------------------------- positions

def perturb(base: SudokuBoard, solution, kind: int, seed: int) -> SudokuBoard:
    """Variante d'une position : retire des candidats, pose des chiffres justes ou en ajoute."""
    board = decode_board(encode_board(base))
    rng = Rng(seed)
    empties = [c for c in TOPO.coords if board.value(c) is None]
    if not empties:
        return board
    for _ in range(3 + rng.below(6)):
        coord = rng.pick(empties)
        if kind == 0:
            board.remove_candidate(coord, 1 + rng.below(9), record_exclusion=True)
        elif kind == 1 and solution is not None:
            board.set_value(coord, solution[coord.index], cleanup_peers=True)
        else:
            board.add_candidate(coord, 1 + rng.below(9), force=True)
    return board


def collect_positions(runs: list[dict], stage_lists: list) -> list[tuple[str, SudokuBoard, Any]]:
    """Positions distinctes : réelles, synthétiques, perturbées (graine fixe)."""
    seen: set[str] = set()
    result: list[tuple[str, SudokuBoard, Any]] = []

    def add(source: str, board: SudokuBoard, solution) -> None:
        h = board_hash(board)
        if h in seen:
            return
        seen.add(h)
        result.append((source, board, solution))

    solutions = {n: BacktrackingSolver().solve(givens_board(n)) for n in GRID_NAMES}
    for label, snap in stage_lists:
        board = SudokuBoard(TOPO)
        board.restore(snap)
        add(label, board, solutions[label.split("/")[0]])
    real = list(result)
    for i, (label, board, solution) in enumerate(real):
        add(f"perturbation/{i % 3}/{label}", perturb(board, solution, i % 3, 1000 + i), solution)

    empty = SudokuBoard(TOPO)
    add("synthetique/vide", empty, None)
    full = grid_from_values(list(solutions["Grille96"]))
    add("synthetique/complete", full, solutions["Grille96"])
    for g in GRID_NAMES[:3]:
        b = givens_board(g)
        for d in range(1, 10):
            b.populate_candidates_for_digit(d)
        add(f"synthetique/candidats-complets/{g}", b, solutions[g])
    for extra in (True, False):
        board, _top, _c, _empty = deadly_rectangle_board(extra=extra)
        add(f"synthetique/rectangle-mortel/{'plus-un' if extra else 'pur'}", board,
            solutions["Grille96"])
    return result


def position_record(source: str, board: SudokuBoard, index: int) -> dict[str, Any]:
    graph = LinkGraphService(board, TOPO)
    engine = SolverEngine(topology=TOPO)
    hints = {s.strategy_id: encode_hint(s.find_hint(board, graph)) for s in engine.strategies}
    record: dict[str, Any] = {"id": index, "source": source, "hash": board_hash(board),
                              "board": encode_board(board), "hints": hints, "filtered": {}}
    if not source.startswith("perturbation") and not source.startswith("synthetique"):
        digits = {1 + (index * 7) % 9}
        for hint in hints.values():
            if hint and hint["placements"]:
                digits.add(hint["placements"][0][1])
                break
            if hint and hint["eliminations"]:
                digits.add(hint["eliminations"][0][1])
                break
        for d in sorted(digits):
            record["filtered"][str(d)] = {
                s.strategy_id: encode_hint(s.find_hint(board, graph, digit=d))
                for s in engine.strategies
            }
    return record


# --------------------------------------------------------------------------- opérations

def _digit(rng: Rng, allow_invalid: bool = True) -> int:
    if allow_invalid and rng.chance(4):
        return rng.pick([0, 10])
    return 1 + rng.below(9)


def board_ops_scenario(seed: int, start: str | None, count: int = 90) -> dict[str, Any]:
    rng = Rng(seed)
    board = givens_board(start) if start else SudokuBoard(TOPO)
    snaps: list = []
    ops = []
    for _ in range(count):
        idx = rng.below(81)
        coord = TOPO.coords[idx]
        kind = rng.below(100)
        error = None
        result: Any = None
        if kind < 25:
            digit = None if rng.chance(15) else _digit(rng)
            given, cleanup = rng.chance(10), not rng.chance(15)
            op = {"op": "set_value", "idx": idx, "digit": digit, "given": given, "cleanup": cleanup}
            call = lambda: board.set_value(coord, digit, given=given, cleanup_peers=cleanup)
        elif kind < 50:
            digit = _digit(rng)
            force, ign = rng.chance(20), rng.chance(25)
            op = {"op": "add_candidate", "idx": idx, "digit": digit, "force": force, "ignore_exclusion": ign}
            call = lambda: board.add_candidate(coord, digit, force=force, ignore_exclusion=ign)
        elif kind < 70:
            digit = _digit(rng)
            rec = not rng.chance(25)
            op = {"op": "remove_candidate", "idx": idx, "digit": digit, "record_exclusion": rec}
            call = lambda: board.remove_candidate(coord, digit, record_exclusion=rec)
        elif kind < 80:
            digit = _digit(rng)
            op = {"op": "populate", "digit": digit}
            call = lambda: board.populate_candidates_for_digit(digit)
        elif kind < 84:
            op = {"op": "clear_keep_givens"}
            call = lambda: board.clear_non_given_values_and_keep_givens()
        elif kind < 90:
            op = {"op": "snapshot"}
            def call():
                snaps.append(board.snapshot())
                return len(snaps) - 1
        elif kind < 95 and snaps:
            n = rng.below(len(snaps))
            op = {"op": "restore", "snapshot": n}
            call = lambda: board.restore(snaps[n])
        else:
            op = {"op": "allowed_digits", "idx": idx}
            call = lambda: sorted(board.allowed_digits(coord))
        try:
            result = call()
        except ValueError as exc:
            error = error_of(exc)
        ops.append({**op, "result": result, "error": error, "hash": board_hash(board)})
    return {"seed": seed, "start": start, "ops": ops}


def history_ops_scenario(seed: int, grid: str, count: int = 70) -> dict[str, Any]:
    """Séquence de commandes avec Undo/Redo. Retourne aussi la partie finale."""
    rng = Rng(seed)
    board = givens_board(grid)
    solution = BacktrackingSolver().solve(givens_board(grid))
    history = HistoryStack()
    editable = [c.index for c in TOPO.coords if not board.is_given(c)]
    ops = []
    for step in range(count):
        kind = rng.below(100)
        idx = rng.pick(editable)  # comme dans l'interface : les énoncés ne sont pas modifiables
        coord = TOPO.coords[idx]
        if step < 4:
            kind = 40  # quelques candidats au départ
        if kind < 30:
            digit = solution[idx] if rng.chance(55) else 1 + rng.below(9)
            cmd = {"type": "set_value", "idx": idx, "digit": None if rng.chance(8) else digit,
                   "given": False, "cleanup": not rng.chance(10)}
            command = SetValueCommand(coord, cmd["digit"], given=False, cleanup_peers=cmd["cleanup"])
        elif kind < 60:
            d = solution[idx] if rng.chance(40) else 1 + rng.below(9)
            cmd = {"type": "toggle", "idx": idx, "digit": d}
            command = ToggleCandidateCommand(coord, d)
        elif kind < 70:
            d = 1 + rng.below(9)
            cmd = {"type": "populate", "digit": d}
            command = PopulateDigitCandidatesCommand(d)
        elif kind < 73:
            cmd = {"type": "reset"}
            command = ResetToGivensCommand()
        else:
            cmd = None
            command = None
        if command is not None:
            res: Any = history.execute(command, board)
            ops.append({"op": "execute", "cmd": cmd, "label": command.label, "result": res,
                        "undo": history.undo_count(), "redo": history.redo_count(),
                        "hash": board_hash(board)})
        else:
            which = "undo" if kind < 88 else "redo"
            res = history.undo(board) if which == "undo" else history.redo(board)
            ops.append({"op": which, "result": res, "undo": history.undo_count(),
                        "redo": history.redo_count(), "hash": board_hash(board)})
    undo, redo = history.export_entries()
    entries = lambda es: [{"label": e.label, "before": snapshot_hash(e.before),
                           "after": snapshot_hash(e.after)} for e in es]
    scenario = {"seed": seed, "grid": grid, "ops": ops,
                "final": {"hash": board_hash(board), "undo": entries(undo), "redo": entries(redo)}}
    return scenario, board, history


# --------------------------------------------------------------------------- stockage

def givens_only_oracle(board: SudokuBoard) -> ValidationOracle:
    givens = SudokuBoard(TOPO)
    for coord in TOPO.coords:
        if board.is_given(coord):
            givens.set_value(coord, board.value(coord), given=True, cleanup_peers=False)
    return ValidationOracle(solution=BacktrackingSolver().solve(givens))


def save_payload(board, history, oracle) -> dict[str, Any]:
    with tempfile.TemporaryDirectory() as tmp:
        path = Path(tmp) / "partie.json"
        save_game(path, board, history, oracle)
        return json.loads(path.read_text(encoding="utf-8"))


def strip_errors(payload: dict[str, Any]) -> dict[str, Any]:
    """Copie d'une sauvegarde sans les annotations `error` de l'historique."""
    copy = json.loads(json.dumps(payload))
    for stack in copy["history"].values():
        for entry in stack:
            entry.pop("error", None)
    return copy


def load_summary(path: Path) -> dict[str, Any]:
    try:
        board, history = load_game(path)
    except Exception as exc:  # noqa: BLE001 : toute erreur de chargement est une donnée
        return {"ok": False, "error": error_of(exc)}
    undo, redo = history.export_entries()
    entries = lambda es: [{"label": e.label, "before": encode_snapshot(e.before),
                           "after": encode_snapshot(e.after)} for e in es]
    oracle = givens_only_oracle(board)
    return {"ok": True, "board": encode_board(board), "hash": board_hash(board),
            "undo": entries(undo), "redo": entries(redo),
            "resaved_with_oracle": (with_oracle := save_payload(board, history, oracle)),
            "resaved_without_oracle_is_stripped": save_payload(board, history, None)
            == strip_errors(with_oracle)}


def _cell(value=None, given=False, candidates=(), excluded=()):
    return {"value": value, "given": given, "candidates": list(candidates),
            "excluded": list(excluded)}


def invalid_payloads() -> list[tuple[str, str]]:
    """(nom, texte du fichier). Textes JSON bruts : certains sont volontairement invalides."""
    good = [_cell() for _ in range(81)]
    snap = lambda cells: cells
    payload = lambda **kw: json.dumps({"schema_version": 3, "board": good,
                                       "history": {"undo": [], "redo": []}, **kw})
    entry = lambda **kw: {"label": "x", "before": good, "after": good, **kw}
    cases = [
        ("json-invalide", "{pas du json"),
        ("racine-liste", "[]"),
        ("version-absente", json.dumps({"board": good})),
        ("version-1", json.dumps({"schema_version": 1, "board": good})),
        ("version-4", json.dumps({"schema_version": 4, "board": good})),
        ("board-absent", json.dumps({"schema_version": 3})),
        ("board-court", json.dumps({"schema_version": 3, "board": good[:80]})),
        ("case-non-objet", json.dumps({"schema_version": 3, "board": good[:80] + [5]})),
        ("valeur-10", json.dumps({"schema_version": 3, "board": good[:80] + [_cell(10)]})),
        ("valeur-texte", json.dumps({"schema_version": 3, "board": good[:80] + [_cell("5")]})),
        ("candidats-pas-liste", json.dumps({"schema_version": 3, "board": good[:80]
                                            + [{"value": None, "candidates": 3}]})),
        ("history-pas-objet", payload(history=[])),
        ("undo-pas-liste", payload(history={"undo": 3, "redo": []})),
        ("entree-pas-objet", payload(history={"undo": [7], "redo": []})),
        ("entree-snapshot-court", payload(history={"undo": [entry(before=good[:5])], "redo": []})),
    ]
    # Cas valides tolérés : version 2, candidats hors bornes filtrés, history absent, libellé par défaut.
    odd = good[:80] + [_cell(None, False, [0, 3, 10], [9, 11])]
    cases += [
        ("v2-sans-historique", json.dumps({"schema_version": 2, "board": good})),
        ("candidats-hors-bornes", json.dumps({"schema_version": 3, "board": odd})),
        ("entree-sans-libelle", payload(history={"undo": [{"before": good, "after": good}],
                                                 "redo": []})),
        ("given-sans-valeur", json.dumps({"schema_version": 3, "board": good[:80]
                                          + [{"value": 4, "given": 1}]})),
    ]
    return cases


def load_payload_text(text: str) -> dict[str, Any]:
    with tempfile.TemporaryDirectory() as tmp:
        path = Path(tmp) / "x.json"
        path.write_text(text, encoding="utf-8")
        summary = load_summary(path)
    if summary["ok"]:
        # Les cas valides sont comparés par grille et nombre d'entrées, pas par ré-enregistrement.
        summary.pop("resaved_with_oracle")
        summary.pop("resaved_without_oracle_is_stripped")
    return summary


def storage_scenarios() -> list[dict[str, Any]]:
    out = []
    for seed, grid in [(11, "Grille96"), (12, "Maestro-78"), (13, "Giga-101")]:
        scenario, board, history = history_ops_scenario(seed, grid, count=40)
        oracle = givens_only_oracle(board)
        with_oracle = save_payload(board, history, oracle)
        out.append({"seed": seed, "grid": grid, "ops": scenario["ops"],
                    "with_oracle": with_oracle,
                    "without_oracle_is_stripped":
                        save_payload(board, history, None) == strip_errors(with_oracle),
                    "inactive_oracle_is_stripped":
                        save_payload(board, history, ValidationOracle(None))
                        == strip_errors(with_oracle),
                    "errors": sum(
                        "error" in e
                        for e in with_oracle["history"]["undo"] + with_oracle["history"]["redo"])})
    return out
