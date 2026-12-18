#!/usr/bin/env python3
"""Gera a biblioteca de áudio EN do Sabichão com Edge TTS (Microsoft Neural voices).

Alternativa ao gen_audio_omnivoice.py para inglês: vozes neurais nativas en-GB (sem GPU,
sem VoiceStudio). Requer `edge-tts` (pip/uv) e `ffmpeg`.

  edge-tts --list-voices | grep en-GB
  uv run --with edge-tts python tools/audio/gen_audio_edge.py --inventory tools/audio/phrases_en.json --out assets/audio/en

Cada frase vira `assets/audio/en/<sha1(frase)>.mp3` (MP3 mono 32 kbps 48 kHz, loudnorm
-16 LUFS, igual à biblioteca PT). Idempotente e retomável: salta ficheiros existentes não
vazios (use --force para refazer); no fim reescreve `manifest.json` com as frases cujos
ficheiros existem, no mesmo formato do PT: { "<sha1>": "<caminho relativo>" }.
"""
from __future__ import annotations

import argparse
import asyncio
import hashlib
import json
import os
import shutil
import subprocess
import sys
import tempfile
import time
from pathlib import Path

HERE = Path(__file__).resolve().parent
REPO = HERE.parent.parent
DEFAULT_INV = HERE / "phrases_en.json"
DEFAULT_OUT = REPO / "assets" / "audio" / "en"
DEFAULT_VOICE = "en-GB-SoniaNeural"
DEFAULT_BITRATE = "32k"


def sha1(text: str) -> str:
    return hashlib.sha1(text.encode("utf-8")).hexdigest()


def load_phrases(path: Path) -> list[str]:
    """Inventário por categorias (dict de listas) ou lista simples; remove duplicados."""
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


def mp3_para_saida(src: Path, destino: Path, *, bitrate: str) -> int:
    """Normaliza e codifica (WAV/MP3 24 kHz -> MP3 mono 48 kHz 32 kbps) de forma atómica."""
    if shutil.which("ffmpeg") is None:
        raise SystemExit("ffmpeg não encontrado no PATH")
    destino.parent.mkdir(parents=True, exist_ok=True)
    fd, tmp = tempfile.mkstemp(prefix=".tmp-", suffix=".mp3", dir=str(destino.parent))
    os.close(fd)
    try:
        proc = subprocess.run(
            [
                "ffmpeg", "-hide_banner", "-loglevel", "error", "-y",
                "-i", str(src),
                "-af", "loudnorm=I=-16:TP=-1.5:LRA=11",
                "-ac", "1", "-ar", "48000",
                "-codec:a", "libmp3lame", "-b:a", bitrate,
                "-map_metadata", "-1", "-id3v2_version", "0",
                "-f", "mp3", tmp,
            ],
            stdout=subprocess.DEVNULL, stderr=subprocess.PIPE,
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
    entradas: dict[str, str] = {}
    for h, ficheiro in hashes.items():
        local = out_dir / ficheiro.rsplit("/", 1)[-1]
        if local.is_file() and local.stat().st_size > 0:
            entradas[h] = ficheiro
    manifest = out_dir / "manifest.json"
    txt = json.dumps(entradas, ensure_ascii=False, indent=0, sort_keys=True) + "\n"
    manifest.write_text(txt, encoding="utf-8")
    return len(entradas), manifest.stat().st_size


async def _uma(sem, edge_tts_mod, voice: str, frase: str, destino: Path, bitrate: str, estado: dict) -> bool:
    err = None
    for tent in range(4):
        tmpdir = destino.parent / f".edge-{os.getpid()}-{sha1(frase)[:8]}"
        tmp_mp3 = tmpdir / "edge.mp3"
        try:
            tmpdir.mkdir(parents=True, exist_ok=True)
            async with sem:
                comm = edge_tts_mod.Communicate(frase, voice)
                await asyncio.wait_for(comm.save(str(tmp_mp3)), timeout=60)
            if not tmp_mp3.is_file() or tmp_mp3.stat().st_size == 0:
                raise RuntimeError("edge-tts devolveu ficheiro vazio")
            await asyncio.to_thread(mp3_para_saida, tmp_mp3, destino, bitrate=bitrate)
            return True
        except Exception as e:  # noqa: BLE001
            err = f"{type(e).__name__}: {e}"
            await asyncio.sleep(1.5 * (tent + 1))
        finally:
            shutil.rmtree(tmpdir, ignore_errors=True)
    print(f"ERRO {frase!r}: {err}", file=sys.stderr, flush=True)
    return False


async def correr(args, frases: list[str], trabalho: list[tuple[str, str, Path]], hashes: dict[str, str]) -> tuple[int, int, list[str]]:
    import edge_tts

    sem = asyncio.Semaphore(max(1, args.workers))
    feitos = 0
    falhados: list[str] = []
    bytes_gerados = 0
    t0 = time.time()
    tarefas = []
    for idx, (h, frase, destino) in enumerate(trabalho):
        tarefas.append(_uma(sem, edge_tts, args.voice, frase, destino, args.bitrate, {}))
    for fut in asyncio.as_completed(tarefas):
        ok = await fut
        if ok:
            feitos += 1
            # bytes contados no fim (mp3s existentes)
        else:
            falhados.append("?")
        if feitos and feitos % 100 == 0:
            dt = time.time() - t0
            ritmo = feitos / dt if dt else 0
            resta = (len(trabalho) - feitos - len(falhados)) / ritmo if ritmo else 0
            print(f"  {feitos}/{len(trabalho)} · {dt:.0f}s · {ritmo:.1f} frases/s · faltam ~{resta/60:.1f} min", flush=True)
            try:
                args.progress.parent.mkdir(parents=True, exist_ok=True)
                args.progress.write_text(json.dumps({
                    "done": feitos, "failed": len(falhados), "total": len(trabalho),
                    "elapsed_s": round(dt), "rate_per_s": round(ritmo, 2)}), encoding="utf-8")
            except OSError:
                pass
    bytes_gerados = sum(p.stat().st_size for _, _, p in trabalho if p.is_file())
    return feitos, bytes_gerados, falhados


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--inventory", type=Path, default=DEFAULT_INV)
    ap.add_argument("--out", type=Path, default=DEFAULT_OUT)
    ap.add_argument("--voice", default=os.environ.get("EDGE_VOICE", DEFAULT_VOICE))
    ap.add_argument("--bitrate", default=DEFAULT_BITRATE)
    ap.add_argument("--limit", type=int, default=0, help="gerar só as primeiras N frases (prova)")
    ap.add_argument("--force", action="store_true", help="refazer ficheiros existentes")
    ap.add_argument("--from-index", type=int, default=0, help="começar no índice N (retoma manual)")
    ap.add_argument("--workers", type=int, default=8, help="pedidos em paralelo (default: %(default)s)")
    ap.add_argument("--progress", type=Path,
                    default=Path(os.environ.get("SABICHAO_EDGE_PROGRESS",
                                                str(Path.home() / ".hermes/cache/scratch/sabichao-edge-en-progress.json"))))
    args = ap.parse_args()

    frases = load_phrases(args.inventory)
    if args.limit > 0:
        frases = frases[: args.limit]
    if args.from_index:
        frases = frases[args.from_index:]
    out_dir: Path = args.out
    out_dir.mkdir(parents=True, exist_ok=True)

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
    print(f"inventário: {total} frases únicas; a gerar {len(trabalho)} (edge-tts {args.voice}, {args.bitrate}) → {out_dir}", flush=True)
    t0 = time.time()
    if trabalho:
        feitos, bytes_gerados, falhados = asyncio.run(correr(args, frases, trabalho, hashes))
        n_falhados = len(trabalho) - feitos
    else:
        feitos, bytes_gerados, n_falhados = 0, 0, 0
    if n_falhados:
        print(f"{n_falhados} frase(s) falharam; manifest fica sem elas (re-executar retoma)", file=sys.stderr)

    n_manifest, b_manifest = escrever_manifest(out_dir, hashes)
    mp3s = sorted(out_dir.glob("*.mp3"))
    bytes_mp3 = sum(p.stat().st_size for p in mp3s)
    dt = time.time() - t0
    print(
        f"feito: gerados {feitos}, saltados {len(trabalho) - feitos - n_falhados}, falhados {n_falhados} "
        f"· {dt:.1f}s · +{bytes_gerados} bytes novos\n"
        f"biblioteca: {len(mp3s)} MP3, {bytes_mp3} bytes ({bytes_mp3/1e6:.1f} MB), "
        f"manifest {n_manifest} entradas, {b_manifest} bytes"
    )
    return 1 if n_falhados else 0


if __name__ == "__main__":
    raise SystemExit(main())
