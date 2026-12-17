#!/usr/bin/env python3
"""Gera a biblioteca de áudio PT-PT do Sabichão (desenvolvimento, offline).

Lê `tools/audio/phrases_pt.json` (inventário de frases únicas por categoria),
pede cada frase ao servidor VoxCPM2 local (`voxcpm2-tts`, voz `dora`), converte
para MP3 mono 32 kbps com o ffmpeg e grava em `assets/audio/pt/<sha1>.mp3`.
No fim escreve `assets/audio/pt/manifest.json` com `{sha1(frase): caminho relativo}`.

Este script NUNCA corre em runtime da app: o jogo só lê os ficheiros estáticos.

Exemplos:
    python3 tools/audio/gen_audio.py                 # gera o que falta (idempotente)
    python3 tools/audio/gen_audio.py --limit 20      # prova rápida
    python3 tools/audio/gen_audio.py --force         # refaz tudo
    python3 tools/audio/gen_audio.py --voice dora
"""
from __future__ import annotations

import argparse
import hashlib
import json
import os
import shutil
import subprocess
import sys
import tempfile
import time
import urllib.error
import urllib.request
from concurrent.futures import ThreadPoolExecutor, as_completed
from pathlib import Path

HERE = Path(__file__).resolve().parent
REPO = HERE.parent.parent
DEFAULT_INV = HERE / "phrases_pt.json"
DEFAULT_OUT = REPO / "assets" / "audio" / "pt"
DEFAULT_URL = "http://192.168.1.5:8082/v1/audio/speech"
DEFAULT_MODEL = "voxcpm2-tts"
DEFAULT_VOICE = "dora"
DEFAULT_BITRATE = "32k"


def sha1(text: str) -> str:
    return hashlib.sha1(text.encode("utf-8")).hexdigest()


def load_phrases(path: Path) -> list[str]:
    """Aceita o inventário por categorias (dict de listas) ou uma lista simples; remove duplicados."""
    data = json.loads(path.read_text(encoding="utf-8"))
    if isinstance(data, dict):
        frases: list[str] = []
        for cat in data.values():
            if not isinstance(cat, list):
                raise SystemExit(f"inventário inválido: categoria não é lista em {path}")
            frases.extend(str(x) for x in cat)
    elif isinstance(data, list):
        frases = [str(x) for x in data]
    else:
        raise SystemExit(f"inventário inválido: {path}")
    vistas: set[str] = set()
    unicas: list[str] = []
    for f in frases:
        if f in vistas:
            continue
        vistas.add(f)
        unicas.append(f)
    return unicas


def sintetizar(frase: str, *, url: str, model: str, voice: str, timeout: float = 120.0, tentativas: int = 3) -> bytes:
    body = json.dumps(
        {"model": model, "input": frase, "response_format": "wav", "voice": voice},
        ensure_ascii=False,
    ).encode("utf-8")
    erro: Exception | None = None
    for n in range(tentativas):
        try:
            req = urllib.request.Request(url, data=body, headers={"Content-Type": "application/json"})
            with urllib.request.urlopen(req, timeout=timeout) as r:
                wav = r.read()
            if len(wav) < 44 or wav[:4] != b"RIFF":
                raise RuntimeError(f"resposta não é WAV ({len(wav)} bytes)")
            return wav
        except Exception as e:  # noqa: BLE001 — rede/servidor local: tentar de novo
            erro = e
            time.sleep(1.5 * (n + 1))
    raise RuntimeError(f"falhou {frase!r}: {erro}")


def wav_para_mp3(wav: bytes, destino: Path, *, bitrate: str) -> int:
    """Converte WAV→MP3 mono e grava de forma atómica. Devolve os bytes escritos."""
    if shutil.which("ffmpeg") is None:
        raise SystemExit("ffmpeg não encontrado no PATH")
    destino.parent.mkdir(parents=True, exist_ok=True)
    fd, tmp = tempfile.mkstemp(prefix=".tmp-", suffix=".mp3", dir=str(destino.parent))
    os.close(fd)
    try:
        proc = subprocess.run(
            [
                "ffmpeg", "-hide_banner", "-loglevel", "error", "-y",
                "-f", "wav", "-i", "pipe:0",
                "-ac", "1", "-ar", "48000",
                "-codec:a", "libmp3lame", "-b:a", bitrate,
                "-map_metadata", "-1", "-id3v2_version", "0",
                "-f", "mp3", tmp,
            ],
            input=wav,
            stdout=subprocess.DEVNULL,
            stderr=subprocess.PIPE,
        )
        if proc.returncode != 0:
            raise RuntimeError("ffmpeg falhou: " + proc.stderr.decode("utf-8", "replace")[:300])
        os.chmod(tmp, 0o644)
        os.replace(tmp, destino)
        return destino.stat().st_size
    finally:
        if os.path.exists(tmp):
            os.unlink(tmp)


def escrever_manifest(out_dir: Path, hashes: dict[str, str]) -> tuple[int, int]:
    """Manifest {sha1: caminho relativo ao repo} só para os ficheiros que existem."""
    entradas: dict[str, str] = {}
    for h, ficheiro in hashes.items():
        local = out_dir / ficheiro.rsplit("/", 1)[-1]
        if local.is_file() and local.stat().st_size > 0:
            entradas[h] = ficheiro
    manifest = out_dir / "manifest.json"
    txt = json.dumps(entradas, ensure_ascii=False, indent=0, sort_keys=True) + "\n"
    manifest.write_text(txt, encoding="utf-8")
    return len(entradas), manifest.stat().st_size


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--inventory", type=Path, default=DEFAULT_INV, help="inventário de frases (default: %(default)s)")
    ap.add_argument("--out", type=Path, default=DEFAULT_OUT, help="pasta de saída (default: %(default)s)")
    ap.add_argument("--url", default=os.environ.get("SABICHAO_TTS_URL", DEFAULT_URL), help="endpoint TTS")
    ap.add_argument("--model", default=DEFAULT_MODEL, help="modelo TTS (default: %(default)s)")
    ap.add_argument("--voice", default=DEFAULT_VOICE, help="voz PT-PT (default: %(default)s)")
    ap.add_argument("--bitrate", default=DEFAULT_BITRATE, help="bitrate MP3 mono (default: %(default)s)")
    ap.add_argument("--limit", type=int, default=0, help="gerar só as primeiras N frases (prova)")
    ap.add_argument("--force", action="store_true", help="refazer ficheiros existentes")
    ap.add_argument("--workers", type=int, default=3, help="pedidos em paralelo (default: %(default)s)")
    args = ap.parse_args()

    frases = load_phrases(args.inventory)
    if args.limit > 0:
        frases = frases[: args.limit]
    out_dir: Path = args.out
    out_dir.mkdir(parents=True, exist_ok=True)

    # caminho relativo ao repo, com barras POSIX (funciona em file:// no APK)
    try:
        rel_base = out_dir.resolve().relative_to(REPO.resolve()).as_posix()
    except ValueError:
        rel_base = out_dir.name

    hashes: dict[str, str] = {}
    trabalho: list[tuple[str, str, Path]] = []
    for frase in frases:
        h = sha1(frase)
        rel = f"{rel_base}/{h}.mp3"
        hashes[h] = rel
        destino = out_dir / f"{h}.mp3"
        if not args.force and destino.is_file() and destino.stat().st_size > 0:
            continue
        trabalho.append((h, frase, destino))

    total = len(hashes)
    feitos = 0
    falhados: list[str] = []
    bytes_gerados = 0
    t0 = time.time()
    print(
        f"inventário: {total} frases únicas; a gerar {len(trabalho)} "
        f"(voz {args.voice}, {args.bitrate}, {args.workers} workers) → {out_dir}",
        flush=True,
    )

    if trabalho:
        with ThreadPoolExecutor(max_workers=max(1, args.workers)) as ex:
            futs = {
                ex.submit(sintetizar, frase, url=args.url, model=args.model, voice=args.voice): (frase, destino)
                for _, frase, destino in trabalho
            }
            for fut in as_completed(futs):
                frase, destino = futs[fut]
                try:
                    wav = fut.result()
                    bytes_gerados += wav_para_mp3(wav, destino, bitrate=args.bitrate)
                    feitos += 1
                except Exception as e:  # noqa: BLE001
                    falhados.append(frase)
                    print(f"ERRO {frase!r}: {e}", file=sys.stderr, flush=True)
                if feitos and feitos % 100 == 0:
                    dt = time.time() - t0
                    ritmo = feitos / dt if dt else 0
                    resta = (len(trabalho) - feitos) / ritmo if ritmo else 0
                    print(
                        f"  {feitos}/{len(trabalho)} · {dt:.0f}s · {ritmo:.2f} frases/s · faltam ~{resta/60:.0f} min",
                        flush=True,
                    )

    if falhados:
        print(f"{len(falhados)} frase(s) falharam; manifest fica sem elas (re-executar retoma)", file=sys.stderr)

    n_manifest, b_manifest = escrever_manifest(out_dir, hashes)
    mp3s = sorted(out_dir.glob("*.mp3"))
    bytes_mp3 = sum(p.stat().st_size for p in mp3s)
    dt = time.time() - t0
    print(
        f"feito: gerados {feitos}, saltados {len(trabalho) - feitos - len(falhados)}, falhados {len(falhados)} "
        f"· {dt:.1f}s · +{bytes_gerados} bytes novos\n"
        f"biblioteca: {len(mp3s)} MP3, {bytes_mp3} bytes ({bytes_mp3/1e6:.1f} MB), "
        f"manifest {n_manifest} entradas, {b_manifest} bytes"
    )
    return 1 if falhados else 0


if __name__ == "__main__":
    raise SystemExit(main())
