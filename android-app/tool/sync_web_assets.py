#!/usr/bin/env python3
"""Copia os ficheiros do site (index.html, assets/…) para android-app/assets/web/.

A app Flutter embute uma cópia dos ficheiros do site no APK; este script é a
única forma de a atualizar. Correr depois de qualquer alteração ao site:

    python3 android-app/tool/sync_web_assets.py
    python3 android-app/tool/sync_web_assets.py --check   # só verifica, não escreve

Sai com código 1 se --check encontrar diferenças (útil em QA/CI).
"""
from __future__ import annotations

import argparse
import hashlib
import shutil
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
APP_ROOT = HERE.parent            # android-app/
REPO_ROOT = APP_ROOT.parent       # jogos-pequenoes/
DEST = APP_ROOT / "assets" / "web"

# Ficheiros do site que entram no APK (index + service worker + manifest + assets/).
ROOT_FILES = ["index.html", "manifest.webmanifest", "sw.js"]
DIRS = ["assets"]


def source_files() -> dict[str, Path]:
    files: dict[str, Path] = {}
    for name in ROOT_FILES:
        p = REPO_ROOT / name
        if not p.is_file():
            sys.exit(f"falta no site: {p}")
        files[name] = p
    for d in DIRS:
        base = REPO_ROOT / d
        if not base.is_dir():
            sys.exit(f"falta no site: {base}")
        for p in sorted(base.rglob("*")):
            if p.is_file() and "__pycache__" not in p.parts:
                files[p.relative_to(REPO_ROOT).as_posix()] = p
    return files


def sha(path: Path) -> str:
    return hashlib.sha256(path.read_bytes()).hexdigest()


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--check", action="store_true", help="não escreve; falha se a cópia estiver dessincronizada")
    args = ap.parse_args()

    src = source_files()
    changed: list[str] = []
    missing: list[str] = []

    if not args.check:
        DEST.mkdir(parents=True, exist_ok=True)

    for rel, sp in src.items():
        dp = DEST / rel
        if not dp.is_file():
            missing.append(rel)
            if not args.check:
                dp.parent.mkdir(parents=True, exist_ok=True)
                shutil.copy2(sp, dp)
            continue
        if sha(sp) != sha(dp):
            changed.append(rel)
            if not args.check:
                shutil.copy2(sp, dp)

    extras: list[str] = []
    if DEST.is_dir():
        for dp in sorted(DEST.rglob("*")):
            if dp.is_file():
                rel = dp.relative_to(DEST).as_posix()
                if rel not in src:
                    extras.append(rel)
                    if not args.check:
                        dp.unlink()

    total = sum(sp.stat().st_size for sp in src.values())
    if args.check:
        if changed or missing or extras:
            print("assets/web DESATUALIZADO:")
            for rel in missing:
                print(f"  em falta: {rel}")
            for rel in changed:
                print(f"  diferente: {rel}")
            for rel in extras:
                print(f"  extra: {rel}")
            print("Correr: python3 android-app/tool/sync_web_assets.py")
            return 1
        print(f"assets/web OK — {len(src)} ficheiros, {total} bytes, iguais ao site")
        return 0

    print(
        f"assets/web sincronizado — {len(src)} ficheiros, {total} bytes "
        f"(copiados {len(missing)}, atualizados {len(changed)}, removidos {len(extras)})"
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
