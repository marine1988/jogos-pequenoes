#!/usr/bin/env python3
"""Testes do split_manifest.py (JGP-44) — stdlib apenas.

Correr:  env -u PYTHONPATH python3 -m unittest discover -s tools/audio -p 'test_*.py'
"""

from __future__ import annotations

import json
import subprocess
import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import split_manifest as sm  # noqa: E402


class SplitManifestTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls) -> None:
        cls.inv = json.loads(sm.DEFAULT_INV.read_text(encoding="utf-8"))
        cls.completo = json.loads(sm.DEFAULT_MANIFEST.read_text(encoding="utf-8"))
        cls.saidas, _, cls.meta = sm.gerar(sm.DEFAULT_INV, sm.DEFAULT_MANIFEST)
        cls.parciais = {nome: json.loads(txt) for nome, txt in cls.saidas.items()}

    def test_uniao_dos_parciais_e_o_manifest_completo(self) -> None:
        chaves: list[str] = []
        for nome, entradas in self.parciais.items():
            chaves.extend(entradas)
        self.assertEqual(len(chaves), len(set(chaves)), "uma chave não pode estar em dois parciais")
        self.assertEqual(set(chaves), set(self.completo), "união dos parciais == manifest completo")

    def test_particao_por_categoria_do_inventario(self) -> None:
        todas = {f for frases in self.inv.values() for f in frases}
        contagem = {f: sum(f in set(v) for v in self.inv.values()) for f in todas}
        partilhadas = {f for f, n in contagem.items() if n > 1}
        comum = set(self.inv["A_fixas"]) | set(self.inv["A_voz_pais"]) | partilhadas
        self.assertEqual(
            set(self.parciais["manifest.comum.json"]),
            {sm.sha1(f) for f in comum},
            "comum = A_fixas + A_voz_pais + frases partilhadas",
        )
        for jogo, cats in sm.GAME_CATS.items():
            esperado = set()
            for cat in cats:
                esperado |= set(self.inv[cat])
            esperado -= comum
            obtido = set(self.parciais[f"manifest.{jogo}.json"])
            self.assertEqual(
                obtido,
                {sm.sha1(f) for f in esperado},
                f"manifest.{jogo}.json tem de ser {cats} menos comum",
            )

    def test_ficheiros_em_disco_iguais_e_idempotentes(self) -> None:
        for nome, txt in self.saidas.items():
            self.assertTrue((sm.DEFAULT_OUT / nome).is_file(), f"falta {nome}")
            self.assertEqual((sm.DEFAULT_OUT / nome).read_text(encoding="utf-8"), txt, nome)
        # gerar duas vezes dá o mesmo texto (idempotente)
        saidas2, _, _ = sm.gerar(sm.DEFAULT_INV, sm.DEFAULT_MANIFEST)
        self.assertEqual(self.saidas, saidas2)

    def test_check_cli_passa(self) -> None:
        proc = subprocess.run(
            [sys.executable, str(Path(__file__).with_name("split_manifest.py")), "--check"],
            capture_output=True,
            text=True,
        )
        self.assertEqual(proc.returncode, 0, proc.stderr + proc.stdout)
        self.assertIn("OK: 15 manifest parciais", proc.stdout)

    def test_manifest_completo_sem_entrada_para_frase_falha(self) -> None:
        import tempfile

        with tempfile.TemporaryDirectory() as td:
            m = Path(td) / "manifest.json"
            incompleto = dict(self.completo)
            incompleto.pop(sm.sha1(self.inv["B_letras"][0]))
            m.write_text(json.dumps(incompleto), encoding="utf-8")
            with self.assertRaises(SystemExit) as ctx:
                sm.gerar(sm.DEFAULT_INV, m)
            self.assertIn("sem entrada", str(ctx.exception))


if __name__ == "__main__":
    unittest.main()
