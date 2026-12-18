#!/usr/bin/env node
/* Gera o inventário de frases para a biblioteca de áudio (PT e EN) a partir dos packs de
   idioma de assets/app.js (packPT() / packEN()).

   O inventário é a fonte de verdade do que pode existir em assets/audio/<lang>/*.mp3: para
   cada categoria enumera as frases que o motor dos jogos + demonstrações podem dizer (as
   mesmas chamadas a P.m/P.ui), resolve [mostra|fala] → fala e {L} → nome da letra (como
   say() em runtime), e remove duplicados dentro de cada categoria.

   Uso:
     node tools/audio/build_inventory.mjs            # valida PT contra phrases_pt.json e escreve phrases_en.json
     node tools/audio/build_inventory.mjs --check    # não escreve: sai 1 se phrases_en.json diferir
     node tools/audio/build_inventory.mjs --lang en --out tools/audio/phrases_en.json

   O PT existente (tools/audio/phrases_pt.json) nunca é reescrito: o script confirma que o
   gerador reproduz exatamente as suas 6 842 entradas / 6 841 frases únicas (senão sai 1).
*/
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..', '..');
const APP = path.join(ROOT, 'assets', 'app.js');
const PT_INV = path.join(HERE, 'phrases_pt.json');
const EN_INV = path.join(HERE, 'phrases_en.json');

const OBJ = ['d-maca', 'd-bola', 'd-peixe', 'd-estrela', 'd-carro', 'd-joaninha', 'd-banana', 'd-pato', 'd-flor', 'd-balao', 'd-morango'];
const cap = s => s[0].toUpperCase() + s.slice(1);
const rng = (a, b) => { const r = []; for (let i = a; i <= b; i++) r.push(i); return r; };
const uniq = arr => [...new Set(arr)];

function loadPacks() {
  const src = fs.readFileSync(APP, 'utf8');
  const ini = src.indexOf('function packPT(){');
  const fim = src.indexOf('const PACKS={pt:packPT(),en:packEN()}');
  if (ini < 0 || fim < 0) throw new Error('não encontrei packPT()/packEN() em ' + APP);
  const memIni = src.indexOf('const MEMPT=');
  const memFim = src.indexOf('];', src.indexOf('const MEMEN=')) + 2;
  if (memIni < 0 || memFim < 2) throw new Error('não encontrei MEMPT/MEMEN em ' + APP);
  const sandbox = {
    APP_TAGLINE: 'Jogos para miúdos curiosos',
    navigator: { language: 'en-GB' }, // voz por omissão en-GB (P.fala): ladybird, não ladybug
    voice: null,
    console, Math, Object, Array, String, Number, isFinite,
    cap,
    pick: a => a[0],
    lt: c => [c, sandbox.__P.NAMES[c]],
  };
  vm.createContext(sandbox);
  const memSrc = src.slice(memIni, memFim);
  const corpo = src.slice(ini, fim);
  vm.runInContext(memSrc + '\n' + corpo + '\n;this.__packs={pt:packPT(),en:packEN()};', sandbox, { filename: 'packs.js' });
  const packs = sandbox.__packs;
  for (const k of Object.keys(packs)) packs[k].__ctx = sandbox;
  return packs;
}

function buildInventory(lang, packs) {
  const p = packs[lang];
  if (!p) throw new Error('idioma desconhecido: ' + lang);
  p.__ctx.__P = p;
  const m = p.m, u = p.ui;
  const nome = l => p.NAMES[l];
  const say = msg => msg.replace(/\[([^|\]]*)\|([^\]]*)\]/g, '$2').replace(/\{(\w)\}/g, (_, l) => nome(l));
  const inv = {};

  // A_fixas: frases dos ecrãs (bem, quem, agora, demonstrações, memória, formas, ler, pontinhos,
  // empate, companhia e onboarding)
  inv.A_fixas = uniq([
    m.bem, m.quem, m.agora, m.dl4, m.dn3, m.memPrompt, m.memFim, m.formasRodado, m.lerPrompt, m.pontPrompt, m.dueloEmpate,
    u.compH + '. ' + u.compSub, u.compH + '. ' + u.duelFaltam, u.onbPronto,
    u.onbAnuncio(1, 3, u.onbQtdH), u.onbAnuncio(2, 3, u.onbNomesH), u.onbAnuncio(3, 3, u.onbIdadeH1), u.onbAnuncio(3, 3, u.onbIdadeH),
  ]);

  // A_voz_pais: letraFrase(v) para cada forma falada de NAMES e ALT (painel dos pais)
  const formas = new Set();
  for (const L of Object.keys(p.NAMES)) formas.add(p.NAMES[L]);
  for (const L of Object.keys(p.ALT || {})) for (const v of p.ALT[L]) formas.add(v);
  inv.A_voz_pais = uniq([...formas].map(v => m.letraFrase(v)));

  // B_letras: Caça às Letras (por palavra e por letra; distrator usa a própria letra)
  {
    const arr = [];
    for (const L of Object.keys(p.W)) {
      for (const w of p.W[L]) {
        const word = w[0];
        arr.push(say(m.lOk(word, L)), say(m.lNo(word, L)), say(m.lAjuda(L, word)), say(m.lrOk(word, L)),
          say(m.lrPrompt(word)), say(m.dl2(word, L)), say(m.dl3(word, L)));
      }
      arr.push(say(m.lSem(L)), say(m.lrNo(L)), say(m.dl1(L)), say(m.letraFrase(L)));
    }
    inv.B_letras = uniq(arr);
  }

  // C_juntar: Build Words (SIL, P2, P3, LW), com e sem «Muito bem!», e as peças certas/erradas
  {
    const arr = [];
    for (const level of [1, 2, 3, 4, 5]) {
      // captura a lista de itens desse nível através do choose (a 1.ª chamada escolhe o 1.º)
      let items = null;
      p.juntar(level, (lista, kf) => { if (!items) items = lista; return items[0]; });
      for (const item of items) {
        const d = p.juntar(level, () => item);
        arr.push(say(d.prompt), say(d.fim), say(m.bem + ' ' + d.fim));
        for (const pc of d.alvo) {
          arr.push(say('[' + pc[0] + '|' + pc[1] + ']'), say(d.wrong(pc)));
        }
      }
    }
    inv.C_juntar = uniq(arr);
  }

  // D_contar: contar 1..20 com os 11 objetos, demos e erros
  {
    const arr = [];
    for (const o of OBJ) arr.push(m.cPrompt(o), m.dc1(o));
    for (const o of OBJ) for (let n = 1; n <= 20; n++) arr.push(m.cOk(n, o), m.dc2(n, o));
    for (let x = 1; x <= 20; x++) arr.push(m.cNo(x));
    inv.D_contar = uniq(arr);
  }

  // E_numeros: encontrar números 1..20 (camada 3 do jogo usa objetos, 1..20 nas opções ok/prompt;
  // distratores de 1..10 para nqNo e ±3 para nNo nos dois blocos 1–10 / 11–20)
  {
    const arr = [];
    for (let n = 1; n <= 20; n++) arr.push(m.nPrompt(n), m.nOk(n));
    for (const g of [rng(1, 10), rng(11, 20)]) {
      for (const n of g) for (let x = Math.max(g[0], n - 3); x <= Math.min(g[g.length - 1], n + 3); x++) if (x !== n) arr.push(m.nNo(x, n));
    }
    arr.push(m.dn1(1, 5), m.dn1(1, 10), m.dn1(11, 20), m.dn3);
    for (const o of OBJ) for (let n = 1; n <= 20; n++) arr.push(m.nqOk(n, o), m.nqPrompt(n, o));
    for (const o of OBJ) {
      for (const n of rng(1, 10)) for (let k = Math.max(1, n - 3); k <= Math.min(10, n + 3); k++) if (k !== n) arr.push(m.nqNo(k, n, o));
    }
    inv.E_numeros = uniq(arr);
  }

  // F_somar: todas as somas até 10 (a+b ≤ 10) com os 11 objetos, sNo (1..10, ambas as
  // concordâncias) e o que a demonstração diz (ds1 a=4,3,6; ds2 b=1,2,4; ds3)
  {
    const arr = [];
    for (let a = 1; a <= 9; a++) for (let b = 1; b <= 9; b++) if (a + b <= 10) {
      arr.push(m.sFim(a, b, a + b));
      for (const o of OBJ) arr.push(m.sPrompt(a, b, o));
    }
    for (let x = 1; x <= 10; x++) for (const o of OBJ) arr.push(m.sNo(x, o));
    for (const o of OBJ) {
      for (const a of [4, 3, 6]) arr.push(m.ds1(a, o));
      for (const b of [1, 2, 4]) arr.push(m.ds2(b, o));
      arr.push(m.ds3(o));
    }
    inv.F_somar = uniq(arr);
  }

  // G_mais: mais/menos com números (1..10 e 1..20, todos os pares ordenados) e com objetos
  // (1..10), distratores possíveis (k<10 para «mais», k>1 para «menos») e demos
  {
    const arr = [];
    for (let n = 1; n <= 10; n++) for (let k = 1; k <= 10; k++) if (n !== k) {
      for (const o of OBJ) arr.push(m.mgOk(n, k, o, n > k));
    }
    for (let k = 1; k <= 10; k++) for (const o of OBJ) {
      if (k < 10) arr.push(m.mgNo(k, o, true));
      if (k > 1) arr.push(m.mgNo(k, o, false));
    }
    for (const o of OBJ) for (const mais of [true, false]) arr.push(m.mgPrompt(o, mais));
    for (let n = 1; n <= 20; n++) for (let k = 1; k <= 20; k++) if (n !== k) arr.push(m.mnOk(n, k, n > k));
    for (let x = 1; x <= 20; x++) {
      if (x < 20) arr.push(m.mnNo(x, true));
      if (x > 1) arr.push(m.mnNo(x, false));
    }
    for (const mais of [true, false]) arr.push(m.mnPrompt(mais));
    for (const hi of [5, 10, 20]) arr.push(m.dm1(hi));
    for (const a of [4, 12]) arr.push(m.dm2(a));
    for (const [b, a] of [[7, 4], [17, 12]]) { arr.push(m.dm3(b, a), m.dm4(b, a)); }
    for (const o of OBJ) {
      for (const n of [2, 5, 6, 9]) arr.push(m.dg1(n, o));
      arr.push(m.dg2(5, 2, o), m.dg2(9, 6, o), m.dg3(6, 9, o));
    }
    inv.G_mais = uniq(arr);
  }

  // H_memoria: nomes dos 16 pares
  inv.H_memoria = uniq(p.MEM.map(x => x[1]));

  // I_formas: 5 formas (pergunta, pergunta+rodado, ok, errados)
  {
    const arr = [];
    for (const a of p.FORM) {
      const pr = m.formasPrompt(a[2], a[1]);
      arr.push(pr, pr + ' ' + m.formasRodado, m.formasOk(a[2], a[1]));
      for (const x of p.FORM) if (x[0] !== a[0]) arr.push(m.formasNo(x[2], x[1], a[2], a[1]));
    }
    inv.I_formas = uniq(arr);
  }

  // J_palmas: Bater Palmas (palavras, comparações entre contagens diferentes, PALN)
  {
    const arr = [], PAL = p.PAL;
    for (const w of PAL) {
      const n = w.s.length;
      arr.push(m.palmasPrompt(w), m.palmasOk(w, n), m.palmasNo(w), m.palmasCmpOk(w, n), m.palmasCmpNo(w, n));
    }
    for (const a of PAL) for (const b of PAL) if (a !== b && a.s.length !== b.s.length) arr.push(m.palmasCmp(a.p, b.p));
    for (let i = 1; i <= 4; i++) arr.push(p.PALN[i]);
    inv.J_palmas = uniq(arr);
  }

  // K_comeca: por cada palavra de cada som (ok + «ouve outra vez»)
  {
    const arr = [];
    for (const s of p.SOM) for (const w of s.pal) arr.push(m.somOk(w[0], s.l), m.somNo(s.fala, w[0]));
    inv.K_comeca = uniq(arr);
  }

  // L_rimar: por cada conjunto, as 6 permutações das 3 opções (prompt e repetição) das
  // distrações do nível (`no`; nos níveis 1 também `mesmo`) + o par que rima
  {
    const arr = [];
    const perms = a => a.length <= 1 ? [a] : a.flatMap((x, i) => perms(a.slice(0, i).concat(a.slice(i + 1))).map(r => [x, ...r]));
    for (const set of p.RIM) {
      arr.push(m.rimaOk(set.p, set.ok[0], set.fim));
      const pares = set.n === 3 ? [set.no] : [set.no, set.mesmo];
      for (const pair of pares) {
        const nomes = [set.ok[0], pair[0][0], pair[1][0]];
        for (const perm of perms(nomes)) arr.push(m.rimaPrompt(set.p, perm), m.rimaNo(set.p, perm));
      }
    }
    inv.L_rimar = uniq(arr);
  }

  // M_ler: por cada conjunto (ok, leitura lenta); o prompt só se diz no nível 1
  {
    const arr = [];
    const lento = set => (set.s && set.s.length ? set.s : [set.ok]).join('-');
    for (const set of p.LER) {
      arr.push(m.lerOk(set.ok), m.lerNo(lento(set)));
      if (set.n === 1) arr.push(m.lerPrompt1(set.ok));
    }
    inv.M_ler = uniq(arr);
  }

  // N_pontinhos: 4 níveis (dado 1–3/1–5/1–6 e ten-frame 5–10), ok e dica
  {
    const arr = [];
    const DADO_G = { 1: [[4]], 2: [[0, 8]], 3: [[0, 4, 8]], 4: [[0, 2], [6, 8]], 5: [[0, 2, 6, 8], [4]], 6: [[0, 3, 6], [2, 5, 8]] };
    const PONT_LIM = [[1, 3], [1, 5], [1, 6], [5, 10]];
    const grupos = (n, padrao) => padrao === 'tenframe' ? (n <= 5 ? [n] : [5, n - 5]) : DADO_G[n].map(g => g.length);
    for (let level = 1; level <= 4; level++) {
      const [lo, hi] = PONT_LIM[level - 1], padrao = level >= 4 ? 'tenframe' : 'dado';
      for (let n = lo; n <= hi; n++) {
        const g = grupos(n, padrao);
        arr.push(m.pontOk(n, g), m.pontDica(n, g));
      }
    }
    inv.N_pontinhos = uniq(arr);
  }

  // O_falta: todas as sequências dos 5 bancos (comprimentos 4 e 5, espaço no meio) + demos
  {
    const arr = [];
    const termos = (lo, hi, passo, dir) => { const t = []; for (let x = lo; x <= hi; x += passo) t.push(x); return dir < 0 ? t.reverse() : t; };
    const banco = (lo, hi, passo, dir) => {
      const t = termos(lo, hi, passo, dir), lista = [];
      for (const len of [4, 5]) for (let i = 0; i + len <= t.length; i++) {
        const nums = t.slice(i, i + len);
        for (let miss = 1; miss < len - 1; miss++) lista.push({ nums, miss });
      }
      return lista;
    };
    const BANCOS = [banco(1, 5, 1, 1), banco(1, 10, 1, 1), banco(1, 20, 1, 1), banco(1, 10, 1, -1),
      [].concat(banco(2, 20, 2, 1), banco(5, 30, 5, 1), banco(10, 50, 10, 1))];
    const frase = (nums, miss) => {
      let s = cap(p.NUM[nums[0]]);
      for (let i = 1; i < nums.length; i++) {
        if (i === miss) s += '…';
        else s += (i === miss + 1 ? ' ' : ', ') + p.NUM[nums[i]];
      }
      return s + '.';
    };
    const add = ({ nums, miss }) => {
      const n = nums[miss], antes = nums[miss - 1], depois = nums[miss + 1], f = frase(nums, miss);
      arr.push(m.faltaPrompt(f), m.faltaOk(n), m.faltaNo(f, antes, depois), m.faltaDica(antes, depois));
    };
    for (const b of BANCOS) for (const seq of b) add(seq);
    for (const seq of [
      { nums: [1, 2, 3, 4, 5], miss: 2 }, { nums: [3, 4, 5, 6, 7], miss: 2 }, { nums: [12, 13, 14, 15, 16], miss: 2 },
      { nums: [5, 4, 3, 2, 1], miss: 2 }, { nums: [2, 4, 6, 8, 10], miss: 2 },
    ]) add(seq);
    inv.O_falta = uniq(arr);
  }

  // Z_numeros: números 1..20 escritos por extenso com maiúscula
  inv.Z_numeros = uniq(p.NUM.slice(1, 21).map(cap));

  return inv;
}

function stats(inv) {
  const cats = Object.keys(inv);
  const entries = cats.reduce((a, k) => a + inv[k].length, 0);
  const unique = new Set(cats.flatMap(k => inv[k])).size;
  return { cats: cats.length, entries, unique };
}

function sameInventory(a, b) {
  const ka = Object.keys(a), kb = Object.keys(b);
  if (ka.length !== kb.length) return ['categorias diferentes: ' + ka.join(',') + ' vs ' + kb.join(',')];
  const diffs = [];
  for (const k of ka) {
    const sa = new Set(a[k]), sb = new Set(b[k] || []);
    if (!b[k]) { diffs.push(`categoria ${k} em falta`); continue; }
    if (a[k].length !== b[k].length) diffs.push(`${k}: ${a[k].length} vs ${b[k].length} entradas`);
    const falta = [...sa].filter(x => !sb.has(x));
    const sobra = [...sb].filter(x => !sa.has(x));
    if (falta.length) diffs.push(`${k}: faltam ${falta.length} (ex. ${JSON.stringify(falta[0])})`);
    if (sobra.length) diffs.push(`${k}: sobram ${sobra.length} (ex. ${JSON.stringify(sobra[0])})`);
  }
  return diffs;
}

function main() {
  const args = process.argv.slice(2);
  const check = args.includes('--check');
  const outIdx = args.indexOf('--out');
  const langIdx = args.indexOf('--lang');
  const lang = langIdx >= 0 ? args[langIdx + 1] : 'en';
  const outPath = outIdx >= 0 ? path.resolve(args[outIdx + 1]) : (lang === 'pt' ? PT_INV : lang === 'en' ? EN_INV : path.join(HERE, `phrases_${lang}.json`));
  const packs = loadPacks();

  for (const l of ['pt', 'en']) {
    const inv = buildInventory(l, packs);
    const st = stats(inv);
    const perCat = Object.keys(inv).map(k => `${k}=${inv[k].length}`).join(' ');
    console.log(`[${l}] ${st.cats} categorias, ${st.entries} entradas, ${st.unique} frases únicas`);
    console.log('  ' + perCat);
    if (l === 'pt' && fs.existsSync(PT_INV)) {
      const want = JSON.parse(fs.readFileSync(PT_INV, 'utf8'));
      const diffs = sameInventory(want, inv);
      if (diffs.length) {
        console.error('ERRO: o gerador não reproduz phrases_pt.json:');
        for (const d of diffs) console.error('  - ' + d);
        process.exit(1);
      }
      console.log('  OK: reproduz phrases_pt.json exatamente (mesmas categorias e frases)');
    }
    if (l === lang) {
      const txt = JSON.stringify(inv);
      if (check) {
        if (!fs.existsSync(outPath) || fs.readFileSync(outPath, 'utf8') !== txt) {
          console.error(`ERRO: ${path.relative(ROOT, outPath)} em falta ou desatualizado (correr: node tools/audio/build_inventory.mjs)`);
          process.exit(1);
        }
        console.log(`  OK: ${path.relative(ROOT, outPath)} atualizado`);
      } else {
        const velho = fs.existsSync(outPath) ? fs.readFileSync(outPath, 'utf8') : null;
        if (velho !== txt) fs.writeFileSync(outPath, txt);
        console.log(`  ${velho === txt ? 'igual' : 'escrito'}: ${path.relative(ROOT, outPath)} (${Buffer.byteLength(txt)} bytes)`);
      }
    }
  }
}

main();
