#!/usr/bin/env python3
"""JGP-48 — QA de conteúdo da biblioteca de áudio PT com ASR (faster-whisper large-v3).

Subcomandos:
  run     transcreve os MP3 de assets/audio/pt/ e compara com tools/audio/phrases_pt.json,
          gravando um jsonl incremental e retomável (uma linha por ficheiro sha1).
  relabel recalcula text/cat/ratio/cls a partir do inventário (repara jsonl sem voltar a correr ASR).
  report  gera o relatório Markdown a partir do jsonl (normaliza, classifica, top suspeitos).

O `run` precisa de um venv com `faster-whisper` (ex.:
  env -u PYTHONPATH ~/.hermes/installs/*/environments/*/venv/bin/python3 tools/audio/asr_qa.py run ...)
O `report` só usa a biblioteca standard.

Porque empacotado e não clip a clip: o encoder do Whisper processa sempre uma janela de 30 s
(custo fixo por janela), por isso juntar vários clips curtos numa janela com 0,8 s de silêncio
entre eles é ~4x mais rápido do que transcrever cada MP3 isolado (medido: 1,5 s/clip vs 6,5
s/clip em 4 cores CPU). Os segmentos com timestamps devolvidos pelo Whisper são atribuídos aos
clips por programação dinâmica monotónica (tolerante à deriva de timestamps do áudio concatenado).
"""
import argparse
import collections
import difflib
import hashlib
import json
import os
import re
import sys
import time

REPO = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
INV = os.path.join(REPO, 'tools', 'audio', 'phrases_pt.json')
AUDIO = os.path.join(REPO, 'assets', 'audio', 'pt')
SR = 16000
GAP = 0.8
MAXWIN = 29.0

# ---------------------------------------------------------------- normalização


NUM_UNITS = {
    'um': 1, 'uma': 1, 'dois': 2, 'duas': 2, 'três': 3, 'tres': 3, 'quatro': 4,
    'cinco': 5, 'seis': 6, 'sete': 7, 'oito': 8, 'nove': 9,
}
NUM_TENS = {
    'dez': 10, 'onze': 11, 'doze': 12, 'treze': 13, 'catorze': 14, 'quatorze': 14,
    'quinze': 15, 'dezasseis': 16, 'dezesseis': 16, 'dezassete': 17, 'dezessete': 17,
    'dezoito': 18, 'dezanove': 19, 'dezenove': 19,
    'vinte': 20, 'trinta': 30, 'quarenta': 40, 'cinquenta': 50,
    'sessenta': 60, 'setenta': 70, 'oitenta': 80, 'noventa': 90,
}
LETTERS = {
    'á': 'a', 'à': 'a', 'bê': 'b', 'cê': 'c', 'dê': 'd', 'efe': 'f', 'éfe': 'f',
    'gê': 'g', 'guê': 'g', 'jota': 'j', 'cá': 'k', 'éle': 'l', 'eme': 'm', 'éme': 'm',
    'ene': 'n', 'éne': 'n', 'ó': 'o', 'pê': 'p', 'quê': 'q', 'erre': 'r', 'érre': 'r',
    'sê': 's', 'ésse': 's', 'tê': 't', 'u': 'u', 'ú': 'u', 'vê': 'v', 'dáblio': 'w',
    'xê': 'x', 'xis': 'x', 'zê': 'z', 'i': 'i', 'í': 'i', 'e': 'e', 'o': 'o',
}
_TENS = 'vinte|trinta|quarenta|cinquenta|sessenta|setenta|oitenta|noventa'
_UNITS = 'um|uma|dois|duas|três|tres|quatro|cinco|seis|sete|oito|nove'
RE_TENS_E = re.compile(rf'\b({_TENS})\s+e\s+({_UNITS})\b')


def _tens_e(m):
    return str(NUM_TENS[m.group(1)] + NUM_UNITS[m.group(2)])


def norm(s):
    """Minúsculas, com acentos, sem pontuação, números em dígitos, nomes de letras em letras."""
    s = (s or '').lower().replace('’', "'").replace('…', ' ').replace('–', ' ').replace('-', ' ')
    s = re.sub(r'[^a-záàâãéêíóôõúüç0-9\s]+', ' ', s)
    s = re.sub(r'\s+', ' ', s).strip()
    s = RE_TENS_E.sub(_tens_e, s)
    out = []
    for w in s.split():
        if w in NUM_TENS:
            out.append(str(NUM_TENS[w]))
        elif w in NUM_UNITS:
            out.append(str(NUM_UNITS[w]))
        elif w in LETTERS:
            out.append(LETTERS[w])
        else:
            out.append(w)
    t = ' '.join(out)
    t = re.sub(r'\bpor qu[eê]\b', 'porque', t)
    t = re.sub(r'\bporqu[eê]\b', 'porque', t)
    return re.sub(r'\s+', ' ', t).strip()


def _raw_norm(s):
    """Normalização crua (só minúsculas/pontuação), para comparar com a normalizada."""
    s = (s or '').lower()
    s = re.sub(r'[^a-záàâãéêíóôõúüç0-9\s]+', ' ', s)
    return re.sub(r'\s+', ' ', s).strip()


def ratio(orig, asr):
    a, b = norm(orig), norm(asr)
    if not b:
        return 0.0
    return round(difflib.SequenceMatcher(None, a, b).ratio(), 4)


# ---------------------------------------------------------------- run (ASR)


def load_inventory():
    d = json.load(open(INV, encoding='utf-8'))
    allstr, cat_of = {}, {}
    for cat, v in d.items():
        for s in v:
            h = hashlib.sha1(s.encode('utf-8')).hexdigest()
            allstr.setdefault(h, s)
            cat_of.setdefault(h, cat)
    return [(h, allstr[h], cat_of[h], os.path.join(AUDIO, h + '.mp3')) for h in sorted(allstr)
            if os.path.exists(os.path.join(AUDIO, h + '.mp3'))]


def assign_segments(segs, spans):
    """Alinha segmentos (com timestamps) aos clips por DP monotónico.
    segs: lista de {'start','end','text'}; spans: lista de (start,end).
    Devolve lista (por clip) de índices de segmentos atribuídos."""
    n, m_clips = len(segs), len(spans)
    INF = 1e18
    dp = [[INF] * (n + 1) for _ in range(m_clips + 1)]
    par = [[None] * (n + 1) for _ in range(m_clips + 1)]
    dp[0][0] = 0.0
    EMPTY_PEN = 0.35

    def seg_cost(sg, start, end):
        mid = (sg['start'] + sg['end']) / 2
        if mid < start:
            return start - mid
        if mid > end:
            return mid - end
        return 0.0

    for jj in range(1, m_clips + 1):
        cs, ce = spans[jj - 1]
        for ii in range(n + 1):
            if dp[jj - 1][ii] + EMPTY_PEN < dp[jj][ii]:
                dp[jj][ii] = dp[jj - 1][ii] + EMPTY_PEN
                par[jj][ii] = ('empty', ii)
            acc = 0.0
            for kk in range(ii - 1, -1, -1):
                acc += seg_cost(segs[kk], cs, ce)
                if dp[jj - 1][kk] + acc < dp[jj][ii]:
                    dp[jj][ii] = dp[jj - 1][kk] + acc
                    par[jj][ii] = ('take', kk)
    assign = [[] for _ in range(m_clips)]
    jj, ii = m_clips, n
    while jj > 0:
        kind, kk = par[jj][ii]
        if kind == 'empty':
            jj -= 1
        else:
            assign[jj - 1] = list(range(kk, ii))
            ii = kk
            jj -= 1
    return assign


def run_asr(out_path, model_name='large-v3', threads=4, limit=None):
    import numpy as np
    from faster_whisper import WhisperModel
    from faster_whisper.audio import decode_audio

    items = load_inventory()
    print(f'{len(items)} clips PT', flush=True)
    done = {}
    if os.path.exists(out_path):
        for line in open(out_path, encoding='utf-8'):
            try:
                r = json.loads(line)
                done[r['sha1']] = r
            except Exception:
                pass
        print(f'retomando: {len(done)} já feitos', flush=True)
    todo = [it for it in items if it[0] not in done]
    if limit:
        todo = todo[:limit]
    print(f'faltam {len(todo)}', flush=True)
    if not todo:
        return

    t0 = time.time()
    model = WhisperModel(model_name, device='cpu', compute_type='int8', cpu_threads=threads)
    print(f'modelo {model_name} carregado em {time.time()-t0:.1f}s', flush=True)

    fh = open(out_path, 'a', encoding='utf-8')
    n_done = len(done)
    t_all = time.time()
    i = 0
    while i < len(todo):
        win, cur = [], 0.0
        while i < len(todo):
            h, s, cat, path = todo[i]
            dur = os.path.getsize(path) * 8 / 32000.0  # estimativa (MP3 32 kbps)
            add = dur + (GAP if win else 0.0)
            if win and cur + add > MAXWIN:
                break
            win.append(todo[i])
            cur += add
            i += 1
        parts, spans, t = [], [], 0.0
        for h, s, cat, path in win:
            try:
                a = decode_audio(path, sampling_rate=SR)
            except Exception as e:
                fh.write(json.dumps({'sha1': h, 'text': s, 'cat': cat, 'asr': '', 'err': repr(e),
                                     'ratio': 0.0, 'cls': 'ERRO', 'dur': 0.0}, ensure_ascii=False) + '\n')
                fh.flush()
                n_done += 1
                continue
            dur = len(a) / SR
            if parts:
                parts.append(np.zeros(int(GAP * SR), dtype=np.float32))
                t += GAP
            spans.append((len(spans), h, dur, t, t + dur))
            parts.append(a)
            t += dur
        if not parts:
            continue
        wave = np.concatenate(parts)
        segs, info = model.transcribe(wave, language='pt', beam_size=1, vad_filter=False,
                                      condition_on_previous_text=False, word_timestamps=True)
        segs = [{'start': sg.start, 'end': sg.end, 'text': sg.text.strip()} for sg in segs]
        assign = assign_segments(segs, [(a, b) for _, _, _, a, b in spans])
        # texto/categoria de cada clip da janela (``win``), NÃO do último item do loop
        by_h = {h: (s, cat) for h, s, cat, _p in win}
        for idx_c, (k, h, dur, start, end) in enumerate(spans):
            asr = ' '.join(segs[t]['text'] for t in assign[idx_c] if segs[t]['text']).strip()
            s, cat = by_h[h]
            rn = ratio(s, asr)
            rec = {'sha1': h, 'text': s, 'cat': cat, 'asr': asr, 'ratio': rn,
                   'cls': 'VAZIO' if not norm(asr) else ('OK' if rn >= 0.9 else 'SUSPEITO'),
                   'dur': round(dur, 2)}
            fh.write(json.dumps(rec, ensure_ascii=False) + '\n')
            n_done += 1
        fh.flush()
        el = time.time() - t_all
        print(f'janela {len(win)} clips, total {n_done}/{len(items)} ({el:.0f}s, {el/max(1,n_done-len(done)):.2f}s/clip)', flush=True)
    fh.close()
    print(f'FIM {n_done} clips em {time.time()-t_all:.1f}s', flush=True)


# ---------------------------------------------------------------- report


def analyze(jsonl):
    rows = []
    for line in open(jsonl, encoding='utf-8'):
        line = line.strip()
        if not line:
            continue
        try:
            r = json.loads(line)
        except Exception:
            continue
        if r.get('err'):
            r['nr'] = 0.0
            r['ncls'] = 'ERRO'
        else:
            a = norm(r.get('asr', ''))
            r['nr'] = ratio(r['text'], r.get('asr', ''))
            r['ncls'] = 'VAZIO' if not a else ('OK' if r['nr'] >= 0.9 else 'SUSPEITO')
        rows.append(r)
    return rows


def relabel(jsonl):
    """Recalcula text/cat/ratio/cls a partir do inventário (sha1 -> frase).
    Não volta a correr ASR: só corrige metadados de transcrições já feitas."""
    inv = {h: (s, cat) for h, s, cat, _p in load_inventory()}
    rows, seen = [], set()
    for line in open(jsonl, encoding='utf-8'):
        line = line.strip()
        if not line:
            continue
        try:
            r = json.loads(line)
        except Exception:
            continue
        if r.get('sha1') in seen:
            continue
        seen.add(r['sha1'])
        s, cat = inv.get(r.get('sha1'), (r.get('text', ''), r.get('cat', '')))
        r['text'], r['cat'] = s, cat
        if r.get('err'):
            r['ratio'], r['cls'] = 0.0, 'ERRO'
        else:
            a = norm(r.get('asr', ''))
            r['ratio'] = ratio(s, r.get('asr', ''))
            r['cls'] = 'VAZIO' if not a else ('OK' if r['ratio'] >= 0.9 else 'SUSPEITO')
        rows.append(r)
    rows.sort(key=lambda r: r['sha1'])
    with open(jsonl, 'w', encoding='utf-8') as fh:
        for r in rows:
            fh.write(json.dumps(r, ensure_ascii=False) + '\n')
    return rows


def fmt_txt(s, n=90):
    s = (s or '').replace('|', '\\|').replace('\n', ' ')
    return s if len(s) <= n else s[:n - 1] + '…'


def build_report(rows, ve_md=None, notes_md=None):
    total = len(rows)
    cnt = collections.Counter(r['ncls'] for r in rows)
    ok, susp, vazio, erro = cnt['OK'], cnt['SUSPEITO'], cnt['VAZIO'], cnt.get('ERRO', 0)
    tasa = 100.0 * (susp + vazio) / total if total else 0
    by_cat = collections.defaultdict(collections.Counter)
    for r in rows:
        by_cat[r.get('cat', '?')][r['ncls']] += 1
    raw_ok = sum(1 for r in rows if not r.get('err')
                 and difflib.SequenceMatcher(None, _raw_norm(r['text']), _raw_norm(r.get('asr', ''))).ratio() >= 0.9)
    mean_r = sum(r['nr'] for r in rows) / total if total else 0
    mean_nv = sum(r['nr'] for r in rows if r['ncls'] != 'VAZIO') / max(1, total - vazio)
    bad = sorted((r for r in rows if r['ncls'] in ('SUSPEITO', 'VAZIO', 'ERRO')),
                 key=lambda r: (r['ncls'] == 'VAZIO', r['nr'], r['sha1']))
    near = sorted((r for r in rows if r['ncls'] == 'OK' and r['nr'] < 0.98),
                  key=lambda r: (r['nr'], r['sha1']))

    L = []
    A = L.append
    A('# JGP-48 — QA do áudio PT com ASR: os 6 841 MP3 dizem o que deviam?')
    A('')
    A('Verificação automática de **conteúdo** da biblioteca de áudio PT-PT (`assets/audio/pt/`),')
    A('porque até agora só se testava existência, tamanho, duração e a chave sha1 do manifest.')
    A('Cada MP3 foi transcrito com Whisper (`faster-whisper large-v3`, CTranslate2 int8, CPU) e')
    A('comparado com a frase original do inventário (`tools/audio/phrases_pt.json`).')
    A('')
    A(f'- **Transcrições (reaproveitáveis):** `docs/audit/audio-asr-2026-12-17.jsonl` — {total} linhas, '
      'uma por MP3 (`sha1`, `text`, `cat`, `asr`, `ratio`, `cls`, `dur`).')
    A('- **Data:** execução de 18 de dezembro de 2026; nomes de ficheiro fixados no cartão (`2026-12-17`).')
    A('- **Nada foi apagado nem regravado:** esta tarefa só lê os MP3 e escreve relatório/jsonl.')
    A('- **Ferramenta:** `tools/audio/asr_qa.py` (`run` transcreve, `report` gera este relatório).')
    A('')
    A('## Resultado')
    A('')
    A('| Classificação | Critério | MP3 | % |')
    A('|---|---|---:|---:|')
    A(f'| **OK** | similaridade ≥ 0,90 | {ok} | {100.0*ok/total:.2f}% |')
    A(f'| **SUSPEITO** | texto transcrito e similaridade < 0,90 | {susp} | {100.0*susp/total:.2f}% |')
    A(f'| **VAZIO** | o ASR não devolveu texto | {vazio} | {100.0*vazio/total:.2f}% |')
    if erro:
        A(f'| **ERRO** | falha ao ler/transcrever | {erro} | {100.0*erro/total:.2f}% |')
    A(f'| **Total** | | {total} | 100% |')
    A('')
    A(f'- **Taxa de suspeitos (SUSPEITO + VAZIO): {susp+vazio}/{total} = {tasa:.2f}%**.')
    A(f'- Similaridade média normalizada, sem os vazios: **{mean_nv:.3f}**; com os vazios a contar 0: **{mean_r:.3f}**.')
    A(f'- Com a normalização crua do 1.º passe (sem números/letras), OK={raw_ok}/{total} — a diferença é')
    A('  sobretudo «dezoito» ⇄ «18» e nomes de letras («pê» ⇄ «P»), que a normalização do passo 2 resolve.')
    A('')
    A('### Por categoria do inventário')
    A('')
    A('| Categoria | Total | OK | SUSPEITO | VAZIO | % ok |')
    A('|---|---:|---:|---:|---:|---:|')
    for cat in sorted(by_cat):
        c = by_cat[cat]
        t = sum(c.values())
        A(f"| {cat} | {t} | {c['OK']} | {c['SUSPEITO']} | {c['VAZIO']} | {100.0*c['OK']/t:.1f}% |")
    A('')
    A('## Como foi medido')
    A('')
    A('### Escolha do motor (tempos medidos)')
    A('')
    A('| Opção | Medição | Resultado |')
    A('|---|---|---|')
    A('| `whisper-stt` do llama-swap (`/v1/audio/transcriptions`, 192.168.1.5:8082) | **8,4–10,1 s/clip** '
      '(12 clips) | rejeitado: 6841 clips ≈ 16 h e pior em clips curtos («vé» → «E aí», «vê» → «E aí», «Um» → «E aí») |')
    A('| `faster-whisper large-v3` int8 CPU, 1 clip isolado | **6,49 s/clip** (50 clips = 324 s; carga ~4 s) | '
      'referência: 6841 clips ≈ 12,3 h |')
    A('| `faster-whisper large-v3` int8 CPU, **janelas de ~29 s** com vários clips + `word_timestamps` + alinhamento DP | '
      '**~1,5 s/clip** | **escolhido** (~4,3× mais rápido) |')
    A('')
    A('O encoder do Whisper processa sempre uma janela de 30 s (custo fixo por janela, independente da')
    A('duração do clip): empacotar dezenas de MP3 curtos numa janela aproveita quase todo o encoder.')
    A('Entre clips vão 0,8 s de silêncio; os segmentos com timestamps devolvidos pelo Whisper são')
    A('atribuídos aos clips por **programação dinâmica monotónica** (ordem preservada, segmento ao clip')
    A('temporalmente mais compatível), tolerante à deriva de ~0,3–1 s dos timestamps em áudio concatenado.')
    A('')
    A('**Validação contra o modo isolado** (50 clips amostrados por todos os comprimentos + «vé»/«vê»):')
    A('similaridade média normalizada **0,919**, 44/50 OK — contra 0,883/39 OK do modo isolado (o')
    A('empacotado tem mais contexto e acerta mais; onde difere é sobretudo formatação de números).')
    A('Tempo: 79 s contra 324 s. Um primeiro protótipo (atribuição por centro de palavra) perdia o')
    A('«Muito bem!» inicial em ~2% dos clips por deriva; com o DP, 11/12 clips «Muito bem!» mantêm o')
    A('prefixo (o 12.º é omissão do próprio Whisper, também no modo isolado).')
    A('')
    A('### Normalização (aplicada aos dois lados)')
    A('')
    A('- minúsculas, manter acentos;')
    A('- tirar pontuação (`. , ! ? : ; « » … -`), colapsar espaços;')
    A('- **números por extenso ⇄ dígitos**: `um/uma`→1, `dois/duas`→2 … `nove`→9, `dez`…`dezanove`→10…19,')
    A('  `vinte`→20 … `noventa`→90, e compostos `vinte e cinco`→25, `trinta e dois`→32 (o inventário já')
    A('  tem dígitos em «O número que falta está entre 1 e 3», o ASR ora escreve `18` ora `dezoito`);')
    A('- **nomes de letras → letra**: `á`→a, `bê`→b, `cê`→c, `dê`→d, `éfe`→f, `guê`/`gê`→g, `jota`→j,')
    A('  `cá`→k, `éle`→l, `éme`→m, `éne`→n, `pê`→p, `érre`→r, `ésse`→s, `tê`→t, `ú`→u, `vê`→v, `zê`→z')
    A('  (o ASR escreve a letra, a frase diz o nome);')
    A('- `por que`/`porquê` → `porque` (o ASR junta quase sempre).')
    A('')
    A('Similaridade = `difflib.SequenceMatcher(...).ratio()` sobre as formas normalizadas (0–1).')
    A('Classificação: **OK ≥ 0,90**, **SUSPEITO < 0,90**, **VAZIO** quando a transcrição não tem nenhum')
    A('carácter alfanumérico. O jsonl guarda o `ratio`/`cls` já normalizados (mesma regra deste relatório).')
    A('')
    if ve_md:
        A('## Veredicto sobre o «vé»')
        A('')
        A(ve_md.rstrip())
        A('')
    A(f'## Top {min(100, len(bad))} suspeitos (piores primeiro)')
    A('')
    A('Ordenados por similaridade normalizada crescente; os VAZIO vão no fim (similaridade 0).')
    A('Caminho do MP3 = `assets/audio/pt/<sha1>.mp3`; a coluna *sha1* identifica o ficheiro.')
    A('')
    A('| # | Ratio | Cls | Frase original | Transcrição ASR | sha1 |')
    A('|---:|---:|---|---|---|---|')
    for i, r in enumerate(bad[:100], 1):
        A(f"| {i} | {r['nr']:.2f} | {r['ncls']} | {fmt_txt(r['text'])} | {fmt_txt(r.get('asr',''))} | `{r['sha1']}` |")
    A('')
    if len(bad) > 100:
        A(f'… e mais {len(bad)-100} suspeitos/vazios (lista completa no jsonl: linhas com `cls != "OK"`).')
        A('')
    if vazio:
        A('### Clips sem texto (VAZIO)')
        A('')
        A('| Frase original | Duração (s) | sha1 |')
        A('|---|---:|---|')
        for r in sorted((x for x in rows if x['ncls'] == 'VAZIO'), key=lambda x: (len(x['text']), x['text'])):
            A(f"| {fmt_txt(r['text'])} | {r.get('dur', 0):.2f} | `{r['sha1']}` |")
        A('')
    if near:
        A(f'### Quase OK (0,90 ≤ ratio < 0,98): {len(near)} clips')
        A('')
        A('Diferenças pequenas (uma palavra, um «o» a mais, `-` vs `por`); contam como OK.')
        A('')
        A('| Ratio | Frase | ASR | sha1 |')
        A('|---:|---|---|---|')
        for r in near[:60]:
            A(f"| {r['nr']:.2f} | {fmt_txt(r['text'])} | {fmt_txt(r.get('asr',''))} | `{r['sha1']}` |")
        if len(near) > 60:
            A(f'| … | +{len(near)-60} | | |')
        A('')
    if notes_md:
        A('## Erros reais? (para decisão do Rogério — nada foi alterado)')
        A('')
        A(notes_md.rstrip())
        A('')
    A('## Como reproduzir')
    A('')
    A('```bash')
    A('# 1) transcrições (retomável; salta sha1 já presentes no jsonl)')
    A('env -u PYTHONPATH <venv-com-faster-whisper>/bin/python3 tools/audio/asr_qa.py run \\')
    A('    --out docs/audit/audio-asr-2026-12-17.jsonl')
    A('# 2) relatório')
    A('python3 tools/audio/asr_qa.py report \\')
    A('    --jsonl docs/audit/audio-asr-2026-12-17.jsonl --out docs/audit/audio-asr-qa-2026-12-17.md')
    A('```')
    A('')
    A('Venv desta execução: `~/.hermes/installs/1915ff20d996bfef/environments/ce8f57bfeb0743afbb4eb5c7bb329558/venv`')
    A('(`faster-whisper 1.2.1`; modelo `large-v3` em cache local `~/.cache/huggingface/hub/models--Systran--')
    A('faster-whisper-large-v3`, ~3 GB).')
    A('')
    return '\n'.join(L)


def main():
    ap = argparse.ArgumentParser(description=__doc__.split('\n')[0])
    sub = ap.add_subparsers(dest='cmd', required=True)
    r = sub.add_parser('run')
    r.add_argument('--out', default=os.path.join(REPO, 'docs', 'audit', 'audio-asr-2026-12-17.jsonl'))
    r.add_argument('--model', default='large-v3')
    r.add_argument('--threads', type=int, default=4)
    r.add_argument('--limit', type=int, default=None)
    p = sub.add_parser('report')
    p.add_argument('--jsonl', default=os.path.join(REPO, 'docs', 'audit', 'audio-asr-2026-12-17.jsonl'))
    p.add_argument('--out', default=os.path.join(REPO, 'docs', 'audit', 'audio-asr-qa-2026-12-17.md'))
    p.add_argument('--ve', default=None, help='ficheiro markdown com o veredicto do «vé»')
    p.add_argument('--notes', default=None, help='ficheiro markdown com a secção de erros reais')
    rl = sub.add_parser('relabel')
    rl.add_argument('--jsonl', default=os.path.join(REPO, 'docs', 'audit', 'audio-asr-2026-12-17.jsonl'))
    args = ap.parse_args()
    if args.cmd == 'run':
        run_asr(args.out, args.model, args.threads, args.limit)
    elif args.cmd == 'relabel':
        rows = relabel(args.jsonl)
        c = collections.Counter(x['cls'] for x in rows)
        print(f'reetiquetado {args.jsonl}; total={len(rows)} {dict(c)}')
    else:
        rows = analyze(args.jsonl)
        ve = open(args.ve, encoding='utf-8').read() if args.ve and os.path.exists(args.ve) else None
        notes = open(args.notes, encoding='utf-8').read() if args.notes and os.path.exists(args.notes) else None
        md = build_report(rows, ve, notes)
        open(args.out, 'w', encoding='utf-8').write(md)
        c = collections.Counter(x['ncls'] for x in rows)
        print(f'escrito {args.out} ({len(md)} chars); total={len(rows)} {dict(c)}')


if __name__ == '__main__':
    main()
