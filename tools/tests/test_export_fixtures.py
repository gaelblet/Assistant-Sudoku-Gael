"""Tests de l'exporteur de fixtures (REQ-WEB-003). Lancement : tools/run_tests.sh."""
from __future__ import annotations

import contextlib
import io
import json
import os
import shutil
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path
from unittest import mock

TOOLS = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(TOOLS))
import export_fixtures as ef  # noqa: E402

PYTHON_REPO = Path(os.environ.get("SUDOKU_PYTHON_REPO") or ef.PROJECT.parent / "Sudoku")


def run_cli(*args: str, hashseed: str = "0") -> subprocess.CompletedProcess:
    env = {**os.environ, "PYTHONHASHSEED": hashseed, "PYTHONDONTWRITEBYTECODE": "1"}
    return subprocess.run([sys.executable, str(TOOLS / "export_fixtures.py"), *args],
                          capture_output=True, text=True, env=env)


def read_tree(root: Path) -> dict[str, bytes]:
    return {str(p.relative_to(root)): p.read_bytes() for p in sorted(root.rglob("*")) if p.is_file()}


def make_repo(root: Path, *, tag: str | None, dirty: bool = False) -> Path:
    """Faux dépôt Python minimal, pour tester les préconditions sans lancer l'export."""
    (root / "src").mkdir(parents=True)
    (root / "src" / "solver.py").write_text("x = 1\n")
    git = lambda *a: subprocess.run(["git", "-C", str(root), *a], check=True, capture_output=True)
    git("init", "-q")
    git("-c", "user.name=t", "-c", "user.email=t@t", "add", ".")
    git("-c", "user.name=t", "-c", "user.email=t@t", "commit", "-q", "-m", "init")
    if tag:
        git("tag", tag)
    if dirty:
        (root / "src" / "solver.py").write_text("x = 2\n")
    return root


class Preconditions(unittest.TestCase):
    # Scénario : dépôt Python hors tag / arbre modifié → refus sans rien écrire.
    def refuse(self, repo: Path) -> str:
        with tempfile.TemporaryDirectory() as out:
            err = io.StringIO()
            with contextlib.redirect_stderr(err), mock.patch.object(ef, "build") as build:
                code = ef.main(["--python-repo", str(repo), "--out", out])
            self.assertEqual(code, 2)
            build.assert_not_called()
            self.assertEqual(list(Path(out).iterdir()), [])
            return err.getvalue()

    def test_sans_tag(self):
        with tempfile.TemporaryDirectory() as tmp:
            self.assertIn("v2.5", self.refuse(make_repo(Path(tmp) / "r", tag=None)))

    def test_autre_tag(self):
        with tempfile.TemporaryDirectory() as tmp:
            repo = make_repo(Path(tmp) / "r", tag="v2.5")
            subprocess.run(["git", "-C", str(repo), "-c", "user.name=t", "-c", "user.email=t@t",
                            "commit", "-q", "--allow-empty", "-m", "suite"], check=True)
            self.assertIn("pas au tag", self.refuse(repo))

    def test_arbre_modifie(self):
        with tempfile.TemporaryDirectory() as tmp:
            self.assertIn("modifications", self.refuse(make_repo(Path(tmp) / "r", tag="v2.5", dirty=True)))

    def test_dossier_quelconque(self):
        with tempfile.TemporaryDirectory() as tmp:
            self.assertIn("ne ressemble pas", self.refuse(Path(tmp)))


class CheckMode(unittest.TestCase):
    """Logique de --check, avec une construction factice (la vraie est testée plus bas)."""

    FILES = {"a.json": b"[\n1\n]\n", "saves/b.json": b"{}\n"}

    def run_main(self, out: Path, *args: str) -> tuple[int, str]:
        err, outp = io.StringIO(), io.StringIO()
        with mock.patch.object(ef, "check_python_repo", return_value="c0ffee"), \
                mock.patch.object(ef, "build", return_value=dict(self.FILES)), \
                contextlib.redirect_stderr(err), contextlib.redirect_stdout(outp):
            code = ef.main(["--out", str(out), *args])
        return code, err.getvalue() + outp.getvalue()

    def test_ecriture_puis_verification(self):
        with tempfile.TemporaryDirectory() as tmp:
            out = Path(tmp)
            self.assertEqual(self.run_main(out)[0], 0)
            self.assertEqual(read_tree(out), self.FILES)
            self.assertEqual(self.run_main(out, "--check")[0], 0)

    def test_derive_signalee_sans_modification(self):
        with tempfile.TemporaryDirectory() as tmp:
            out = Path(tmp)
            self.run_main(out)
            (out / "a.json").write_bytes(b"[\n2\n]\n")
            (out / "intrus.json").write_bytes(b"{}")
            before = read_tree(out)
            code, msg = self.run_main(out, "--check")
            self.assertEqual(code, 1)
            self.assertIn("a.json", msg)
            self.assertIn("intrus.json", msg)
            self.assertEqual(read_tree(out), before)

    def test_ecriture_supprime_les_fichiers_obsoletes(self):
        with tempfile.TemporaryDirectory() as tmp:
            out = Path(tmp)
            (out / "vieux.json").write_bytes(b"{}")
            self.run_main(out)
            self.assertEqual(read_tree(out), self.FILES)


@unittest.skipUnless((PYTHON_REPO / "src" / "solver.py").is_file(), "dépôt Python absent")
class RealExport(unittest.TestCase):
    """Export réel (≈ 45 s par exécution) : deux processus, graines de hachage différentes."""

    @classmethod
    def setUpClass(cls):
        cls.tmp = tempfile.TemporaryDirectory()
        cls.a, cls.b = Path(cls.tmp.name) / "a", Path(cls.tmp.name) / "b"
        cls.run_a = run_cli("--python-repo", str(PYTHON_REPO), "--out", str(cls.a), hashseed="1")
        cls.run_b = run_cli("--python-repo", str(PYTHON_REPO), "--out", str(cls.b), hashseed="2")

    @classmethod
    def tearDownClass(cls):
        cls.tmp.cleanup()

    def load(self, name: str):
        return json.loads((self.a / name).read_text(encoding="utf-8"))

    def test_sortie_deterministe(self):
        self.assertEqual(self.run_a.returncode, 0, self.run_a.stderr)
        self.assertEqual(self.run_b.returncode, 0, self.run_b.stderr)
        self.assertEqual(read_tree(self.a), read_tree(self.b))

    def test_ni_date_ni_chemin_local(self):
        text = "".join(p.read_text(encoding="utf-8") for p in self.a.rglob("*.json"))
        self.assertNotIn(str(Path.home()), text)
        self.assertNotIn(str(PYTHON_REPO), text)

    def test_manifeste_enregistre_tag_et_commit(self):
        manifest = self.load("manifest.json")
        self.assertEqual(manifest["python_tag"], "v2.5")
        self.assertEqual(len(manifest["python_commit"]), 40)

    def test_chaque_technique_a_une_position_productive(self):
        coverage = self.load("manifest.json")["hint_coverage"]
        self.assertEqual(len(coverage), 19)
        self.assertTrue(all(n > 0 for n in coverage.values()), coverage)

    def test_liens_de_groupe_gardent_leurs_cases(self):
        links = [lk for p in self.load("positions.json") if p["hints"]["grouped_aic"]
                 for lk in p["hints"]["grouped_aic"]["links"]]
        groups = [lk for lk in links if len(lk.get("source_cells", [])) > 1 or len(lk.get("target_cells", [])) > 1]
        self.assertTrue(groups)
        for lk in groups:
            for key, end in (("source_cells", "source"), ("target_cells", "target")):
                if key in lk:
                    self.assertEqual(lk[key][0], lk[end][0])

    def test_variantes_filtrees_par_chiffre(self):
        positions = self.load("positions.json")
        self.assertTrue(any(p["filtered"] for p in positions))

    def test_aller_retour_des_positions(self):
        sys.path[:0] = [str(PYTHON_REPO / "src"), str(TOOLS)]
        sys.dont_write_bytecode = True
        from parity.encoding import board_hash, decode_board, encode_board

        for p in self.load("positions.json"):
            board = decode_board(p["board"])
            self.assertEqual(board_hash(board), p["hash"], p["source"])
            self.assertEqual(encode_board(board), p["board"], p["source"])

    def test_grille_vide(self):
        empty = next(g for g in self.load("grids.json") if g["case"] == "empty")
        self.assertEqual(empty["givens"], [None] * 81)
        self.assertIsNone(empty["solution"])
        self.assertFalse(empty["oracle_active"])

    def test_resolutions_et_blocage_sans_aic(self):
        runs = {(r["grid"], r["config"]): r for r in self.load("engine-runs.json")}
        self.assertEqual(runs[("Maestro-45", "no_aic")]["status"], "solved")  # ALS-XZ et AIC groupée remplacent l'AIC depuis v2.5
        self.assertEqual(runs[("Maestro-45", "locked")]["status"], "blocked")
        self.assertEqual(runs[("Maestro-45", "default")]["status"], "solved")
        for run in runs.values():
            self.assertEqual(run["steps"][-1]["hash"], run["final_hash"])

    def test_techniques_complexes_verrouillees(self):
        locks = self.load("locks.json")["find_by_strategy_locked"]
        self.assertEqual(locks["aic"]["error"]["type"], "PermissionError")
        self.assertIn("aic", locks["aic"]["error"]["message"])
        self.assertIsNone(locks["naked_single"]["error"])

    def test_annotations_d_erreur_presentes(self):
        self.assertTrue(any(s["errors"] > 0 for s in self.load("storage-save.json")))

    def test_fichiers_invalides_et_tolérés(self):
        cases = {c["name"]: c["expected"] for c in self.load("storage-invalid.json")}
        self.assertEqual(cases["version-4"]["error"]["type"], "ValueError")
        self.assertTrue(cases["candidats-hors-bornes"]["ok"])

    def test_verification_sur_sortie_reelle(self):
        code = run_cli("--python-repo", str(PYTHON_REPO), "--out", str(self.a), "--check")
        self.assertEqual(code.returncode, 0, code.stderr)


if __name__ == "__main__":
    unittest.main()
