#!/usr/bin/env python3
"""Gera a biblioteca de áudio PT-PT do Sabichão via VoiceStudio/OmniVoice.

Variante do gen_audio.py para o servidor VoiceStudio (http://192.168.1.5:3900):
  POST /generate  (multipart)  engine=omnivoice  language="Portuguese (Portugal)"
  ref_audio=dora/ref.wav + ref_text=dora/ref.txt

Uso:
  python3 tools/audio/gen_audio_omnivoice.py [--limit N] [--force] [--out DIR]

Idempotente: salta ficheiros existentes (não vazios) a menos que --force.
O manifest é reescrito no fim com os ficheiros que existirem (igual ao gen_audio.py).
"""
from __future__ import annotations

import argparse
import hashlib
import json
import os
import sys
import tempfile
import time
import urllib.error
import urllib.request
from pathlib import Path

HERE = Path(__file__).resolve().parent
REPO = HERE.parent.parent
DEFAULT_INV = HERE / "phrases_pt.json"
DEFAULT_OUT = REPO / "assets" / "audio" / "pt"
DEFAULT_URL = os.environ.get("VOICESTUDIO_URL", "http://192.168.1.5:3900/generate")
API_KEY_FILE = Path(os.environ.get("VOICESTUDIO_KEY_FILE",
                                    str(Path.home() / ".hermes/imports/voicestudio/api_key.txt")))
REF_AUDIO = Path(os.environ.get("VOICESTUDIO_REF_AUDIO",
                                str(Path.home() / ".hermes/voice_samples/dora/ref.wav")))
REF_TEXT_FILE = Path(os.environ.get("VOICESTUDIO_REF_TEXT",
                                    str(Path.home() / ".hermes/voice_samples/dora/ref.txt")))
LANGUAGE = os.environ.get("VOICESTUDIO_LANGUAGE", "Portuguese (Portugal)")
ENGINE = os.environ.get("VOICESTUDIO_ENGINE", "omnivoice")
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


def _multipart(fields: dict[str, str], files: dict[str, tuple[str, bytes, str]]) -> tuple[bytes, str]:
    boundary = "----sabichao" + os.urandom(12).hex()
    out = bytearray()
    for name, value in fields.items():
        out += f"--{boundary}\r\n".encode()
        out += f'Content-Disposition: form-data; name="{name}"\r\n\r\n'.encode()
        out += value.encode("utf-8") + b"\r\n"
    for name, (filename, data, ctype) in files.items():
        out += f"--{boundary}\r\n".encode()
        out += (f'Content-Disposition: form-data; name="{name}"; filename="{filename}"\r\n'
                f"Content-Type: {ctype}\r\n\r\n").encode()
        out += data + b"\r\n"
    out += f"--{boundary}--\r\n".encode()
    return bytes(out), f"multipart/form-data; boundary={boundary}"


class OmniVoice:
    def __init__(self, url: str, key: str, ref_audio: bytes, ref_text: str):
        self.url = url
        self.key = key
        self.ref_audio = ref_audio
        self.ref_text = ref_text

    def sintetizar(self, frase: str, *, timeout: float = 180.0) -> bytes:
        body, ctype = _multipart(
            {
                "text": frase,
                "language": LANGUAGE,
                "ref_text": self.ref_text,
                "engine": ENGINE,
            },
            {"ref_audio": ("ref.wav", self.ref_audio, "audio/wav")},
        )
        req = urllib.request.Request(
            self.url, data=body,
            headers={"Content-Type": ctype, "Authorization": f"Bearer {self.key}"},
            method="POST",
        )
        with urllib.request.urlopen(req, timeout=timeout) as r:
            wav = r.read()
        if len(wav) < 44 or wav[:4] != b"RIFF":
            raise RuntimeError(f"resposta não é WAV ({len(wav)} bytes)")
        return wav


def wav_para_mp3(wav: bytes, destino: Path, *, bitrate: str) -> int:
    """Converte WAV→MP3 mono 48 kHz e grava de forma atómica (igual ao gen_audio.py)."""
    import shutil
    import subprocess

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
                "-af", "loudnorm=I=-16:TP=-1.5:LRA=11",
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
    ap.add_argument("--inventory", type=Path, default=DEFAULT_INV)
    ap.add_argument("--out", type=Path, default=DEFAULT_OUT)
    ap.add_argument("--url", default=DEFAULT_URL)
    ap.add_argument("--bitrate", default=DEFAULT_BITRATE)
    ap.add_argument("--limit", type=int, default=0, help="gerar só as primeiras N frases (prova)")
    ap.add_argument("--force", action="store_true", help="refazer ficheiros existentes")
    ap.add_argument("--from-index", type=int, default=0, help="começar no índice N (retoma manual)")
    ap.add_argument("--workers", type=int, default=2, help="pedidos em paralelo (default: %(default)s)")
    ap.add_argument("--progress", type=Path,
                    default=Path(os.environ.get("SABICHAO_OMNI_PROGRESS",
                                                str(Path.home() / ".hermes/cache/scratch/sabichao-omni-progress.json"))))
    args = ap.parse_args()

    key = API_KEY_FILE.read_text(encoding="utf-8").strip()
    ref_audio = REF_AUDIO.read_bytes()
    ref_text = REF_TEXT_FILE.read_text(encoding="utf-8").strip()
    if not ref_text:
        raise SystemExit(f"ref_text vazio em {REF_TEXT_FILE}")
    cli = OmniVoice(args.url, key, ref_audio, ref_text)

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
    feitos = 0
    falhados: list[str] = []
    bytes_gerados = 0
    t0 = time.time()
    print(
        f"inventário: {total} frases únicas; a gerar {len(trabalho)} "
        f"(engine {ENGINE}, {LANGUAGE}, {args.bitrate}) → {out_dir}",
        flush=True,
    )

    from concurrent.futures import ThreadPoolExecutor, as_completed

    def _uma(h: str, frase: str, destino: Path) -> bool:
        err = None
        for tent in range(3):
            try:
                wav = cli.sintetizar(frase)
                wav_para_mp3(wav, destino, bitrate=args.bitrate)
                return True
            except urllib.error.HTTPError as e:
                body = e.read().decode("utf-8", "replace")[:300]
                err = f"HTTP {e.code}: {body}"
            except Exception as e:  # noqa: BLE001
                err = f"{type(e).__name__}: {e}"
            time.sleep(2.0 * (tent + 1))
        print(f"ERRO {frase!r}: {err}", file=sys.stderr, flush=True)
        return False

    feitos = 0
    with ThreadPoolExecutor(max_workers=max(1, args.workers)) as ex:
        futs = {ex.submit(_uma, h, frase, destino): (h, frase, destino) for h, frase, destino in trabalho}
        for fut in as_completed(futs):
            ok = fut.result()
            if ok:
                feitos += 1
                try:
                    bytes_gerados += futs[fut][2].stat().st_size
                except OSError:
                    pass
            else:
                falhados.append(futs[fut][1])
            if feitos and feitos % 50 == 0:
                dt = time.time() - t0
                ritmo = feitos / dt if dt else 0
                resta = (len(trabalho) - feitos - len(falhados)) / ritmo if ritmo else 0
                print(
                    f"  {feitos}/{len(trabalho)} · {dt:.0f}s · {ritmo:.2f} frases/s · faltam ~{resta/60:.1f} min",
                    flush=True,
                )
                try:
                    args.progress.parent.mkdir(parents=True, exist_ok=True)
                    args.progress.write_text(json.dumps({
                        "done": feitos, "failed": len(falhados), "total": len(trabalho),
                        "elapsed_s": round(dt), "rate_per_s": round(ritmo, 3)}), encoding="utf-8")
                except OSError:
                    pass

    if falhados:
        print(f"{len(falhados)} frase(s) falharam; manifest fica sem elas (re-executar retoma)",
              file=sys.stderr)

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
