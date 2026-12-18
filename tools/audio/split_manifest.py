#!/usr/bin/env python3
"""Divide o manifest de áudio PT-PT por jogo (JGP-44).

Lê o inventário ``tools/audio/phrases_pt.json`` (categorias → frases) e o manifest completo
``assets/audio/pt/manifest.json`` (``{sha1(frase): caminho relativo}``) e escreve um manifest
por jogo + ``manifest.comum.json`` em ``assets/audio/pt/``:

    manifest.comum.json     A_fixas + A_voz_pais + frases partilhadas entre categorias
    manifest.letras.json    B_letras
    manifest.juntar.json    C_juntar
    ...                     (ver GAME_CATS)

Os parciais são uma **partição** do manifest completo: cada chave sha1 aparece em exatamente
um ficheiro, e a união de todos == manifest.json (o script falha se algo ficar de fora).
O manifest completo ``manifest.json`` mantém-se para QA/compatibilidade e nunca é pedido
pela app no arranque.

É idempotente: com o mesmo inventário e manifest completo, o resultado é byte-a-byte igual.
``--check`` não escreve nada: sai 1 se algum parcial estiver em falta ou desatualizado.
"""

from __future__ import annotations

import argparse
import hashlib
import json
import sys
from collections import Counter
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
DEFAULT_INV = ROOT / "tools" / "audio" / "phrases_pt.json"
DEFAULT_MANIFEST = ROOT / "assets" / "audio" / "pt" / "manifest.json"
DEFAULT_OUT = ROOT / "assets" / "audio" / "pt"

# Categorias do inventário → jogo da app (GIDS em assets/app.js). Ordem = ordem do menu.
GAME_CATS: dict[str, list[str]] = {
    "letras": ["B_letras"],
    "juntar": ["C_juntar"],
    "contar": ["D_contar"],
    "numeros": ["E_numeros", "Z_numeros"],
    "mais": ["G_mais"],
    "somar": ["F_somar"],
    "memoria": ["H_memoria"],
    "formas": ["I_formas"],
    "palmas": ["J_palmas"],
    "comeca": ["K_comeca"],
    "rimar": ["L_rimar"],
    "ler": ["M_ler"],
    "pontinhos": ["N_pontinhos"],
    "falta": ["O_falta"],
}
COMUM_CATS: list[str] = ["A_fixas", "A_voz_pais"]
SIDE = "comum"


def sha1(texto: str) -> str:
    return hashlib.sha1(texto.encode("utf-8")).hexdigest()


def manifest_txt(entradas: dict[str, str]) -> str:
    """Mesmo formato do gen_audio*.py: chaves ordenadas, indent=0, newline final."""
    return json.dumps(entradas, ensure_ascii=False, indent=0, sort_keys=True) + "\n"


def calcular_parciais(inv: dict[str, list[str]]) -> tuple[dict[str, list[str]], list[str]]:
    """Devolve ({nome: frases}, frases_partilhadas) com as frases de cada parcial."""
    conhecidas = set(COMUM_CATS)
    for cats in GAME_CATS.values():
        conhecidas.update(cats)
    desconhecidas = sorted(set(inv) - conhecidas)
    if desconhecidas:
        raise SystemExit(
            f"categorias do inventário sem jogo associado: {', '.join(desconhecidas)} "
            "(acrescentar a GAME_CATS/COMUM_CATS em split_manifest.py)"
        )

    ocorrencias: Counter[str] = Counter()
    for frases in inv.values():
        ocorrencias.update(set(frases))
    partilhadas = sorted(f for f, n in ocorrencias.items() if n > 1)

    comum: set[str] = set()
    for cat in COMUM_CATS:
        comum.update(inv.get(cat, []))
    comum.update(partilhadas)

    parciais: dict[str, list[str]] = {SIDE: sorted(comum)}
    for jogo, cats in GAME_CATS.items():
        frases: set[str] = set()
        for cat in cats:
            frases.update(inv.get(cat, []))
        parciais[jogo] = sorted(frases - comum)
    return parciais, partilhadas


def gerar(inv_path: Path, manifest_path: Path) -> tuple[dict[str, str], dict[str, str], dict]:
    inv = json.loads(inv_path.read_text(encoding="utf-8"))
    completo = json.loads(manifest_path.read_text(encoding="utf-8"))
    if not isinstance(inv, dict) or not isinstance(completo, dict):
        raise SystemExit("inventário e manifest têm de ser objetos JSON")

    parciais_frases, partilhadas = calcular_parciais(inv)

    saidas: dict[str, str] = {}
    usado: dict[str, str] = {}
    resumo: dict[str, dict] = {}
    for nome, frases in parciais_frases.items():
        entradas: dict[str, str] = {}
        em_falta: list[str] = []
        for frase in frases:
            h = sha1(frase)
            if h not in completo:
                em_falta.append(frase)
                continue
            if h in usado:
                raise SystemExit(f"sha1 repetido em {usado[h]} e {nome}: {h} ({frase!r})")
            usado[h] = nome
            entradas[h] = completo[h]
        if em_falta:
            raise SystemExit(
                f"{len(em_falta)} frase(s) do inventário sem entrada em {manifest_path.name} "
                f"(parcial {nome}), p.ex.: {em_falta[0]!r}"
            )
        txt = manifest_txt(entradas)
        saidas[f"manifest.{nome}.json"] = txt
        resumo[nome] = {"frases": len(frases), "entradas": len(entradas), "bytes": len(txt.encode("utf-8"))}

    # garantia: a união dos parciais é exatamente o manifest completo (nenhuma frase perdida
    # nem entrada órfã) e é uma partição (nenhuma chave repetida)
    chaves_completas = set(completo)
    chaves_parciais = set(usado)
    if chaves_parciais != chaves_completas:
        faltam = sorted(chaves_completas - chaves_parciais)
        sobram = sorted(chaves_parciais - chaves_completas)
        raise SystemExit(
            "parciais != manifest completo: "
            f"{len(faltam)} em falta, {len(sobram)} a mais"
            + (f" (p.ex. em falta {faltam[0]})" if faltam else "")
            + (f" (p.ex. a mais {sobram[0]})" if sobram else "")
        )

    meta = {
        "frases_inventario": sum(len(set(v)) for v in inv.values()),
        "frases_unicas": len(ocorrencias_totais(inv)),
        "partilhadas": partilhadas,
        "entradas_manifest": len(completo),
        "parciais": resumo,
    }
    return saidas, {k: v for k, v in usado.items()}, meta


def ocorrencias_totais(inv: dict[str, list[str]]) -> set[str]:
    todas: set[str] = set()
    for frases in inv.values():
        todas.update(frases)
    return todas


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--inventory", type=Path, default=DEFAULT_INV)
    ap.add_argument("--manifest", type=Path, default=DEFAULT_MANIFEST)
    ap.add_argument("--out", type=Path, default=DEFAULT_OUT)
    ap.add_argument("--check", action="store_true", help="não escreve: sai 1 se faltar ou estiver diferente")
    args = ap.parse_args()

    saidas, _, meta = gerar(args.inventory, args.manifest)

    if args.check:
        maus: list[str] = []
        for nome, txt in saidas.items():
            destino = args.out / nome
            if not destino.is_file():
                maus.append(f"{nome}: em falta")
            elif destino.read_text(encoding="utf-8") != txt:
                maus.append(f"{nome}: desatualizado")
        if maus:
            for m in maus:
                print(m, file=sys.stderr)
            print("correr: python3 tools/audio/split_manifest.py", file=sys.stderr)
            return 1
        print(f"OK: {len(saidas)} manifest parciais atualizados em {args.out}")
        return 0

    args.out.mkdir(parents=True, exist_ok=True)
    total_bytes = 0
    for nome, txt in saidas.items():
        destino = args.out / nome
        # escrever só quando muda (mantém mtime; idempotente também para o sync do APK)
        if not destino.is_file() or destino.read_text(encoding="utf-8") != txt:
            destino.write_text(txt, encoding="utf-8")
            estado = "escrito"
        else:
            estado = "igual"
        total_bytes += len(txt.encode("utf-8"))
        print(f"{nome}: {meta['parciais'][nome.rsplit('.', 2)[1]]['entradas']} entradas, {len(txt.encode('utf-8'))} bytes ({estado})")
    print(
        f"total: {len(saidas)} parciais, {meta['entradas_manifest']} entradas, {total_bytes} bytes; "
        f"frases partilhadas em comum: {len(meta['partilhadas'])}"
        + (f" ({meta['partilhadas'][0]!r})" if meta["partilhadas"] else "")
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
