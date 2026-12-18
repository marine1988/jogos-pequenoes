/* ===== Identidade da app =====
   Nome e lema num só sítio: o título do documento e o cabeçalho da página inicial
   vêm daqui. Para mudar de nome outra vez, basta mexer nestas duas linhas (e no
   manifest.webmanifest, que é lido antes de o JavaScript correr). */
const APP_NAME='Sabichão';
const APP_TAGLINE='Jogos para miúdos curiosos';
/* Base da API de contas e ranking: relativa no site; no APK (file://) fala com produção. */
const API=location.protocol==='file:'?'https://sabichao-jogos.vercel.app':'';

/* ===== Utilitários ===== */
const $=id=>document.getElementById(id);
const el=(t,c)=>{const e=document.createElement(t);if(c)e.className=c;return e};
const pick=a=>a[Math.floor(Math.random()*a.length)];
const shuffle=a=>{a=a.slice();for(let i=a.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[a[i],a[j]]=[a[j],a[i]]}return a};
const sample=(a,n)=>shuffle(a).slice(0,n);
const cap=s=>s[0].toUpperCase()+s.slice(1);
const range=(a,b)=>{const r=[];for(let i=a;i<=b;i++)r.push(i);return r};
/* desenho da casa, pelo id do símbolo */
const des=id=>'<svg class="des" aria-hidden="true"><use href="#'+id+'"/></svg>';
/* objetos de contar (desenhos); o nome de cada um vem do idioma */
const OBJ=['d-maca','d-bola','d-peixe','d-estrela','d-carro','d-joaninha','d-banana','d-pato','d-flor','d-balao','d-morango'];
const GIDS=['letras','juntar','contar','numeros','mais','somar','memoria','formas','palmas','comeca','rimar','ler','pontinhos','falta'];
/* Formas geométricas do jogo "Formas": SVG desenhado em casa (nunca emoji), com o mesmo traço
   escuro dos outros desenhos e as cores da paleta. */
const TRACO='stroke="#101D33" stroke-width="3" stroke-linejoin="round"';
function formaDesenho(id,cor){
  if(id==='circulo')return '<circle cx="50" cy="50" r="38" fill="'+cor+'" '+TRACO+'/>';
  if(id==='quadrado')return '<rect x="12" y="12" width="76" height="76" rx="6" fill="'+cor+'" '+TRACO+'/>';
  if(id==='retangulo')return '<rect x="5" y="27" width="90" height="46" rx="6" fill="'+cor+'" '+TRACO+'/>';
  if(id==='triangulo')return '<path d="M50 10 93 86 7 86Z" fill="'+cor+'" '+TRACO+'/>';
  return '<path d="M50 6 62 36 94 40 70 61 77 93 50 75 23 93 30 61 6 40 38 36Z" fill="'+cor+'" '+TRACO+'/>';
}
/* rot e esc: formas rodadas e em tamanhos diferentes (nível 3). Escalas abaixo de 1 para a
   rotação não encostar às bordas do viewBox. */
function formaSVG(id,cor,rot,esc){
  const t=(rot||esc)?' transform="translate(50 50) rotate('+(rot||0)+') scale('+(esc||1)+') translate(-50 -50)"':'';
  return '<svg class="forma" viewBox="0 0 100 100" aria-hidden="true" focusable="false"><g'+t+'>'+formaDesenho(id,cor)+'</g></svg>';
}
/* objetos do jogo da memória: emoji (do banco da casa) + nome que a voz diz */
const MEMPT=[['🍎','maçã'],['⚽','bola'],['🐟','peixe'],['⭐','estrela'],['🚗','carro'],['🍌','banana'],['🦆','pato'],['🌸','flor'],
['🎈','balão'],['🍓','morango'],['🐱','gato'],['🌙','lua'],['🐻','urso'],['🚀','foguete'],['🍇','uva'],['☀️','sol']];
const MEMEN=[['🍎','apple'],['⚽','ball'],['🐟','fish'],['⭐','star'],['🚗','car'],['🍌','banana'],['🦆','duck'],['🌸','flower'],
['🎈','balloon'],['🍓','strawberry'],['🐱','cat'],['🌙','moon'],['🐻','bear'],['🚀','rocket'],['🍇','grapes'],['☀️','sun']];

/* ===== Idiomas =====
   Cada idioma é uma variante completa do jogo: banco de palavras, letras e os seus nomes, números,
   peças do jogo de juntar, frases ditas pela voz e textos do ecrã. O motor dos jogos é o mesmo.
   Nas frases: {M} = letra (mostra M, diz o nome da letra); [PA|pá] = mostra PA, diz "pá". */
let LANG='pt',P=null,PRON={},voice=null;
const nome=l=>PRON[l]||P.NAMES[l];
const lt=c=>[c,nome(c)];

function packPT(){
const W={
A:[['abelha','🐝'],['avião','✈️'],['árvore','🌳'],['ananás','🍍'],['anel','💍'],['aranha','🕷️'],['autocarro','🚌'],['abacate','🥑']],
B:[['bola','⚽'],['banana','🍌'],['barco','⛵'],['borboleta','🦋'],['bolo','🎂'],['bicicleta','🚲'],['balão','🎈'],['bebé','👶'],['baleia','🐳'],['batata','🥔']],
C:[['cão','🐶'],['casa','🏠'],['cavalo','🐴'],['coelho','🐰'],['cama','🛏️'],['coração','❤️'],['comboio','🚂'],['carro','🚗'],['coroa','👑'],['cogumelo','🍄']],
D:[['dado','🎲'],['dente','🦷'],['dinossauro','🦕'],['dragão','🐉'],['diamante','💎']],
E:[['elefante','🐘'],['estrela','⭐'],['escola','🏫'],['erva','🌿'],['esquilo','🐿️']],
F:[['flor','🌸'],['fogo','🔥'],['formiga','🐜'],['folha','🍃'],['foguetão','🚀'],['fantasma','👻'],['fada','🧚']],
G:[['gato','🐱'],['galinha','🐔'],['guitarra','🎸'],['gorila','🦍'],['golfinho','🐬'],['galo','🐓']],
I:[['ilha','🏝️'],['igreja','⛪'],['ioiô','🪀']],
J:[['joaninha','🐞'],['janela','🪟'],['jornal','📰']],
L:[['leão','🦁'],['lua','🌙'],['lápis','✏️'],['laranja','🍊'],['limão','🍋'],['livro','📖'],['lobo','🐺'],['lagarta','🐛'],['lâmpada','💡']],
M:[['mota','🏍️'],['macaco','🐵'],['maçã','🍎'],['mão','✋'],['morango','🍓'],['milho','🌽'],['mel','🍯'],['melancia','🍉'],['martelo','🔨']],
N:[['nuvem','☁️'],['nove','9️⃣'],['noite','🌃']],
O:[['ovo','🥚'],['olho','👁️'],['ovelha','🐑'],['óculos','👓'],['osso','🦴'],['onda','🌊'],['oito','8️⃣']],
P:[['pato','🦆'],['peixe','🐟'],['pão','🍞'],['porco','🐷'],['pera','🍐'],['palhaço','🤡'],['pinguim','🐧'],['panda','🐼'],['pizza','🍕'],['polvo','🐙'],['prenda','🎁']],
R:[['relógio','⏰'],['rosa','🌹'],['robô','🤖'],['raposa','🦊'],['rinoceronte','🦏'],['régua','📏']],
S:[['sol','☀️'],['sapato','👟'],['sino','🔔'],['semáforo','🚦'],['sofá','🛋️'],['sereia','🧜‍♀️'],['sandes','🥪']],
T:[['tartaruga','🐢'],['tigre','🐯'],['tomate','🍅'],['telefone','📞'],['tambor','🥁'],['tesoura','✂️'],['trator','🚜'],['tubarão','🦈']],
U:[['uva','🍇'],['urso','🐻'],['unicórnio','🦄'],['um','1️⃣']],
V:[['vaca','🐮'],['vela','🕯️'],['violino','🎻'],['vulcão','🌋'],['vassoura','🧹'],['vestido','👗']]
};
/* Nomes das letras como vão para a voz. As vogais vão com acento: um "u" solto era lido como "u trema". */
const NAMES={A:'á',B:'bê',C:'cê',D:'dê',E:'é',F:'éfe',G:'guê',I:'i',J:'jota',L:'éle',M:'éme',N:'éne',O:'oó',P:'pê',R:'érre',S:'ésse',T:'tê',U:'ú',V:'vê'};
const ALT={A:['á','ah','a'],B:['bê','bé'],C:['cê','sê'],D:['dê','dé'],E:['é','eh','e'],F:['éfe','efe'],G:['guê','gê'],I:['i','í','ih'],J:['jota'],
  L:['éle','ele'],M:['éme','eme'],N:['éne','ene'],O:['oó','ó','oh','ô','o'],P:['pê','pé'],R:['érre','erre'],S:['ésse','esse'],T:['tê','té'],U:['ú','uh','u'],V:['vê','vé']};
const NUM=['zero','um','dois','três','quatro','cinco','seis','sete','oito','nove','dez','onze','doze','treze','catorze','quinze','dezasseis','dezassete','dezoito','dezanove','vinte',
  'vinte e um','vinte e dois','vinte e três','vinte e quatro','vinte e cinco','vinte e seis','vinte e sete','vinte e oito','vinte e nove','trinta',
  'trinta e um','trinta e dois','trinta e três','trinta e quatro','trinta e cinco','trinta e seis','trinta e sete','trinta e oito','trinta e nove','quarenta',
  'quarenta e um','quarenta e dois','quarenta e três','quarenta e quatro','quarenta e cinco','quarenta e seis','quarenta e sete','quarenta e oito','quarenta e nove','cinquenta'];
/* singular, plural, feminino */
const objs={'d-maca':['maçã','maçãs',1],'d-bola':['bola','bolas',1],'d-peixe':['peixe','peixes',0],'d-estrela':['estrela','estrelas',1],'d-carro':['carro','carros',0],
  'd-joaninha':['joaninha','joaninhas',1],'d-banana':['banana','bananas',1],'d-pato':['pato','patos',0],'d-flor':['flor','flores',1],'d-balao':['balão','balões',0],'d-morango':['morango','morangos',0]};
const fem=o=>objs[o][2];
const gw=(n,f)=>f&&n===1?'uma':f&&n===2?'duas':NUM[n];
const qt=(n,o)=>gw(n,fem(o))+' '+(n===1?objs[o][0]:objs[o][1]);
/* Formas: id, nome, artigo (a voz diz "o círculo" / "a estrela"), cor da paleta */
const FORM=[['circulo','círculo','o','#FFD479'],['quadrado','quadrado','o','#2EC4B6'],['triangulo','triângulo','o','#FF8A6B'],
  ['retangulo','retângulo','o','#8FD8FF'],['estrela','estrela','a','#C4A7FF']];
/* Bater Palmas: palavra, imagem, sílabas (português europeu; rr/ss separam-se ao meio) */
const PAL=[{p:'pé',e:'👣',s:['pé']},{p:'sol',e:'☀️',s:['sol']},{p:'pão',e:'🍞',s:['pão']},{p:'mão',e:'✋',s:['mão']},{p:'cão',e:'🐶',s:['cão']},
  {p:'bola',e:'⚽',s:['bo','la']},{p:'gato',e:'🐱',s:['ga','to']},{p:'carro',e:'🚗',s:['car','ro']},{p:'casa',e:'🏠',s:['ca','sa']},
  {p:'pato',e:'🦆',s:['pa','to']},{p:'peixe',e:'🐟',s:['pei','xe']},
  {p:'sapato',e:'👟',s:['sa','pa','to']},{p:'banana',e:'🍌',s:['ba','na','na']},{p:'janela',e:'🪟',s:['ja','ne','la']},
  {p:'cavalo',e:'🐴',s:['ca','va','lo']},{p:'macaco',e:'🐵',s:['ma','ca','co']},{p:'morango',e:'🍓',s:['mo','ran','go']},
  {p:'borboleta',e:'🦋',s:['bor','bo','le','ta']},{p:'bicicleta',e:'🚲',s:['bi','ci','cle','ta']},{p:'elefante',e:'🐘',s:['e','le','fan','te']},
  {p:'tartaruga',e:'🐢',s:['tar','ta','ru','ga']},{p:'dinossauro',e:'🦕',s:['di','nos','sau','ro']},{p:'autocarro',e:'🚌',s:['au','to','car','ro']}];
/* quantas palmas se dizem por extenso (1 a 4) */
const PALN=['','uma','duas','três','quatro'];
/* Começa Por…: som inicial (grafema, forma de o dizer em voz alta, palavras com imagem).
   As palavras de cada som começam todas pelo mesmo som; c só entra em ca/co/cu e g em ga/go/gu,
   para valerem sempre /k/ e /g/. Os plosivos apoiam-se no modelo («como em pato») porque o TTS
   lê mal uma consoante isolada. */
const SOM=[
  {l:'m',fala:'mmm',pal:[['mão','✋'],['macaco','🐵'],['maçã','🍎'],['mesa','🪑'],['mala','🧳']]},
  {l:'s',fala:'sss',pal:[['sapo','🐸'],['sol','☀️'],['sapato','👟'],['sino','🔔']]},
  {l:'f',fala:'ffff',pal:[['flor','🌸'],['foca','🦭'],['fada','🧚'],['fogo','🔥']]},
  {l:'l',fala:'lll',pal:[['lua','🌙'],['luva','🧤'],['lápis','✏️'],['leão','🦁'],['laranja','🍊']]},
  {l:'v',fala:'vvv',pal:[['vaca','🐮'],['vela','🕯️'],['violino','🎻'],['vaso','🏺']]},
  {l:'r',fala:'rrr',pal:[['rato','🐭'],['raposa','🦊'],['roda','🛞'],['rádio','📻']]},
  {l:'b',fala:'b',pal:[['bola','⚽'],['banana','🍌'],['barco','⛵'],['bicicleta','🚲']]},
  {l:'d',fala:'d',pal:[['dado','🎲'],['dente','🦷'],['dinossauro','🦕'],['dedo','👆']]},
  {l:'p',fala:'p',pal:[['pato','🦆'],['pão','🍞'],['peixe','🐟'],['porta','🚪']]},
  {l:'t',fala:'t',pal:[['tigre','🐯'],['tartaruga','🐢'],['trem','🚂'],['tambor','🥁']]},
  {l:'g',fala:'g',pal:[['gato','🐱'],['galo','🐓'],['guitarra','🎸'],['gorro','🧢']]},
  {l:'c',fala:'c',pal:[['casa','🏠'],['cavalo','🐴'],['carro','🚗'],['cão','🐶']]},
  {l:'j',fala:'j',pal:[['janela','🪟'],['jacaré','🐊'],['jipe','🚙'],['jardim','🏡']]},
  {l:'ch',fala:'chhh',pal:[['chave','🔑'],['chá','🍵'],['chuva','🌧️'],['chapéu','🎩']]}
];
/* Rimar: palavra-alvo (com imagem), final escrito (os sons finais são também os últimos
   caracteres escritos), a única opção que rima e dois distratores por nível. `n:1` são rimas
   claras (níveis 1 e 2) e `n:3` rimas de duas sílabas (nível 3). `no` são os distratores dos
   níveis 1 e 3; `mesmo` são os do nível 2, que começam pelo mesmo som da palavra-alvo para
   obrigar a olhar para o fim. Palavras revistas para português europeu: rima pelo som, nunca
   quase-rimas, e todas com imagem reconhecível. */
const RIM=[
  {n:1,p:'gato',e:'🐱',fim:'ato',ok:['pato','🦆'],no:[['bola','⚽'],['peixe','🐟']],mesmo:[['galo','🐓'],['guitarra','🎸']]},
  {n:1,p:'pão',e:'🍞',fim:'ão',ok:['mão','✋'],no:[['sol','☀️'],['gato','🐱']],mesmo:[['pato','🦆'],['pera','🍐']]},
  {n:1,p:'sol',e:'☀️',fim:'ol',ok:['caracol','🐌'],no:[['lua','🌙'],['estrela','⭐']],mesmo:[['sapo','🐸'],['sapato','👟']]},
  {n:1,p:'balão',e:'🎈',fim:'ão',ok:['leão','🦁'],no:[['uva','🍇'],['carro','🚗']],mesmo:[['bola','⚽'],['banana','🍌']]},
  {n:1,p:'avião',e:'✈️',fim:'ão',ok:['leão','🦁'],no:[['peixe','🐟'],['bola','⚽']],mesmo:[['abelha','🐝'],['aranha','🕷️']]},
  {n:1,p:'pato',e:'🦆',fim:'ato',ok:['rato','🐭'],no:[['flor','🌸'],['carro','🚗']],mesmo:[['pão','🍞'],['peixe','🐟']]},
  {n:1,p:'rato',e:'🐭',fim:'ato',ok:['gato','🐱'],no:[['lua','🌙'],['banana','🍌']],mesmo:[['raposa','🦊'],['roda','🛞']]},
  {n:1,p:'uva',e:'🍇',fim:'uva',ok:['chuva','🌧️'],no:[['gato','🐱'],['flor','🌸']],mesmo:[['urso','🐻'],['unicórnio','🦄']]},
  {n:1,p:'chuva',e:'🌧️',fim:'uva',ok:['uva','🍇'],no:[['sol','☀️'],['bola','⚽']],mesmo:[['chave','🔑'],['chapéu','🎩']]},
  {n:1,p:'caracol',e:'🐌',fim:'ol',ok:['sol','☀️'],no:[['pato','🦆'],['uva','🍇']],mesmo:[['casa','🏠'],['cão','🐶']]},
  {n:1,p:'leão',e:'🦁',fim:'ão',ok:['balão','🎈'],no:[['uva','🍇'],['sol','☀️']],mesmo:[['lua','🌙'],['lápis','✏️']]},
  {n:3,p:'janela',e:'🪟',fim:'ela',ok:['panela','🍲'],no:[['bola','⚽'],['pato','🦆']],mesmo:[['jardim','🏡'],['jacaré','🐊']]},
  {n:3,p:'panela',e:'🍲',fim:'ela',ok:['janela','🪟'],no:[['uva','🍇'],['carro','🚗']],mesmo:[['pato','🦆'],['peixe','🐟']]},
  {n:3,p:'menino',e:'👦',fim:'ino',ok:['sino','🔔'],no:[['bola','⚽'],['flor','🌸']],mesmo:[['mão','✋'],['maçã','🍎']]},
  {n:3,p:'sino',e:'🔔',fim:'ino',ok:['menino','👦'],no:[['gato','🐱'],['flor','🌸']],mesmo:[['sol','☀️'],['sapato','👟']]},
  {n:3,p:'cavalo',e:'🐴',fim:'alo',ok:['galo','🐓'],no:[['peixe','🐟'],['uva','🍇']],mesmo:[['casa','🏠'],['cão','🐶']]},
  {n:3,p:'galo',e:'🐓',fim:'alo',ok:['cavalo','🐴'],no:[['uva','🍇'],['peixe','🐟']],mesmo:[['gato','🐱'],['guitarra','🎸']]},
  {n:3,p:'caneta',e:'🖊️',fim:'eta',ok:['bicicleta','🚲'],no:[['pato','🦆'],['uva','🍇']],mesmo:[['casa','🏠'],['carro','🚗']]},
  {n:3,p:'bicicleta',e:'🚲',fim:'eta',ok:['borboleta','🦋'],no:[['peixe','🐟'],['pato','🦆']],mesmo:[['bola','⚽'],['banana','🍌']]},
  {n:3,p:'borboleta',e:'🦋',fim:'eta',ok:['bicicleta','🚲'],no:[['sol','☀️'],['gato','🐱']],mesmo:[['bola','⚽'],['banana','🍌']]}
];
/* Lê e Escolhe: banco por nível (`n` = nível). Cada ronda tem a imagem (emoji), a palavra
   certa em minúsculas, as sílabas (para a leitura devagar da dica) e as opções (a certa e
   os distratores, sem imagem). Nível 1: duas palavras muito diferentes (a voz diz a
   palavra); nível 2: três palavras, sem ouvir a palavra; nível 3: pares mínimos; nível 4:
   palavras com dígrafos e 5–6 letras. Português europeu: nos níveis 1 e 2 só palavras
   regulares (sem h mudo, sem que/qui e sem c/g brandos). */
const LER=[
  /* nível 1 — 2 opções muito diferentes, a voz diz a palavra */
  {n:1,e:'🐱',ok:'gato',s:['ga','to'],ops:['gato','casa']},
  {n:1,e:'⚽',ok:'bola',s:['bo','la'],ops:['bola','lua']},
  {n:1,e:'☀️',ok:'sol',s:['sol'],ops:['sol','sino']},
  {n:1,e:'🦆',ok:'pato',s:['pa','to'],ops:['pato','vela']},
  {n:1,e:'🏠',ok:'casa',s:['ca','sa'],ops:['casa','bolo']},
  {n:1,e:'🎲',ok:'dado',s:['da','do'],ops:['dado','uva']},
  {n:1,e:'🌙',ok:'lua',s:['lu','a'],ops:['lua','rosa']},
  {n:1,e:'🍇',ok:'uva',s:['u','va'],ops:['uva','sino']},
  {n:1,e:'🔔',ok:'sino',s:['si','no'],ops:['sino','pato']},
  {n:1,e:'🌹',ok:'rosa',s:['ro','sa'],ops:['rosa','fogo']},
  {n:1,e:'🔥',ok:'fogo',s:['fo','go'],ops:['fogo','lua']},
  {n:1,e:'🕯️',ok:'vela',s:['ve','la'],ops:['vela','casa']},
  /* nível 2 — 3 opções, sem ouvir a palavra-alvo */
  {n:2,e:'🐱',ok:'gato',s:['ga','to'],ops:['gato','casa','sol']},
  {n:2,e:'🏠',ok:'casa',s:['ca','sa'],ops:['casa','pato','bola']},
  {n:2,e:'⚽',ok:'bola',s:['bo','la'],ops:['bola','uva','sino']},
  {n:2,e:'🦆',ok:'pato',s:['pa','to'],ops:['pato','lua','dado']},
  {n:2,e:'☀️',ok:'sol',s:['sol'],ops:['sol','vela','fogo']},
  {n:2,e:'🌙',ok:'lua',s:['lu','a'],ops:['lua','rosa','sino']},
  {n:2,e:'🍇',ok:'uva',s:['u','va'],ops:['uva','gato','vela']},
  {n:2,e:'🔔',ok:'sino',s:['si','no'],ops:['sino','casa','bola']},
  {n:2,e:'🌹',ok:'rosa',s:['ro','sa'],ops:['rosa','pato','uva']},
  {n:2,e:'🔥',ok:'fogo',s:['fo','go'],ops:['fogo','gato','lua']},
  {n:2,e:'🕯️',ok:'vela',s:['ve','la'],ops:['vela','dado','rosa']},
  {n:2,e:'🐮',ok:'vaca',s:['va','ca'],ops:['vaca','sino','pato']},
  /* nível 3 — pares mínimos */
  {n:3,e:'🐱',ok:'gato',s:['ga','to'],ops:['gato','pato','rato']},
  {n:3,e:'🐭',ok:'rato',s:['ra','to'],ops:['rato','gato','pato']},
  {n:3,e:'⚽',ok:'bola',s:['bo','la'],ops:['bola','bolo','bala']},
  {n:3,e:'🎂',ok:'bolo',s:['bo','lo'],ops:['bolo','bola','bala']},
  {n:3,e:'🍬',ok:'bala',s:['ba','la'],ops:['bala','bola','bolo']},
  {n:3,e:'🏠',ok:'casa',s:['ca','sa'],ops:['casa','cama','capa']},
  {n:3,e:'🛏️',ok:'cama',s:['ca','ma'],ops:['cama','casa','capa']},
  {n:3,e:'🐮',ok:'vaca',s:['va','ca'],ops:['vaca','faca','fada']},
  {n:3,e:'🧚',ok:'fada',s:['fa','da'],ops:['fada','faca','vaca']},
  {n:3,e:'🐓',ok:'galo',s:['ga','lo'],ops:['galo','gato','gelo']},
  {n:3,e:'🎲',ok:'dado',s:['da','do'],ops:['dado','dedo','gado']},
  {n:3,e:'👄',ok:'boca',s:['bo','ca'],ops:['boca','bota','bola']},
  /* nível 4 — dígrafos e palavras de 5–6 letras */
  {n:4,e:'🚗',ok:'carro',s:['car','ro'],ops:['carro','caro','corro','barro']},
  {n:4,e:'🐟',ok:'peixe',s:['pei','xe'],ops:['peixe','caixa','chave','carro']},
  {n:4,e:'🐰',ok:'coelho',s:['co','e','lho'],ops:['coelho','ovelha','abelha','agulha']},
  {n:4,e:'🪟',ok:'janela',s:['ja','ne','la'],ops:['janela','panela','canela','caneca']},
  {n:4,e:'🔑',ok:'chave',s:['cha','ve'],ops:['chave','chuva','capa','carro']},
  {n:4,e:'🌧️',ok:'chuva',s:['chu','va'],ops:['chuva','chave','luva','uva']},
  {n:4,e:'🍃',ok:'folha',s:['fo','lha'],ops:['folha','filho','velha','ilha']},
  {n:4,e:'👦',ok:'filho',s:['fi','lho'],ops:['filho','folha','velho','ilha']},
  {n:4,e:'🌍',ok:'terra',s:['ter','ra'],ops:['terra','torre','barro','carro']},
  {n:4,e:'🏺',ok:'jarra',s:['jar','ra'],ops:['jarra','barra','carro','terra']},
  {n:4,e:'🧀',ok:'queijo',s:['quei','jo'],ops:['queijo','peixe','carro','janela']},
  {n:4,e:'📦',ok:'caixa',s:['cai','xa'],ops:['caixa','peixe','chave','carro']}
];
/* Juntar Letras: sílaba, como se diz, palavra de exemplo, imagem */
const SIL=[['PA','pá','pato','🦆'],['BO','bó','bola','⚽'],['GA','gá','gato','🐱'],['LU','lu','lua','🌙'],['VA','vá','vaca','🐮'],
['FO','fô','fogo','🔥'],['DA','dá','dado','🎲'],['MO','mó','mota','🏍️'],['PE','pê','pera','🍐'],['CA','cá','casa','🏠'],
['LI','li','livro','📖'],['RO','ró','rosa','🌹'],['TI','ti','tigre','🐯'],['VE','vé','vela','🕯️'],['SI','si','sino','🔔'],
['FA','fá','fada','🧚'],['NU','nu','nuvem','☁️'],['MI','mi','milho','🌽'],['PI','pi','pizza','🍕'],['LO','lô','lobo','🐺']];
/* palavra, imagem, sílabas [o que se vê, como se diz] */
const P2=[['pato','🦆',[['PA','pá'],['TO','to']]],['bola','⚽',[['BO','bó'],['LA','la']]],['gato','🐱',[['GA','gá'],['TO','to']]],
['vaca','🐮',[['VA','vá'],['CA','ca']]],['fogo','🔥',[['FO','fô'],['GO','go']]],['dado','🎲',[['DA','dá'],['DO','do']]],
['mota','🏍️',[['MO','mó'],['TA','ta']]],['pera','🍐',[['PE','pê'],['RA','ra']]],['casa','🏠',[['CA','cá'],['SA','za']]],
['rosa','🌹',[['RO','ró'],['SA','za']]],['vela','🕯️',[['VE','vé'],['LA','la']]],['sino','🔔',[['SI','si'],['NO','no']]],
['fada','🧚',[['FA','fá'],['DA','da']]],['lobo','🐺',[['LO','lô'],['BO','bo']]],['bolo','🎂',[['BO','bô'],['LO','lo']]],
['galo','🐓',[['GA','gá'],['LO','lo']]],['lua','🌙',[['LU','lu'],['A','a']]]];
const P3=[['macaco','🐵',[['MA','ma'],['CA','cá'],['CO','co']]],['sapato','👟',[['SA','sa'],['PA','pá'],['TO','to']]],
['tomate','🍅',[['TO','to'],['MA','má'],['TE','te']]],['banana','🍌',[['BA','ba'],['NA','nâ'],['NA','na']]],
['cavalo','🐴',[['CA','ca'],['VA','vá'],['LO','lo']]],['janela','🪟',[['JA','ja'],['NE','né'],['LA','la']]],
['batata','🥔',[['BA','ba'],['TA','tá'],['TA','ta']]],['camisa','👕',[['CA','ca'],['MI','mi'],['SA','za']]],
['pepino','🥒',[['PE','pe'],['PI','pi'],['NO','no']]]];
const LW=[['sol','☀️'],['lua','🌙'],['uva','🍇'],['ovo','🥚'],['mel','🍯'],['pato','🦆'],['bola','⚽'],['gato','🐱'],['vaca','🐮'],['dado','🎲'],
['mota','🏍️'],['casa','🏠'],['rosa','🌹'],['vela','🕯️'],['sino','🔔'],['fada','🧚'],['lobo','🐺'],['bolo','🎂'],['galo','🐓'],['pera','🍐'],['fogo','🔥'],['urso','🐻']];
const peca=pc=>'['+pc[0]+'|'+pc[1]+']';
/* devolve o que há para juntar numa ronda (ou numa demonstração) do nível dado */
function juntar(level,choose){
  const errL=pc=>'Essa é a letra {'+pc[0]+'}. Procura outra.';
  if(level<=2){const s=choose(SIL,x=>x[0]),A=s[0][0],B=s[0][1],sy='['+s[0]+'|'+s[1]+']';
    return{key:s[0],emoji:s[3],alvo:[lt(A),lt(B)],wrong:errL,
      extra:level===2?[lt(pick('BCDFGLMNPRSTV'.split('').filter(c=>c!==A))),lt(pick('AEIOU'.split('').filter(c=>c!==B)))]:[],
      prompt:'Junta as letras para fazer '+sy+', como em '+s[2]+'.',
      fim:'{'+A+'} com {'+B+'} faz '+sy+', como em '+s[2]+'.'}}
  if(level<=4){const list=level===3?P2:P3,w=choose(list,x=>x[0]),alvo=w[2];
    const outras=[];list.forEach(x=>x[2].forEach(pc=>{if(!alvo.some(a=>a[0]===pc[0])&&!outras.some(a=>a[0]===pc[0]))outras.push(pc)}));
    return{key:w[0],emoji:w[1],alvo:alvo,extra:[pick(outras)],
      wrong:pc=>'Aí diz '+peca(pc)+'. Procura outra sílaba.',
      prompt:'Junta as sílabas para fazer '+w[0]+'.',
      fim:alvo.map(peca).join(', ')+': '+w[0]+'.'}}
  const w=choose(LW,x=>'='+x[0]);
  return{key:'='+w[0],emoji:w[1],alvo:w[0].toUpperCase().split('').map(lt),extra:[],wrong:errL,
    prompt:'Junta as letras para escrever '+w[0]+'.',fim:'Escreveste '+w[0]+'.'};
}
const m={
  bem:'Muito bem!',quem:'Quem vai jogar?',agora:'Agora és tu!',
  menu:n=>'O que vamos jogar, '+n+'?',
  fimT:n=>'Muito bem, '+n+'!',
  fimS:(n,k)=>k?'Muito bem, '+n+'! Apanhaste '+k+(k===1?' estrela.':' estrelas.'):'Muito bem, '+n+'! Amanhã apanhamos mais estrelas.',
  letraFrase:v=>v+'. Letra '+v+'.',
  /* Caça às Letras */
  lOk:(w,L)=>cap(w)+'! Muito bem! '+cap(w)+' começa por {'+L+'}.',
  lNo:(w,X)=>cap(w)+' começa por {'+X+'}. Tenta outra.',
  lAjuda:(L,a)=>'Letra {'+L+'}. {'+L+'}, como em '+a+'. Qual destes começa por {'+L+'}?',
  lSem:L=>'Qual destes começa pela letra {'+L+'}?',
  lrOk:(w,L)=>'Muito bem! '+cap(w)+' começa por {'+L+'}.',
  lrNo:x=>'Essa é a letra {'+x+'}. Tenta outra.',
  lrPrompt:w=>cap(w)+'. Por que letra começa '+w+'?',
  lAria:x=>'letra '+x,
  dl1:L=>'Esta é a letra {'+L+'}. Vamos procurar o que começa por {'+L+'}.',
  dl2:(w,X)=>cap(w)+' começa por {'+X+'}. Não é o que procuramos.',
  dl3:(w,L)=>cap(w)+' começa por {'+L+'}. Encontrámos!',
  dl4:'Às vezes aparece a imagem e escolhes tu a letra.',
  /* Contar */
  cOk:(n,o)=>'Muito bem! '+(n===1?'É ':'São ')+qt(n,o)+'.',
  cNo:x=>'Esse é o '+NUM[x]+'. Conta outra vez, devagar.',
  cPrompt:o=>(fem(o)?'Quantas ':'Quantos ')+objs[o][1]+' há? Toca em cada '+(fem(o)?'uma':'um')+' para contar.',
  dc1:o=>'Vamos contar '+(fem(o)?'as ':'os ')+objs[o][1]+'. Toca em cada '+(fem(o)?'uma':'um')+', devagar.',
  dc2:(n,o)=>'São '+qt(n,o)+'.',
  /* Encontrar Números */
  nqOk:(n,o)=>'Muito bem! '+cap(qt(n,o))+'.',
  nqNo:(k,n,o)=>'Aí '+(k===1?'está ':'estão ')+qt(k,o)+'. Procura '+qt(n,o)+'.',
  nqPrompt:(n,o)=>'Este é o '+NUM[n]+'. Onde '+(n===1?'está ':'estão ')+qt(n,o)+'?',
  nOk:n=>'Muito bem! Este é o '+NUM[n]+'.',
  nNo:(x,n)=>'Esse é o '+NUM[x]+'. Procura o '+NUM[n]+'.',
  nPrompt:n=>'Onde está o '+NUM[n]+'?',
  dn1:(lo,hi)=>'Estes são os números de '+NUM[lo]+' a '+NUM[hi]+'.',
  dn3:'Cada número diz quantas coisas há.',
  /* Somar */
  sFim:(a,b,s)=>cap(NUM[a])+' mais '+NUM[b]+' são '+NUM[s]+'.',
  sNo:(x,o)=>'Esse é o '+NUM[x]+'. Toca em '+(fem(o)?'todas':'todos')+' para contar.',
  sPrompt:(a,b,o)=>cap(qt(a,o))+' e mais '+gw(b,fem(o))+'. '+(fem(o)?'Quantas':'Quantos')+' são ao todo?',
  ds1:(a,o)=>cap(qt(a,o))+'.',
  ds2:(b,o)=>'E mais '+gw(b,fem(o))+'.',
  ds3:o=>(fem(o)?'Quantas':'Quantos')+' são ao todo? Vamos contar.',
  /* Mais ou Menos */
  mnOk:(n,k,mais)=>'Muito bem! O '+NUM[n]+' é '+(mais?'maior':'menor')+' do que o '+NUM[k]+'.',
  mnNo:(x,mais)=>'Esse é o '+NUM[x]+'. Procura o '+(mais?'maior':'menor')+'.',
  mnPrompt:mais=>'Qual é o número '+(mais?'maior':'menor')+'?',
  mgOk:(n,k,o,mais)=>'Muito bem! '+cap(qt(n,o))+(n===1?' é ':' são ')+(mais?'mais':'menos')+' do que '+qt(k,o)+'.',
  mgNo:(k,o,mais)=>'Aí há '+qt(k,o)+'. Procura onde há '+(mais?'mais':'menos')+'.',
  mgPrompt:(o,mais)=>'Onde há '+(mais?'mais':'menos')+' '+objs[o][1]+'?',
  dm1:hi=>'Os números crescem de um até '+NUM[hi]+'.',
  dm2:a=>'Este é o '+NUM[a]+'.',
  dm3:(b,a)=>'Este é o '+NUM[b]+'. Vem depois do '+NUM[a]+'.',
  dm4:(b,a)=>'O '+NUM[b]+' é maior do que o '+NUM[a]+'. O '+NUM[a]+' é menor.',
  dg1:(n,o)=>'Aqui há '+qt(n,o)+'.',
  dg2:(b,a,o)=>cap(qt(b,o))+' são mais do que '+qt(a,o)+'.',
  dg3:(a,b,o)=>cap(qt(a,o))+' são menos do que '+qt(b,o)+'.',
  /* Memória */
  memPrompt:'Encontra os pares iguais. Toca em duas cartas.',
  memFim:'Encontraste todos os pares!',
  /* Formas */
  formasPrompt:(a,n)=>'Onde está '+a+' '+n+'?',
  formasRodado:'Algumas formas podem estar rodadas ou em tamanhos diferentes.',
  formasOk:(a,n)=>'Muito bem! É '+a+' '+n+'.',
  formasNo:(ax,x,a,n)=>'Aí está '+ax+' '+x+'. Procura '+a+' '+n+'.',
  /* Bater Palmas */
  palmasPrompt:w=>'Quantas palmas tem '+w.p+'?',
  palmasOk:(w,n)=>cap(w.s.join('-'))+': '+PALN[n]+(n===1?' palma!':' palmas!'),
  palmasNo:w=>'Ouve outra vez: '+w.s.join('-')+'.',
  palmasCmp:(a,b)=>'Qual tem mais sílabas: '+a+' ou '+b+'?',
  palmasCmpOk:(w,n)=>cap(w.p)+' tem '+PALN[n]+(n===1?' palma':' palmas')+': '+w.s.join('-')+'!',
  palmasCmpNo:(w,n)=>cap(w.p)+' tem '+PALN[n]+(n===1?' palma':' palmas')+'. Procura a que tem mais.',
  /* Começa Por… */
  somPrompt1:(nomes,modelo)=>'Ouve bem: '+nomes.join(', ')+'. Qual começa como '+modelo+'?',
  somPrompt2:(nomes,fala,modelo)=>'Ouve bem: '+nomes.join(', ')+'. Qual começa pelo som desta letra? '+cap(fala)+', como em '+modelo+'.',
  somOk:(w,l)=>cap(w)+' começa por '+l+'.',
  somNo:(fala,modelo)=>'Ouve outra vez: '+fala+', como em '+modelo+'.',
  /* Rimar */
  rimaPrompt:(alvo,n)=>'Qual rima com '+alvo+'? '+cap(n[0])+', '+n[1]+' ou '+n[2]+'.',
  rimaOk:(a,b,fim)=>cap(a)+' e '+b+' rimam: os dois acabam em -'+fim+'.',
  rimaNo:(alvo,n)=>'Ouve outra vez: '+cap(n[0])+', '+n[1]+' ou '+n[2]+'. Qual rima com '+alvo+'?',
  /* Lê e Escolhe */
  lerPrompt:'Lê e escolhe a palavra que está na imagem.',
  lerPrompt1:w=>'Lê e escolhe a palavra que está na imagem. '+cap(w)+'.',
  lerOk:w=>'Muito bem! '+cap(w)+'.',
  lerNo:s=>'Quase. Lê devagar: '+s+'.',
  /* Pontinhos */
  pontPrompt:'Quantos pontos? Olha bem.',
  pontOk:(n,g)=>g.length>1?cap(NUM[n])+' pontos: '+NUM[g[0]]+' e '+NUM[g[1]]+'.':cap(NUM[n])+(n===1?' ponto.':' pontos.'),
  pontDica:(n,g)=>g.length>1?'Olha para os grupos: '+NUM[g[0]]+' e mais '+NUM[g[1]]+'.':'Olha bem para os pontos e conta devagar.',
  /* Qual Falta? */
  faltaPrompt:f=>f+' Qual falta?',
  faltaOk:n=>'Faltava o '+NUM[n]+'.',
  faltaDica:(a,b)=>'O número que falta está entre '+a+' e '+b+'.',
  faltaNo:(f,a,b)=>'Ouve outra vez: '+f+' O número que falta está entre o '+NUM[a]+' e o '+NUM[b]+'.',
  /* Companhia */
  vez:(n,s)=>'Vez '+(s==='f'?'da ':'do ')+n,
  dueloVenceu:(n,s)=>(s==='f'?'A ':'O ')+n+' ganhou!',
  dueloEmpate:'Empate!'
};
const ui={
  sub:APP_TAGLINE+'. Letras e números, dos 3 aos 7 anos: escolhe um jogo para começar.',
  jogosAria:'Jogos',paisH:'Para os pais',
  info1:'Uma voz faz as perguntas e ajuda quando a criança erra. Cada sessão tem poucas rondas e dura uns minutos.',
  info2:'Cada criança tem o seu nível e o seu progresso.',
  info4:'Em cada jogo, o botão da lâmpada mostra uma demonstração curta, adaptada ao nível da criança.',
  info5:'Durante o jogo, as bolinhas por baixo do nome mostram o nível. Mantém-nas premidas para o mudar.',
  info6:'No painel dos pais mudas os nomes, a dificuldade de cada jogo, as letras em jogo e a forma como a voz diz cada letra.',
  info7:'O jogo existe em português e em inglês. Cada idioma tem as suas palavras e guarda o seu próprio progresso.',
  semvoz:'Sem som? Este aparelho pode não ter voz em português. Um adulto pode ler as frases que aparecem no ecrã.',
  configAria:'Definições (para adultos)',
  contaTitulo:'Só para adultos',
  contaPergunta:(a,b)=>'Para entrar, resolve: '+a+' × '+b,
  contaRespRot:'Resposta',contaEntrar:'Entrar',contaCancelar:'Cancelar',contaErrada:'Tenta outra vez.',
  quemH:'Quem vai jogar?',voltar:'Voltar ao início',casaAria:'Voltar aos jogos',comoJogar:'Ver como se joga',
  repetirAria:'Ouvir outra vez a pergunta',repetir:'Ouvir outra vez',
  outra:'Jogar outra vez',outroJogo:'Escolher outro jogo',trocar:'Trocar de jogador',demoFechar:'Voltar ao jogo',
  nivelH:'Nível de dificuldade',fechar:'Fechar',
  jogadoresH:'Jogadores',jogadoresP:'Até 4 jogadores. Toca no animal para o trocar.',addJog:'Adicionar jogador',
  difH:'Dificuldade',
  difP:'Em automático, o nível sobe após 3 respostas certas à primeira e desce após 2 rondas com erro. Podes fixar um nível por jogo e por jogador.',
  letrasH:'Letras em jogo na Caça às Letras',
  letrasP:'Toca para ligar ou desligar. As barras mostram o domínio de cada jogador nessa letra. As letras mais fracas aparecem mais vezes.',
  vozH:'Voz das letras',
  vozP:'A voz muda de aparelho para aparelho. Toca numa letra para ouvir como é dita aqui. Se soar mal, escolhe outra forma ou escreve a tua. A escolha fica guardada só neste aparelho.',
  vozDica:'Ainda não tocaste em nenhuma letra.',
  audioH:'Áudio',
  audioP:'A biblioteca usa vozes gravadas em português de Portugal; a voz do aparelho usa a voz instalada no telemóvel ou no computador.',
  audioLib:'Áudio da biblioteca',audioTts:'Voz do aparelho (TTS)',
  velAria:'Velocidade da fala',velNormal:'Normal',velDevagar:'Devagar',
  mudo:'Silenciar',mudoAria:'Silenciar o som e a voz',mudoJogoAria:'Silenciar o som e a voz',
  langH:'Idioma',langP:'Muda a língua dos jogos e dos textos. Fica guardado neste aparelho.',
  rondasH:'Rondas por sessão',apagar:'Apagar progresso',apagarConf:'Confirmar: apagar tudo?',
  syncAparelho:'As definições e o progresso ficam guardados neste aparelho.',
  crianca:n=>'Criança '+n,trocaAnimal:n=>'Trocar o animal do jogador '+n,nomeAria:n=>'Nome do jogador '+n,
  sexoH:'Menino ou menina',sexoM:'Menino',sexoF:'Menina',sexoAria:n=>'Menino ou menina: jogador '+n,
  /* Onboarding (primeira utilização) */
  onbTitulo:'Vamos começar?',
  onbSub:'Três perguntas rápidas para os jogos ficarem à medida. Não é preciso conta e nada sai deste aparelho.',
  onbPasso:(a,b)=>'Passo '+a+' de '+b,
  onbQtdH:'Quantas crianças vão jogar?',
  onbQtd1:'Uma criança',onbQtd2:'Duas crianças',onbQtd3:'Três crianças',onbQtd4:'Quatro crianças',
  onbNomesH:'Como se chamam?',
  onbNomeRot:n=>'Nome da criança '+n,
  onbNomeDica:'Até 12 letras. Podes deixar como está.',
  onbIdadeH:'Que idade têm?',onbIdadeH1:'Que idade tem?',
  onbIdade1:'3 a 4 anos',onbIdade2:'5 a 6 anos',onbIdade3:'7 anos ou mais',
  onbIdadeP:'Cada criança começa no nível da sua idade. A idade muda o ponto de partida dos jogos.',
  onbIdadeDe:n=>'Idade de '+n,
  onbSaltar:'Saltar',onbVoltar:'Voltar',onbSeguir:'Seguir',onbComecar:'Começar a jogar',
  onbAnuncio:(a,b,t)=>'Passo '+a+' de '+b+'. '+t,
  onbPronto:'Está tudo pronto! Bons jogos.',
  /* Resultado */
  dueloOutra:'Jogar outra vez',
  companhiaHist:(jogo,pares)=>'Último jogo com companhia: '+jogo+' — '+pares.join(', ')+'.',
  companhiaSem:'Ainda não houve nenhum jogo com companhia.',
  faixaH:'Idade das crianças',
  faixaP:'Cada criança tem a sua idade. Muda o ponto de partida da dificuldade; cada jogo continua a subir e a descer sozinho.',
  duelFaltam:'Para jogar com companhia são precisos pelo menos dois jogadores. Toca em «Adicionar criança».',
  /* Escolha de modo (jogo -> modo) */
  modoH:'Quem vai jogar?',modoSozinho:'Sozinho',modoSozinhoP:'1 jogador',
  modoCompanhia:'Com companhia',modoCompanhiaP:'2 a 4 jogadores',
  quemSoH:'Quem joga sozinho?',
  compH:'Quem joga?',compSub:'Escolhe de 2 a 4 jogadores.',compComecar:'Começar',compAdd:'Adicionar criança',
  compMin:'É preciso escolher pelo menos 2 jogadores.',compMax:'No máximo 4 jogadores.',
  compSel:n=>n===1?'1 jogador escolhido':n+' jogadores escolhidos',
  voltarBtn:'Voltar',nivelAtual:(L,mx)=>'Nível '+L+' de '+mx,
  remover:'Remover',removerConf:'Confirmar: remover?',
  auto:n=>'Automático (agora no nível '+n+')',sempre:n=>'Sempre no nível '+n,
  letraAria:L=>'Letra '+L,min3:'Mantém pelo menos 3 letras em jogo.',
  ouvirLetra:L=>'Ouvir a letra '+L,ditaComo:L=>'Letra '+L+', dita como:',outraForma:'outra forma',
  outraFormaAria:L=>'Escrever outra forma de dizer a letra '+L,
  nivelAria:(L,mx)=>'Nível '+L+' de '+mx+'. Pais: manter premido para mudar.',
  modoFixo:'Nível fixo: não muda sozinho. Para voltar ao automático, usa o painel dos pais no ecrã inicial.',
  modoAuto:'Modo automático: a partir do nível que escolheres, continua a subir e a descer sozinho.',
  /* Memória */
  memBaixo:'carta virada para baixo',memPar:'par encontrado',
  memVolta:'Não é par. As cartas voltam a virar.',
  /* Bater Palmas */
  palma:n=>n===1?'1 palma':n+' palmas',
  /* Lê e Escolhe */
  lerImagem:'Imagem para ler',
  outraLingua:'English',outraLinguaAria:'English — mudar para inglês',outraBandeira:'b-en',
  idiomaAria:'Idioma',
  /* Ranking público */
  rankAria:'Ver o ranking',rankH:'Ranking',rankJogoRot:'Jogo',rankGeral:'Geral',
  rankCarregando:'A carregar…',rankVazio:'Ainda não há pontuações.',
  rankErro:'Sem ligação. Tenta outra vez.',rankRetry:'Tentar outra vez',
  rankNivel:(x,y)=>'Nível '+x+' de '+y,rankPontos:x=>x===1?'1 ponto':x+' pontos',
  /* Conta online (painel dos pais) */
  contaH:'Conta online',
  contaP:'Cada criança pode ter uma conta online para as pontuações aparecerem no ranking. Guarda só o nome de jogador, o PIN e as pontuações — nada de emails nem dados pessoais. O jogo continua a funcionar sem conta.',
  contaSem:'sem conta',contaTem:n=>'conta: '+n,
  contaCriar:'Criar conta',contaLogin:'Entrar',contaSair:'Sair',
  contaApagar:'Apagar conta',contaApagarConf:'Confirmar: apagar conta?',
  contaCriarOk:'Criar',contaTituloCriar:'Criar conta de jogador',contaTituloEntrar:'Entrar numa conta',
  contaNomeRot:'Nome de jogador',contaPinRot:'PIN (4 números)',contaPin2Rot:'Repetir o PIN',
  contaQuem:n=>'Criança: '+n,
  contaErroNome:'O nome tem de ter 3 a 12 caracteres.',
  contaErroNomeExiste:'Esse nome já existe. Escolhe outro.',
  contaErroNomeProibido:'Esse nome não pode ser usado.',
  contaErroPinFormato:'O PIN tem de ter 4 números.',
  contaErroPins:'Os PIN não são iguais.',
  contaErroPin:'PIN errado.',
  contaErroBloqueado:s=>'Demasiadas tentativas. Espera '+s+' s.',
  contaErroSessao:'A sessão terminou. Entra outra vez.',
  contaErroSemLigacao:'Sem ligação à internet. Tenta outra vez.',
  contaErroServidor:'Não foi possível. Tenta outra vez.'
};
const jogos={
  letras:{nome:'Caça às Letras',niveis:['2 imagens, com palavra de ajuda','3 imagens, com palavra de ajuda','4 imagens, sem ajuda','Também da imagem para a letra']},
  juntar:{nome:'Juntar Letras',niveis:['Sílabas: juntar 2 letras','Sílabas: escolher 2 letras entre 4','Palavras com 2 sílabas','Palavras com 3 sílabas','Palavras letra a letra']},
  contar:{nome:'Contar',niveis:['Contar até 5','Contar até 10','Contar de 6 a 20']},
  numeros:{nome:'Encontrar Números',niveis:['Ouvir e encontrar, de 1 a 5','Ouvir e encontrar, de 1 a 10','Do número para a quantidade, até 10','Ouvir e encontrar, de 11 a 20']},
  mais:{nome:'Mais ou Menos',niveis:['Onde há mais, até 5','Onde há mais ou menos, até 10','Número maior ou menor, até 10','Número maior ou menor, até 20']},
  somar:{nome:'Somar',niveis:['Mais um, até 5','Somas até 5','Somas de 6 a 10']},
  memoria:{nome:'Memória',niveis:['4 pares','6 pares','8 pares']},
  formas:{nome:'Formas',niveis:['Círculo, quadrado e triângulo','Juntam-se o retângulo e a estrela','Formas rodadas, em tamanhos diferentes']},
  palmas:{nome:'Bater Palmas',niveis:['Palavras de 1 e 2 sílabas','Palavras de 3 sílabas','Palavras de 4 sílabas','1 a 4 sílabas e «qual tem mais?»']},
  comeca:{nome:'Começa Por…',niveis:['Qual começa como…? 3 imagens, sem letra','A letra aparece e ouve-se o som','4 imagens, mais sons: j, ch, c, g']},
  rimar:{nome:'Rimar',niveis:['Rimas claras e palavras conhecidas','Distratores que começam pelo mesmo som','Rimas de duas sílabas']},
  ler:{nome:'Lê e Escolhe',niveis:['2 palavras muito diferentes, com a palavra dita','3 palavras, sem ouvir a palavra','Pares mínimos: gato, pato, rato','Palavras com dígrafos e 5–6 letras']},
  pontinhos:{nome:'Pontinhos',niveis:['1 a 3 pontos','1 a 5 pontos, em dado','1 a 6 pontos, em dado','5 a 10 pontos, em ten-frame']},
  falta:{nome:'Qual Falta?',niveis:['1 a 5, a contar para a frente','1 a 10, a contar para a frente','1 a 20, a contar para a frente','Contagem para trás, de 10 a 1','Saltos de 2, 5 e 10, até 50']}
};
return{id:'pt',html:'pt-PT',fala:'pt-PT',vozes:[/^pt[-_]PT/i,/^pt/i],vkey:'sabichao-voz-v1',
  W:W,BANK:Object.keys(W),NAMES:NAMES,ALT:ALT,NUM:NUM,conf:{},letras0:['A','E','I','O','U','M','P','B'],
  MEM:MEMPT,FORM:FORM,PAL:PAL,PALN:PALN,SOM:SOM,RIM:RIM,LER:LER,
  obj1:o=>objs[o][0],qt:qt,juntar:juntar,m:m,ui:ui,jogos:jogos};
}

function packEN(){
/* Palavras escolhidas para a letra inicial se ouvir como se escreve: sem "sh", "ch", "th", "wh", "kn", nem C ou G brandos. */
const W={
A:[['apple','🍎'],['ant','🐜'],['avocado','🥑'],['anchor','⚓'],['axe','🪓']],
B:[['ball','⚽'],['banana','🍌'],['boat','⛵'],['butterfly','🦋'],['bear','🐻'],['bee','🐝'],['bus','🚌'],['bike','🚲'],['balloon','🎈'],['bed','🛏️'],['book','📖'],['bird','🐦'],['baby','👶'],['bread','🍞'],['bell','🔔']],
C:[['cat','🐱'],['car','🚗'],['cow','🐮'],['cake','🎂'],['carrot','🥕'],['corn','🌽'],['crown','👑'],['candle','🕯️'],['clock','⏰'],['cloud','☁️'],['crab','🦀'],['camel','🐫'],['cookie','🍪'],['castle','🏰']],
D:[['dog','🐶'],['duck','🦆'],['dice','🎲'],['dinosaur','🦕'],['dragon','🐉'],['diamond','💎'],['dolphin','🐬'],['drum','🥁'],['door','🚪'],['donut','🍩'],['dress','👗']],
E:[['egg','🥚'],['elephant','🐘'],['envelope','✉️'],['eagle','🦅'],['ear','👂']],
F:[['fish','🐟'],['flower','🌸'],['fire','🔥'],['fox','🦊'],['frog','🐸'],['foot','🦶'],['fairy','🧚'],['fries','🍟']],
G:[['goat','🐐'],['gorilla','🦍'],['guitar','🎸'],['grapes','🍇'],['ghost','👻'],['glasses','👓'],['glove','🧤']],
H:[['horse','🐴'],['house','🏠'],['heart','❤️'],['hand','✋'],['hammer','🔨'],['honey','🍯'],['helicopter','🚁'],['hat','🎩']],
I:[['ice cream','🍦'],['island','🏝️'],['ice','🧊']],
J:[['juice','🧃'],['jeans','👖'],['jacket','🧥']],
K:[['key','🔑'],['koala','🐨'],['kangaroo','🦘'],['kiwi','🥝'],['kite','🪁']],
L:[['lion','🦁'],['lemon','🍋'],['leaf','🍃'],['lock','🔒'],['leg','🦵'],['lizard','🦎'],['lollipop','🍭']],
M:[['monkey','🐵'],['moon','🌙'],['mouse','🐭'],['milk','🥛'],['mushroom','🍄'],['mountain','⛰️'],['map','🗺️'],['mango','🥭'],['mouth','👄']],
N:[['nose','👃'],['night','🌃'],['nine','9️⃣'],['newspaper','📰'],['notebook','📓']],
O:[['octopus','🐙'],['orange','🍊'],['owl','🦉'],['onion','🧅']],
P:[['pig','🐷'],['penguin','🐧'],['pizza','🍕'],['pear','🍐'],['panda','🐼'],['pencil','✏️'],['pumpkin','🎃'],['pineapple','🍍'],['parrot','🦜'],['popcorn','🍿'],['piano','🎹']],
R:[['rabbit','🐰'],['robot','🤖'],['rainbow','🌈'],['rocket','🚀'],['rose','🌹'],['ring','💍'],['rain','🌧️'],['ruler','📏'],['radio','📻']],
S:[['sun','☀️'],['snake','🐍'],['star','⭐'],['sock','🧦'],['spider','🕷️'],['snail','🐌'],['sandwich','🥪'],['scissors','✂️'],['strawberry','🍓'],['snowman','⛄'],['spoon','🥄']],
T:[['tiger','🐯'],['turtle','🐢'],['tomato','🍅'],['train','🚂'],['tree','🌳'],['tractor','🚜'],['tooth','🦷'],['tent','⛺'],['taxi','🚕'],['trumpet','🎺']],
U:[['umbrella','☂️'],['unicorn','🦄'],['up','⬆️']],
V:[['violin','🎻'],['volcano','🌋'],['van','🚐'],['volleyball','🏐'],['vampire','🧛']],
W:[['watch','⌚'],['wolf','🐺'],['watermelon','🍉'],['wave','🌊'],['web','🕸️'],['window','🪟'],['waffle','🧇']],
Y:[['yo-yo','🪀'],['yarn','🧶'],['yellow','🟡']],
Z:[['zebra','🦓'],['zero','0️⃣'],['zombie','🧟']]
};
/* Em inglês a letra vai para a voz tal como é (maiúscula): as vozes inglesas leem uma maiúscula solta pelo nome.
   As alternativas, para os pais escolherem, são o nome escrito por extenso. */
const ALT={A:['A','ay','eh'],B:['B','bee'],C:['C','see'],D:['D','dee'],E:['E','ee'],F:['F','eff'],G:['G','gee'],H:['H','aitch'],I:['I','eye'],J:['J','jay'],
  K:['K','kay'],L:['L','ell'],M:['M','em'],N:['N','en'],O:['O','oh'],P:['P','pee'],Q:['Q','cue'],R:['R','ar'],S:['S','ess'],T:['T','tee'],U:['U','you'],
  V:['V','vee'],W:['W','double you'],X:['X','ex'],Y:['Y','why'],Z:['Z','zed','zee']};
const NAMES={};Object.keys(ALT).forEach(k=>NAMES[k]=k);
const NUM=['zero','one','two','three','four','five','six','seven','eight','nine','ten','eleven','twelve','thirteen','fourteen','fifteen','sixteen','seventeen','eighteen','nineteen','twenty',
  'twenty-one','twenty-two','twenty-three','twenty-four','twenty-five','twenty-six','twenty-seven','twenty-eight','twenty-nine','thirty',
  'thirty-one','thirty-two','thirty-three','thirty-four','thirty-five','thirty-six','thirty-seven','thirty-eight','thirty-nine','forty',
  'forty-one','forty-two','forty-three','forty-four','forty-five','forty-six','forty-seven','forty-eight','forty-nine','fifty'];
/* a voz escolhida diz se é inglês britânico ou americano (só muda uma palavra) */
const uk=()=>!/[-_](US|CA)$/i.test((voice&&voice.lang)||navigator.language||'en-GB');
const objs={'d-maca':['apple','apples'],'d-bola':['ball','balls'],'d-peixe':['fish','fish'],'d-estrela':['star','stars'],'d-carro':['car','cars'],
  'd-banana':['banana','bananas'],'d-pato':['duck','ducks'],'d-flor':['flower','flowers'],'d-balao':['balloon','balloons'],'d-morango':['strawberry','strawberries']};
const ob=o=>o==='d-joaninha'?(uk()?['ladybird','ladybirds']:['ladybug','ladybugs']):objs[o];
/* Shapes: id, name, article (English always "the"), colour from the palette */
const FORM=[['circulo','circle','the','#FFD479'],['quadrado','square','the','#2EC4B6'],['triangulo','triangle','the','#FF8A6B'],
  ['retangulo','rectangle','the','#8FD8FF'],['estrela','star','the','#C4A7FF']];
/* Clap the Syllables: word, picture, syllables (English syllable division) */
const PAL=[{p:'sun',e:'☀️',s:['sun']},{p:'cat',e:'🐱',s:['cat']},{p:'dog',e:'🐶',s:['dog']},{p:'bread',e:'🍞',s:['bread']},{p:'fish',e:'🐟',s:['fish']},
  {p:'apple',e:'🍎',s:['ap','ple']},{p:'rabbit',e:'🐰',s:['rab','bit']},{p:'monkey',e:'🐵',s:['mon','key']},{p:'pencil',e:'✏️',s:['pen','cil']},
  {p:'tiger',e:'🐯',s:['ti','ger']},{p:'window',e:'🪟',s:['win','dow']},
  {p:'banana',e:'🍌',s:['ba','na','na']},{p:'elephant',e:'🐘',s:['el','e','phant']},{p:'butterfly',e:'🦋',s:['but','ter','fly']},
  {p:'bicycle',e:'🚲',s:['bi','cy','cle']},{p:'tomato',e:'🍅',s:['to','ma','to']},{p:'dinosaur',e:'🦕',s:['di','no','saur']},
  {p:'caterpillar',e:'🐛',s:['cat','er','pil','lar']},{p:'helicopter',e:'🚁',s:['hel','i','cop','ter']},{p:'watermelon',e:'🍉',s:['wa','ter','mel','on']},
  {p:'alligator',e:'🐊',s:['al','li','ga','tor']},{p:'avocado',e:'🥑',s:['av','o','ca','do']},{p:'television',e:'📺',s:['tel','e','vi','sion']}];
/* how many claps, written out (1 to 4) */
const PALN=['','one','two','three','four'];
/* Starts With…: initial sound (grapheme, how to say it aloud, words with a picture). */
const SOM=[
  {l:'m',fala:'mmm',pal:[['monkey','🐵'],['moon','🌙'],['milk','🥛'],['mouse','🐭'],['mango','🥭']]},
  {l:'s',fala:'sss',pal:[['sun','☀️'],['sock','🧦'],['soap','🧼'],['sandwich','🥪'],['snake','🐍']]},
  {l:'f',fala:'fff',pal:[['fish','🐟'],['frog','🐸'],['flower','🌸'],['fire','🔥'],['fox','🦊']]},
  {l:'l',fala:'lll',pal:[['lion','🦁'],['leaf','🍃'],['lamp','💡'],['lemon','🍋'],['lock','🔒']]},
  {l:'v',fala:'vvv',pal:[['van','🚐'],['violin','🎻'],['vase','🏺'],['vest','🦺']]},
  {l:'r',fala:'rrr',pal:[['rabbit','🐰'],['rain','🌧️'],['ring','💍'],['robot','🤖'],['rocket','🚀']]},
  {l:'b',fala:'buh',pal:[['ball','⚽'],['banana','🍌'],['bus','🚌'],['bear','🐻'],['boat','⛵']]},
  {l:'d',fala:'duh',pal:[['dog','🐶'],['duck','🦆'],['drum','🥁'],['door','🚪'],['dinosaur','🦕']]},
  {l:'p',fala:'puh',pal:[['pig','🐷'],['pen','🖊️'],['pizza','🍕'],['pear','🍐'],['pencil','✏️']]},
  {l:'t',fala:'tuh',pal:[['tiger','🐯'],['turtle','🐢'],['train','🚂'],['tree','🌳'],['tomato','🍅']]},
  {l:'g',fala:'guh',pal:[['goat','🐐'],['grapes','🍇'],['guitar','🎸'],['gift','🎁']]},
  {l:'k',fala:'kuh',pal:[['kite','🪁'],['key','🔑'],['king','🤴'],['kiwi','🥝'],['kangaroo','🦘']]},
  {l:'j',fala:'juh',pal:[['juice','🧃'],['jacket','🧥'],['jaguar','🐆'],['jeep','🚙']]},
  {l:'ch',fala:'chuh',pal:[['cheese','🧀'],['chair','🪑'],['cherry','🍒'],['chick','🐤']]},
  {l:'sh',fala:'shh',pal:[['ship','🚢'],['shoe','👟'],['sheep','🐑'],['shark','🦈'],['shell','🐚']]}
];
/* Rhyme Time: target word (with a picture), written ending, the one option that rhymes and two
   distractors per level. `n:1` are clear rhymes (levels 1 and 2) and `n:3` two-syllable rhymes
   (level 3). `no` are the level 1 and 3 distractors; `mesmo` are the level 2 ones, which start
   with the same sound as the target word so the child has to listen to the end. All rhymes
   checked by sound (British English), never near-rhymes, all with a recognisable picture. */
const RIM=[
  {n:1,p:'cat',e:'🐱',fim:'at',ok:['hat','🎩'],no:[['dog','🐶'],['fish','🐟']],mesmo:[['cow','🐮'],['cake','🎂']]},
  {n:1,p:'hat',e:'🎩',fim:'at',ok:['cat','🐱'],no:[['sun','☀️'],['fish','🐟']],mesmo:[['house','🏠'],['horse','🐴']]},
  {n:1,p:'dog',e:'🐶',fim:'og',ok:['frog','🐸'],no:[['star','⭐'],['bee','🐝']],mesmo:[['door','🚪'],['duck','🦆']]},
  {n:1,p:'frog',e:'🐸',fim:'og',ok:['dog','🐶'],no:[['cake','🎂'],['moon','🌙']],mesmo:[['fish','🐟'],['flower','🌸']]},
  {n:1,p:'cake',e:'🎂',fim:'ake',ok:['snake','🐍'],no:[['dog','🐶'],['star','⭐']],mesmo:[['car','🚗'],['cat','🐱']]},
  {n:1,p:'snake',e:'🐍',fim:'ake',ok:['cake','🎂'],no:[['moon','🌙'],['fish','🐟']],mesmo:[['star','⭐'],['sun','☀️']]},
  {n:1,p:'bee',e:'🐝',fim:'ee',ok:['tree','🌳'],no:[['dog','🐶'],['car','🚗']],mesmo:[['bear','🐻'],['ball','⚽']]},
  {n:1,p:'tree',e:'🌳',fim:'ee',ok:['bee','🐝'],no:[['fish','🐟'],['moon','🌙']],mesmo:[['train','🚂'],['tiger','🐯']]},
  {n:1,p:'moon',e:'🌙',fim:'oon',ok:['spoon','🥄'],no:[['star','⭐'],['hat','🎩']],mesmo:[['mouse','🐭'],['monkey','🐵']]},
  {n:1,p:'spoon',e:'🥄',fim:'oon',ok:['moon','🌙'],no:[['dog','🐶'],['tree','🌳']],mesmo:[['star','⭐'],['snake','🐍']]},
  {n:1,p:'star',e:'⭐',fim:'ar',ok:['car','🚗'],no:[['fish','🐟'],['tree','🌳']],mesmo:[['snake','🐍'],['spoon','🥄']]},
  {n:1,p:'car',e:'🚗',fim:'ar',ok:['star','⭐'],no:[['dog','🐶'],['bee','🐝']],mesmo:[['cake','🎂'],['cow','🐮']]},
  {n:1,p:'fish',e:'🐟',fim:'ish',ok:['dish','🍽️'],no:[['dog','🐶'],['tree','🌳']],mesmo:[['flower','🌸'],['frog','🐸']]},
  {n:1,p:'dish',e:'🍽️',fim:'ish',ok:['fish','🐟'],no:[['star','⭐'],['moon','🌙']],mesmo:[['dog','🐶'],['duck','🦆']]},
  {n:1,p:'bear',e:'🐻',fim:'air',ok:['chair','🪑'],no:[['fish','🐟'],['star','⭐']],mesmo:[['ball','⚽'],['bee','🐝']]},
  {n:1,p:'chair',e:'🪑',fim:'air',ok:['bear','🐻'],no:[['moon','🌙'],['car','🚗']],mesmo:[['cheese','🧀'],['cherry','🍒']]},
  {n:1,p:'mouse',e:'🐭',fim:'ouse',ok:['house','🏠'],no:[['star','⭐'],['tree','🌳']],mesmo:[['moon','🌙'],['monkey','🐵']]},
  {n:1,p:'house',e:'🏠',fim:'ouse',ok:['mouse','🐭'],no:[['fish','🐟'],['cake','🎂']],mesmo:[['hat','🎩'],['horse','🐴']]},
  {n:1,p:'goat',e:'🐐',fim:'oat',ok:['boat','⛵'],no:[['fish','🐟'],['moon','🌙']],mesmo:[['grapes','🍇'],['guitar','🎸']]},
  {n:1,p:'boat',e:'⛵',fim:'oat',ok:['goat','🐐'],no:[['star','⭐'],['bee','🐝']],mesmo:[['bear','🐻'],['ball','⚽']]},
  {n:3,p:'flower',e:'🌸',fim:'ower',ok:['shower','🚿'],no:[['dog','🐶'],['star','⭐']],mesmo:[['fish','🐟'],['frog','🐸']]},
  {n:3,p:'shower',e:'🚿',fim:'ower',ok:['flower','🌸'],no:[['cake','🎂'],['moon','🌙']],mesmo:[['shoe','👟'],['sheep','🐑']]},
  {n:3,p:'carrot',e:'🥕',fim:'arrot',ok:['parrot','🦜'],no:[['dog','🐶'],['bee','🐝']],mesmo:[['cake','🎂'],['cat','🐱']]},
  {n:3,p:'parrot',e:'🦜',fim:'arrot',ok:['carrot','🥕'],no:[['star','⭐'],['fish','🐟']],mesmo:[['panda','🐼'],['pear','🍐']]},
  {n:3,p:'wizard',e:'🧙',fim:'izard',ok:['lizard','🦎'],no:[['cake','🎂'],['star','⭐']],mesmo:[['window','🪟'],['wolf','🐺']]},
  {n:3,p:'lizard',e:'🦎',fim:'izard',ok:['wizard','🧙'],no:[['moon','🌙'],['bee','🐝']],mesmo:[['lion','🦁'],['leaf','🍃']]},
  {n:3,p:'cupcake',e:'🧁',fim:'cake',ok:['pancake','🥞'],no:[['star','⭐'],['fish','🐟']],mesmo:[['cat','🐱'],['car','🚗']]},
  {n:3,p:'pancake',e:'🥞',fim:'cake',ok:['cupcake','🧁'],no:[['tree','🌳'],['boat','⛵']],mesmo:[['panda','🐼'],['pear','🍐']]},
  {n:3,p:'teapot',e:'🫖',fim:'ot',ok:['robot','🤖'],no:[['fish','🐟'],['star','⭐']],mesmo:[['tiger','🐯'],['train','🚂']]},
  {n:3,p:'robot',e:'🤖',fim:'ot',ok:['teapot','🫖'],no:[['cake','🎂'],['bee','🐝']],mesmo:[['rabbit','🐰'],['rain','🌧️']]}
];
/* Read and Choose: bank by level (`n` = level). Each round has the picture (emoji), the right
   word in lowercase, the syllables (for the slow reading hint) and the options (the right one
   and the distractors, no picture). Level 1: two very different words (the voice says the
   word); level 2: three words, without hearing the word; level 3: minimal pairs; level 4:
   words with digraphs and 5–6 letters. English words of its own, not translations. */
const LER=[
  /* level 1 — 2 very different options, the voice says the word */
  {n:1,e:'🐱',ok:'cat',s:['cat'],ops:['cat','house']},
  {n:1,e:'🐶',ok:'dog',s:['dog'],ops:['dog','sun']},
  {n:1,e:'☀️',ok:'sun',s:['sun'],ops:['sun','fish']},
  {n:1,e:'🐟',ok:'fish',s:['fish'],ops:['fish','car']},
  {n:1,e:'🚗',ok:'car',s:['car'],ops:['car','duck']},
  {n:1,e:'🦆',ok:'duck',s:['duck'],ops:['duck','star']},
  {n:1,e:'⭐',ok:'star',s:['star'],ops:['star','bed']},
  {n:1,e:'🛏️',ok:'bed',s:['bed'],ops:['bed','cake']},
  {n:1,e:'🎂',ok:'cake',s:['cake'],ops:['cake','moon']},
  {n:1,e:'🌙',ok:'moon',s:['moon'],ops:['moon','hat']},
  {n:1,e:'🎩',ok:'hat',s:['hat'],ops:['hat','frog']},
  {n:1,e:'🐸',ok:'frog',s:['frog'],ops:['frog','ball']},
  /* level 2 — 3 options, without hearing the target word */
  {n:2,e:'🐱',ok:'cat',s:['cat'],ops:['cat','dog','sun']},
  {n:2,e:'🐶',ok:'dog',s:['dog'],ops:['dog','fish','hat']},
  {n:2,e:'☀️',ok:'sun',s:['sun'],ops:['sun','bed','cake']},
  {n:2,e:'🐟',ok:'fish',s:['fish'],ops:['fish','car','star']},
  {n:2,e:'🚗',ok:'car',s:['car'],ops:['car','duck','moon']},
  {n:2,e:'🦆',ok:'duck',s:['duck'],ops:['duck','frog','ball']},
  {n:2,e:'⭐',ok:'star',s:['star'],ops:['star','cake','fish']},
  {n:2,e:'🛏️',ok:'bed',s:['bed'],ops:['bed','sun','car']},
  {n:2,e:'🎂',ok:'cake',s:['cake'],ops:['cake','moon','duck']},
  {n:2,e:'🌙',ok:'moon',s:['moon'],ops:['moon','hat','dog']},
  {n:2,e:'🎩',ok:'hat',s:['hat'],ops:['hat','star','frog']},
  {n:2,e:'🐸',ok:'frog',s:['frog'],ops:['frog','ball','cat']},
  /* level 3 — minimal pairs */
  {n:3,e:'🐱',ok:'cat',s:['cat'],ops:['cat','hat','bat']},
  {n:3,e:'🎩',ok:'hat',s:['hat'],ops:['hat','cat','bat']},
  {n:3,e:'🦇',ok:'bat',s:['bat'],ops:['bat','cat','hat']},
  {n:3,e:'🐶',ok:'dog',s:['dog'],ops:['dog','log','fog']},
  {n:3,e:'🐟',ok:'fish',s:['fish'],ops:['fish','dish','wish']},
  {n:3,e:'🎂',ok:'cake',s:['cake'],ops:['cake','lake','bake']},
  {n:3,e:'☀️',ok:'sun',s:['sun'],ops:['sun','bun','run']},
  {n:3,e:'🛏️',ok:'bed',s:['bed'],ops:['bed','red','led']},
  {n:3,e:'🚗',ok:'car',s:['car'],ops:['car','far','jar']},
  {n:3,e:'🌙',ok:'moon',s:['moon'],ops:['moon','soon','noon']},
  {n:3,e:'🦆',ok:'duck',s:['duck'],ops:['duck','luck','buck']},
  {n:3,e:'⭐',ok:'star',s:['star'],ops:['star','scar','stay']},
  /* level 4 — digraphs and 5–6 letter words */
  {n:4,e:'🐑',ok:'sheep',s:['sheep'],ops:['sheep','ship','sheet','shoe']},
  {n:4,e:'🪑',ok:'chair',s:['chair'],ops:['chair','chick','cheese','chain']},
  {n:4,e:'🚂',ok:'train',s:['train'],ops:['train','truck','tree','trail']},
  {n:4,e:'🌸',ok:'flower',s:['flow','er'],ops:['flower','floor','flour','flow']},
  {n:4,e:'🚀',ok:'rocket',s:['rock','et'],ops:['rocket','pocket','racket','bucket']},
  {n:4,e:'🐰',ok:'rabbit',s:['rab','bit'],ops:['rabbit','carrot','basket','rocket']},
  {n:4,e:'🧀',ok:'cheese',s:['cheese'],ops:['cheese','cherry','chick','chair']},
  {n:4,e:'🦈',ok:'shark',s:['shark'],ops:['shark','shirt','shell','share']},
  {n:4,e:'👑',ok:'queen',s:['queen'],ops:['queen','quick','quilt','queue']},
  {n:4,e:'3️⃣',ok:'three',s:['three'],ops:['three','throw','thread','thick']},
  {n:4,e:'👍',ok:'thumb',s:['thumb'],ops:['thumb','thick','three','thorn']},
  {n:4,e:'👻',ok:'ghost',s:['ghost'],ops:['ghost','glass','glove','grass']}
];
const qt=(n,o)=>NUM[n]+' '+(n===1?ob(o)[0]:ob(o)[1]);
const ha=(n,o)=>'There '+(n===1?'is ':'are ')+qt(n,o);
/* Build Words: final de palavra, como se diz, palavra de exemplo, imagem */
const RIMAS=[['AT','at','cat','🐱'],['UN','un','sun','☀️'],['OG','og','dog','🐶'],['IG','ig','pig','🐷'],['EN','en','pen','🖊️'],['UG','ug','bug','🐛'],
['AP','app','map','🗺️'],['OX','ox','fox','🦊'],['ED','ed','bed','🛏️'],['UP','up','cup','🥤'],['AN','an','van','🚐'],['IN','in','pin','📌'],
['US','us','bus','🚌'],['EG','egg','leg','🦵'],['EB','ebb','web','🕸️']];
/* palavra, imagem, primeira letra, final, como se diz o final */
const CVC=[['cat','🐱','C','AT','at'],['sun','☀️','S','UN','un'],['dog','🐶','D','OG','og'],['pig','🐷','P','IG','ig'],['pen','🖊️','P','EN','en'],
['bug','🐛','B','UG','ug'],['map','🗺️','M','AP','app'],['fox','🦊','F','OX','ox'],['bed','🛏️','B','ED','ed'],['cup','🥤','C','UP','up'],
['van','🚐','V','AN','an'],['pin','📌','P','IN','in'],['bus','🚌','B','US','us'],['leg','🦵','L','EG','egg'],['web','🕸️','W','EB','ebb'],
['hat','🎩','H','AT','at'],['bat','🦇','B','AT','at'],['box','📦','B','OX','ox'],['rat','🐀','R','AT','at']];
/* palavra, imagem, as duas partes [o que se vê, como se diz] */
const S2=[['rainbow','🌈',[['RAIN','rain'],['BOW','boe']]],['snowman','⛄',[['SNOW','snow'],['MAN','man']]],['popcorn','🍿',[['POP','pop'],['CORN','corn']]],
['cupcake','🧁',[['CUP','cup'],['CAKE','cake']]],['sandwich','🥪',[['SAND','sand'],['WICH','witch']]],['pumpkin','🎃',[['PUMP','pump'],['KIN','kin']]],
['rocket','🚀',[['ROCK','rock'],['ET','it']]],['dragon','🐉',[['DRAG','drag'],['ON','un']]],['robot','🤖',[['RO','roe'],['BOT','bot']]],
['rabbit','🐰',[['RAB','rab'],['BIT','bit']]],['panda','🐼',[['PAN','pan'],['DA','duh']]],['tiger','🐯',[['TI','tie'],['GER','gur']]],
['spider','🕷️',[['SPI','spy'],['DER','der']]],['monkey','🐵',[['MON','mun'],['KEY','key']]],['lemon','🍋',[['LEM','lem'],['ON','un']]],
['pencil','✏️',[['PEN','pen'],['CIL','sil']]],['window','🪟',[['WIN','win'],['DOW','doe']]],['baby','👶',[['BA','bay'],['BY','bee']]]];
const LW=[['cat','🐱'],['dog','🐶'],['sun','☀️'],['pig','🐷'],['bus','🚌'],['fox','🦊'],['bed','🛏️'],['cup','🥤'],['bug','🐛'],['hat','🎩'],['map','🗺️'],['van','🚐'],
['bat','🦇'],['ant','🐜'],['pen','🖊️'],['web','🕸️'],['box','📦'],['leg','🦵'],['egg','🥚'],['bee','🐝'],['cow','🐮'],['owl','🦉'],['key','🔑'],['pin','📌'],['rat','🐀']];
const peca=pc=>'['+pc[0]+'|'+pc[1]+']';
function juntar(level,choose){
  const errL=pc=>'That is the letter {'+pc[0]+'}. Try another one.';
  const errP=pc=>'That says '+peca(pc)+'. Try another part.';
  if(level<=2){const s=choose(RIMAS,x=>x[0]),A=s[0][0],B=s[0][1],sy='['+s[0]+'|'+s[1]+']';
    return{key:s[0],emoji:s[3],alvo:[lt(A),lt(B)],wrong:errL,
      extra:level===2?[lt(pick('AEIOU'.split('').filter(c=>c!==A))),lt(pick('BDGMNPST'.split('').filter(c=>c!==B)))]:[],
      prompt:'Put the letters together to make '+sy+', as in '+s[2]+'.',
      fim:'{'+A+'} and {'+B+'} make '+sy+', as in '+s[2]+'.'}}
  if(level===3){const w=choose(CVC,x=>x[0]),alvo=[lt(w[2]),[w[3],w[4]]];
    const outras=[];CVC.forEach(x=>[lt(x[2]),[x[3],x[4]]].forEach(pc=>{if(!alvo.some(a=>a[0]===pc[0])&&!outras.some(a=>a[0]===pc[0]))outras.push(pc)}));
    return{key:w[0],emoji:w[1],alvo:alvo,extra:[pick(outras)],wrong:errP,
      prompt:'Put the two parts together to make '+w[0]+'.',
      fim:'{'+w[2]+'} and '+peca(alvo[1])+' make '+w[0]+'.'}}
  if(level===4){const w=choose(S2,x=>x[0]),alvo=w[2];
    const outras=[];S2.forEach(x=>x[2].forEach(pc=>{if(!alvo.some(a=>a[0]===pc[0])&&!outras.some(a=>a[0]===pc[0]))outras.push(pc)}));
    return{key:w[0],emoji:w[1],alvo:alvo,extra:[pick(outras)],wrong:errP,
      prompt:'Put the two parts together to make '+w[0]+'.',
      fim:alvo.map(peca).join(', ')+': '+w[0]+'.'}}
  const w=choose(LW,x=>'='+x[0]);
  return{key:'='+w[0],emoji:w[1],alvo:w[0].toUpperCase().split('').map(lt),extra:[],wrong:errL,
    prompt:'Put the letters together to spell '+w[0]+'.',fim:'You spelled '+w[0]+'.'};
}
const m={
  bem:'Well done!',quem:'Who is playing?',agora:'Now it is your turn!',
  menu:n=>'What shall we play, '+n+'?',
  fimT:n=>'Well done, '+n+'!',
  fimS:(n,k)=>k?'Well done, '+n+'! You got '+k+(k===1?' star.':' stars.'):'Well done, '+n+'! We will get more stars next time.',
  letraFrase:v=>v+'. Letter '+v+'.',
  /* Letter Hunt */
  lOk:(w,L)=>cap(w)+'! Well done! '+cap(w)+' starts with {'+L+'}.',
  lNo:(w,X)=>cap(w)+' starts with {'+X+'}. Try another one.',
  lAjuda:(L,a)=>'Letter {'+L+'}. {'+L+'}, as in '+a+'. Which one starts with {'+L+'}?',
  lSem:L=>'Which one starts with the letter {'+L+'}?',
  lrOk:(w,L)=>'Well done! '+cap(w)+' starts with {'+L+'}.',
  lrNo:x=>'That is the letter {'+x+'}. Try another one.',
  lrPrompt:w=>cap(w)+'. Which letter does '+w+' start with?',
  lAria:x=>'letter '+x,
  dl1:L=>'This is the letter {'+L+'}. Let\'s find what starts with {'+L+'}.',
  dl2:(w,X)=>cap(w)+' starts with {'+X+'}. That is not the one.',
  dl3:(w,L)=>cap(w)+' starts with {'+L+'}. We found it!',
  dl4:'Sometimes you see the picture and you choose the letter.',
  /* Counting */
  cOk:(n,o)=>'Well done! '+ha(n,o)+'.',
  cNo:x=>'That is the number '+NUM[x]+'. Count again, slowly.',
  cPrompt:o=>'How many '+ob(o)[1]+' are there? Tap each one to count.',
  dc1:o=>'Let\'s count the '+ob(o)[1]+'. Tap each one, slowly.',
  dc2:(n,o)=>ha(n,o)+'.',
  /* Find the Number */
  nqOk:(n,o)=>'Well done! '+cap(qt(n,o))+'.',
  nqNo:(k,n,o)=>'That card has '+qt(k,o)+'. Look for '+qt(n,o)+'.',
  nqPrompt:(n,o)=>'This is the number '+NUM[n]+'. Which card has '+qt(n,o)+'?',
  nOk:n=>'Well done! This is the number '+NUM[n]+'.',
  nNo:(x,n)=>'That is the number '+NUM[x]+'. Look for the number '+NUM[n]+'.',
  nPrompt:n=>'Where is the number '+NUM[n]+'?',
  dn1:(lo,hi)=>'These are the numbers from '+NUM[lo]+' to '+NUM[hi]+'.',
  dn3:'Each number tells you how many things there are.',
  /* Adding */
  sFim:(a,b,s)=>cap(NUM[a])+' plus '+NUM[b]+' makes '+NUM[s]+'.',
  sNo:(x,o)=>'That is the number '+NUM[x]+'. Tap them all to count.',
  sPrompt:(a,b,o)=>cap(qt(a,o))+' and '+NUM[b]+' more. How many altogether?',
  ds1:(a,o)=>cap(qt(a,o))+'.',
  ds2:(b,o)=>'And '+NUM[b]+' more.',
  ds3:o=>'How many altogether? Let\'s count.',
  /* More or Less */
  mnOk:(n,k,mais)=>'Well done! '+cap(NUM[n])+' is '+(mais?'bigger':'smaller')+' than '+NUM[k]+'.',
  mnNo:(x,mais)=>'That is the number '+NUM[x]+'. Look for the '+(mais?'bigger':'smaller')+' one.',
  mnPrompt:mais=>'Which number is '+(mais?'bigger':'smaller')+'?',
  mgOk:(n,k,o,mais)=>'Well done! '+cap(qt(n,o))+(n===1?' is ':' are ')+(mais?'more':'fewer')+' than '+qt(k,o)+'.',
  mgNo:(k,o,mais)=>'That card has '+qt(k,o)+'. Look for the card with '+(mais?'more':'fewer')+'.',
  mgPrompt:(o,mais)=>'Which card has '+(mais?'more':'fewer')+' '+ob(o)[1]+'?',
  dm1:hi=>'The numbers grow from one to '+NUM[hi]+'.',
  dm2:a=>'This is the number '+NUM[a]+'.',
  dm3:(b,a)=>'This is the number '+NUM[b]+'. It comes after '+NUM[a]+'.',
  dm4:(b,a)=>cap(NUM[b])+' is bigger than '+NUM[a]+'. '+cap(NUM[a])+' is smaller.',
  dg1:(n,o)=>'Here '+(n===1?'is ':'are ')+qt(n,o)+'.',
  dg2:(b,a,o)=>cap(qt(b,o))+' are more than '+qt(a,o)+'.',
  dg3:(a,b,o)=>cap(qt(a,o))+' are fewer than '+qt(b,o)+'.',
  /* Memory */
  memPrompt:'Find the matching pairs. Tap two cards.',
  memFim:'You found all the pairs!',
  /* Shapes */
  formasPrompt:(a,n)=>'Where is the '+n+'?',
  formasRodado:'Some shapes may be turned or a different size.',
  formasOk:(a,n)=>'Well done! It is the '+n+'.',
  formasNo:(ax,x,a,n)=>'That is the '+x+'. Look for the '+n+'.',
  /* Clap the Syllables */
  palmasPrompt:w=>'How many claps does '+w.p+' have?',
  palmasOk:(w,n)=>cap(w.s.join('-'))+': '+PALN[n]+(n===1?' clap!':' claps!'),
  palmasNo:w=>'Listen again: '+w.s.join('-')+'.',
  palmasCmp:(a,b)=>'Which has more syllables: '+a+' or '+b+'?',
  palmasCmpOk:(w,n)=>cap(w.p)+' has '+PALN[n]+(n===1?' clap':' claps')+': '+w.s.join('-')+'!',
  palmasCmpNo:(w,n)=>cap(w.p)+' has '+PALN[n]+(n===1?' clap':' claps')+'. Look for the one with more.',
  /* Starts With… */
  somPrompt1:(nomes,modelo)=>'Listen: '+nomes.join(', ')+'. Which one starts like '+modelo+'?',
  somPrompt2:(nomes,fala,modelo)=>'Listen: '+nomes.join(', ')+'. Which one starts with the sound of this letter? '+cap(fala)+', as in '+modelo+'.',
  somOk:(w,l)=>cap(w)+' starts with '+l+'.',
  somNo:(fala,modelo)=>'Listen again: '+fala+', as in '+modelo+'.',
  /* Rhyme Time */
  rimaPrompt:(alvo,n)=>'Which one rhymes with '+alvo+'? '+cap(n[0])+', '+n[1]+' or '+n[2]+'.',
  rimaOk:(a,b,fim)=>cap(a)+' and '+b+' rhyme: they both end in -'+fim+'.',
  rimaNo:(alvo,n)=>'Listen again: '+cap(n[0])+', '+n[1]+' or '+n[2]+'. Which one rhymes with '+alvo+'?',
  /* Read and Choose */
  lerPrompt:'Read and choose the word in the picture.',
  lerPrompt1:w=>'Read and choose the word in the picture. '+cap(w)+'.',
  lerOk:w=>'Well done! '+cap(w)+'.',
  lerNo:s=>'Nearly. Read it slowly: '+s+'.',
  /* Dots */
  pontPrompt:'How many dots? Look carefully.',
  pontOk:(n,g)=>g.length>1?cap(NUM[n])+' dots: '+NUM[g[0]]+' and '+NUM[g[1]]+'.':cap(NUM[n])+(n===1?' dot.':' dots.'),
  pontDica:(n,g)=>g.length>1?'Look at the groups: '+NUM[g[0]]+' and '+NUM[g[1]]+' more.':'Look carefully at the dots and count slowly.',
  /* What's Missing? */
  faltaPrompt:f=>f+" What's missing?",
  faltaOk:n=>'The missing number was '+NUM[n]+'.',
  faltaDica:(a,b)=>'The missing number is between '+a+' and '+b+'.',
  faltaNo:(f,a,b)=>'Listen again: '+f+' The missing number is between '+NUM[a]+' and '+NUM[b]+'.',
  /* Company */
  vez:n=>'Your turn, '+n,
  dueloVenceu:n=>n+' wins!',
  dueloEmpate:'A draw!'
};
const ui={
  sub:'Games for curious kids. Letters and numbers, ages 3 to 7: pick a game to start.',
  jogosAria:'Games',paisH:'For parents',
  info1:'A voice asks the questions and helps when the child gets one wrong. Each session has a few rounds and takes a few minutes.',
  info2:'Each child has their own level and progress.',
  info4:'In each game, the light bulb button shows a short demonstration, matched to the child\'s level.',
  info5:'During a game, the dots under the name show the level. Press and hold them to change it.',
  info6:'In the parents panel you can change the names, the difficulty of each game, the letters in play and how the voice says each letter.',
  info7:'The game comes in Portuguese and in English. Each language has its own words and keeps its own progress.',
  semvoz:'No sound? This device may not have an English voice. A grown-up can read the sentences shown on the screen.',
  configAria:'Settings (for grown-ups)',
  contaTitulo:'Grown-ups only',
  contaPergunta:(a,b)=>'To go in, solve: '+a+' × '+b,
  contaRespRot:'Answer',contaEntrar:'Enter',contaCancelar:'Cancel',contaErrada:'Try again.',
  quemH:'Who is playing?',voltar:'Back to the start',casaAria:'Back to the games',comoJogar:'See how to play',
  repetirAria:'Hear it again, the question',repetir:'Hear it again',
  outra:'Play again',outroJogo:'Choose another game',trocar:'Change player',demoFechar:'Back to the game',
  nivelH:'Difficulty level',fechar:'Close',
  jogadoresH:'Players',jogadoresP:'Up to 4 players. Tap the animal to change it.',addJog:'Add player',
  difH:'Difficulty',
  difP:'In automatic mode, the level goes up after 3 answers right first time and down after 2 rounds with a mistake. You can fix a level for each game and each player.',
  letrasH:'Letters in play in Letter Hunt',
  letrasP:'Tap to turn a letter on or off. The bars show how well each player knows that letter. Weaker letters come up more often.',
  vozH:'Letter voice',
  vozP:'The voice is different on every device. Tap a letter to hear how it is said here. If it sounds wrong, choose another form or type your own. The choice is saved on this device only.',
  vozDica:'You have not tapped a letter yet.',
  audioH:'Audio',
  audioP:'The library uses recorded voices; the device voice uses the voice installed on the phone or computer.',
  audioLib:'Library audio',audioTts:'Device voice (TTS)',
  velAria:'Speech speed',velNormal:'Normal',velDevagar:'Slow',
  mudo:'Mute',mudoAria:'Mute sound and voice',mudoJogoAria:'Mute sound and voice',
  langH:'Language',langP:'Changes the language of the games and the texts. It is saved on this device.',
  rondasH:'Rounds per session',apagar:'Erase progress',apagarConf:'Confirm: erase everything?',
  syncAparelho:'Settings and progress are saved on this device.',
  crianca:n=>'Child '+n,trocaAnimal:n=>'Change the animal for player '+n,nomeAria:n=>'Name of player '+n,
  sexoH:'Boy or girl',sexoM:'Boy',sexoF:'Girl',sexoAria:n=>'Boy or girl: player '+n,
  /* Onboarding (first use) */
  onbTitulo:'Shall we start?',
  onbSub:'Three quick questions to tailor the games. No account needed and nothing leaves this device.',
  onbPasso:(a,b)=>'Step '+a+' of '+b,
  onbQtdH:'How many children are playing?',
  onbQtd1:'One child',onbQtd2:'Two children',onbQtd3:'Three children',onbQtd4:'Four children',
  onbNomesH:'What are their names?',
  onbNomeRot:n=>'Name of child '+n,
  onbNomeDica:'Up to 12 letters. You can leave it as it is.',
  onbIdadeH:'How old are they?',onbIdadeH1:'How old is the child?',
  onbIdade1:'3 to 4 years',onbIdade2:'5 to 6 years',onbIdade3:'7 years or older',
  onbIdadeP:'Each child starts at the level for their age. The age sets the starting difficulty of the games.',
  onbIdadeDe:n=>'Age of '+n,
  onbSaltar:'Skip',onbVoltar:'Back',onbSeguir:'Next',onbComecar:'Start playing',
  onbAnuncio:(a,b,t)=>'Step '+a+' of '+b+'. '+t,
  onbPronto:'All set! Have fun.',
  /* Result */
  dueloOutra:'Play again',
  companhiaHist:(jogo,pares)=>'Last game with company: '+jogo+' — '+pares.join(', ')+'.',
  companhiaSem:'There have been no games with company yet.',
  faixaH:'Children\u2019s age',
  faixaP:'Each child has their own age. It changes the starting difficulty; each game still goes up and down by itself.',
  duelFaltam:'Playing with company needs at least two players. Tap “Add child”.',
  /* Mode choice (game -> mode) */
  modoH:'Who is playing?',modoSozinho:'Alone',modoSozinhoP:'1 player',
  modoCompanhia:'With company',modoCompanhiaP:'2 to 4 players',
  quemSoH:'Who is playing alone?',
  compH:'Who is playing?',compSub:'Choose 2 to 4 players.',compComecar:'Start',compAdd:'Add child',
  compMin:'Choose at least 2 players.',compMax:'At most 4 players.',
  compSel:n=>n===1?'1 player chosen':n+' players chosen',
  voltarBtn:'Back',nivelAtual:(L,mx)=>'Level '+L+' of '+mx,
  remover:'Remove',removerConf:'Confirm: remove?',
  auto:n=>'Automatic (now at level '+n+')',sempre:n=>'Always at level '+n,
  letraAria:L=>'Letter '+L,min3:'Keep at least 3 letters in play.',
  ouvirLetra:L=>'Hear the letter '+L,ditaComo:L=>'Letter '+L+', said as:',outraForma:'another form',
  outraFormaAria:L=>'Type another way of saying the letter '+L,
  nivelAria:(L,mx)=>'Level '+L+' of '+mx+'. Parents: press and hold to change.',
  modoFixo:'Fixed level: it does not change by itself. To go back to automatic, use the parents panel on the start screen.',
  modoAuto:'Automatic mode: from the level you choose, it keeps going up and down by itself.',
  /* Memory */
  memBaixo:'card face down',memPar:'pair found',
  memVolta:'Not a pair. The cards turn back over.',
  /* Clap the Syllables */
  palma:n=>n===1?'1 clap':n+' claps',
  /* Read and Choose */
  lerImagem:'Picture to read',
  outraLingua:'Português',outraLinguaAria:'Português — mudar para português',outraBandeira:'b-pt',
  idiomaAria:'Language',
  /* Public leaderboard */
  rankAria:'See the leaderboard',rankH:'Leaderboard',rankJogoRot:'Game',rankGeral:'Overall',
  rankCarregando:'Loading…',rankVazio:'No scores yet.',
  rankErro:'No connection. Try again.',rankRetry:'Try again',
  rankNivel:(x,y)=>'Level '+x+' of '+y,rankPontos:x=>x===1?'1 point':x+' points',
  /* Online account (parents panel) */
  contaH:'Online account',
  contaP:'Each child can have an online account so their scores show on the leaderboard. It stores only the player name, the PIN and the scores — no emails or personal data. The game still works without an account.',
  contaSem:'no account',contaTem:n=>'account: '+n,
  contaCriar:'Create account',contaLogin:'Sign in',contaSair:'Sign out',
  contaApagar:'Delete account',contaApagarConf:'Confirm: delete account?',
  contaCriarOk:'Create',contaTituloCriar:'Create player account',contaTituloEntrar:'Sign in to an account',
  contaNomeRot:'Player name',contaPinRot:'PIN (4 numbers)',contaPin2Rot:'Repeat the PIN',
  contaQuem:n=>'Child: '+n,
  contaErroNome:'The name must be 3 to 12 characters.',
  contaErroNomeExiste:'That name is already taken. Choose another.',
  contaErroNomeProibido:'That name cannot be used.',
  contaErroPinFormato:'The PIN must be 4 digits.',
  contaErroPins:'The PINs do not match.',
  contaErroPin:'Wrong PIN.',
  contaErroBloqueado:s=>'Too many attempts. Wait '+s+' s.',
  contaErroSessao:'The session has ended. Sign in again.',
  contaErroSemLigacao:'No internet connection. Try again.',
  contaErroServidor:'That did not work. Try again.'
};
const jogos={
  letras:{nome:'Letter Hunt',niveis:['2 pictures, with a helper word','3 pictures, with a helper word','4 pictures, no help','Also from picture to letter']},
  juntar:{nome:'Build Words',niveis:['Word endings: join 2 letters','Word endings: choose 2 letters out of 4','Short words: first letter and ending','Longer words in two parts','Short words, letter by letter']},
  contar:{nome:'Counting',niveis:['Count up to 5','Count up to 10','Count from 6 to 20']},
  numeros:{nome:'Find the Number',niveis:['Listen and find, 1 to 5','Listen and find, 1 to 10','From number to amount, up to 10','Listen and find, 11 to 20']},
  mais:{nome:'More or Less',niveis:['Which has more, up to 5','More or fewer, up to 10','Bigger or smaller number, up to 10','Bigger or smaller number, up to 20']},
  somar:{nome:'Adding',niveis:['One more, up to 5','Adding up to 5','Adding from 6 to 10']},
  memoria:{nome:'Memory',niveis:['4 pairs','6 pairs','8 pairs']},
  formas:{nome:'Shapes',niveis:['Circle, square and triangle','Rectangle and star join in','Turned shapes, different sizes']},
  palmas:{nome:'Clap the Syllables',niveis:['Words with 1 and 2 syllables','Words with 3 syllables','Words with 4 syllables','1 to 4 syllables, and “which has more?”']},
  comeca:{nome:'Starts With…',niveis:['Which one starts like…? 3 pictures, no letter','The letter appears and you hear the sound','4 pictures, more sounds: j, ch, sh']},
  rimar:{nome:'Rhyme Time',niveis:['Clear rhymes and familiar words','Distractors that start with the same sound','Two-syllable rhymes']},
  ler:{nome:'Read and Choose',niveis:['2 very different words, with the word spoken','3 words, without hearing the word','Minimal pairs: cat, hat, bat','Words with digraphs and 5–6 letters']},
  pontinhos:{nome:'Dots',niveis:['1 to 3 dots','1 to 5 dots, dice pattern','1 to 6 dots, dice pattern','5 to 10 dots, in a ten-frame']},
  falta:{nome:"What's Missing?",niveis:['1 to 5, counting up','1 to 10, counting up','1 to 20, counting up','Counting back, from 10 to 1','Steps of 2, 5 and 10, up to 50']}
};
/* C e K soam igual no início das palavras: nunca aparecem juntos como resposta certa e distração */
return{id:'en',html:'en',fala:'en-GB',vozes:[/^en[-_]GB/i,/^en[-_]US/i,/^en/i],vkey:'sabichao-voz-en-v1',
  W:W,BANK:Object.keys(W),NAMES:NAMES,ALT:ALT,NUM:NUM,conf:{C:'K',K:'C'},letras0:['S','A','T','P','I','N','M','D'],
  MEM:MEMEN,FORM:FORM,PAL:PAL,PALN:PALN,SOM:SOM,RIM:RIM,LER:LER,
  obj1:o=>ob(o)[0],qt:qt,juntar:juntar,m:m,ui:ui,jogos:jogos};
}
const PACKS={pt:packPT(),en:packEN()};
const LKEY='sabichao-lingua';
/* idioma inicial: ?lang=en no endereço > última escolha neste aparelho > idioma do browser > português.
   O browser só decide entre inglês (en-US, en-GB…) e português (qualquer outro idioma). */
(function(){let l=null;try{l=new URLSearchParams(location.search).get('lang')}catch(e){}
  if(l!=='pt'&&l!=='en'){try{l=localStorage.getItem(LKEY)}catch(e){}}
  if(l!=='pt'&&l!=='en'){const bl=(navigator.language||'').toLowerCase();l=bl.startsWith('en')?'en':'pt'}
  LANG=l==='en'?'en':'pt';P=PACKS[LANG]})();
/* Voz das letras: cada aparelho lê as letras soltas à sua maneira, por isso os pais podem escolher, por letra,
   a forma que soa bem na voz deste aparelho. Fica guardado só aqui, por idioma (não segue para a conta). */
function loadPron(){const o={};try{const r=JSON.parse(localStorage.getItem(P.vkey));
  if(r&&typeof r==='object')Object.keys(r).forEach(k=>{if(P.NAMES[k]&&typeof r[k]==='string'&&r[k].trim())o[k]=r[k].trim().slice(0,12)})}catch(e){}
  return o}
function setPron(l,v){if(!v||v===P.NAMES[l])delete PRON[l];else PRON[l]=v;try{localStorage.setItem(P.vkey,JSON.stringify(PRON))}catch(e){}}
PRON=loadPron();

const AVD={'🦊':'a-raposa','🐼':'a-panda','🦁':'a-leao','🐸':'a-sapo','🐙':'a-polvo','🦄':'a-unicornio','🐯':'a-tigre','🐨':'a-coala'};
const avHTML=av=>des(AVD[av]||'a-raposa');
const AVS=['🦊','🐼','🦁','🐸','🐙','🦄','🐯','🐨'];
const KEY='caca-letras-v1';
/* Onboarding: só interessa saber se já foi feito. Chave própria para o progresso dos jogos
   poder ser apagado sem voltar a mostrar o questionário. */
const ONBKEY='sabichao-onb-v1';
const FAIXAS=['3-4','5-6','7+'];
const NIVEL_FAIXA={'3-4':1,'5-6':2,'7+':3};
const NOME_MAX=12;
/* escolhe mais vezes o que está menos dominado, sem repetir o anterior */
function wpick(keys,m,last){let pool=keys.filter(k=>k!==last);if(!pool.length)pool=keys;
  const ws=pool.map(k=>6-(m[k]||0));let r=Math.random()*ws.reduce((a,b)=>a+b,0);
  for(let i=0;i<pool.length;i++){r-=ws[i];if(r<=0)return pool[i]}return pool[pool.length-1]}
function perto(n,lo,hi,k){return shuffle(range(Math.max(lo,n-3),Math.min(hi,n+3)).filter(x=>x!==n)).slice(0,k)}

/* Blocos de ecrã partilhados pelos jogos */
function lupaHTML(inner,id){return '<div class="lupa"><div class="cabo"></div><div class="lente"'+(id?' id="'+id+'"':'')+'>'+inner+'</div></div>'}
function lupa(inner){$('cena').innerHTML=lupaHTML(inner,'lente')}
function letterHTML(L){return '<span class="letra">'+L+'<small>'+L.toLowerCase()+'</small></span>'}
function numHTML(n){return '<span class="letra">'+n+'</span>'}
function miniHTML(n,o){let s='<span class="mini" style="--c:'+Math.min(n,5)+'">';for(let i=0;i<n;i++)s+='<span>'+des(o)+'</span>';return s+'</span>'}
function grupo(n,o,cols,total,demo){
  const d=el('div','grupo');d.style.gridTemplateColumns='repeat('+cols+',auto)';
  d.style.setProperty('--tam',total<=5?'clamp(36px,9vmin,64px)':total<=10?'clamp(30px,7.5vmin,54px)':'clamp(22px,5.4vmin,40px)');
  for(let i=0;i<n;i++){const b=el(demo?'span':'button','obj');
    const s=el('span');s.innerHTML=des(o);b.append(s);
    if(demo){d.append(b);continue}
    b.type='button';b.setAttribute('aria-label',P.obj1(o));
    b.addEventListener('click',()=>{if(!G||G.locked||b.classList.contains('contado')||G.count>=20)return;
      G.count++;b.classList.add('contado');say(cap(P.NUM[G.count]));arm()});
    d.append(b)}
  return d;
}
function resetCount(){G.count=0;document.querySelectorAll('.obj.contado').forEach(b=>b.classList.remove('contado'))}
function numCards(n,others,okMsg,wrongMsg){
  shuffle([n].concat(others)).forEach(x=>$('opcoes').append(card(numHTML(x),x===n,x===n?okMsg:wrongMsg(x),numLabel(x))));
}
/* o nome acessível tem de conter o texto que se vê (o algarismo) antes da palavra */
const numLabel=x=>x+', '+P.NUM[x];
/* peças para tocar pela ordem certa; cada peça certa salta para a sua vaga */
function pecaEl(tag,pc){const b=el(tag,'carta peca'+(pc[0].length>=4?' longa':''));b.innerHTML='<span class="letra">'+pc[0]+'</span>';return b}
function pecas(box,d){
  const vagas=el('div','vagas');d.alvo.forEach(()=>vagas.append(el('span','vaga')));box.append(vagas);
  let pos=0;
  shuffle(d.alvo.concat(d.extra)).forEach(pc=>{const b=pecaEl('button',pc);b.type='button';b.setAttribute('aria-label',pc[0]);
    b.addEventListener('click',()=>{
      if(!G||G.locked||b.classList.contains('usada'))return;
      if(pc[0]===d.alvo[pos][0]){b.classList.add('usada');const v=vagas.children[pos];v.textContent=pc[0];v.classList.add('cheia');pos++;
        if(pos===d.alvo.length)win(P.m.bem+' '+d.fim,vagas);else{say('['+pc[0]+'|'+pc[1]+']');arm()}}
      else{G.tries++;b.classList.remove('err');void b.offsetWidth;b.classList.add('err');
        if(G.mode==='companhia'){
          /* uma tentativa só: mostra a palavra certa e passa a vez */
          const tok=G.tok;G.locked=true;disarm();
          d.alvo.forEach((p,i)=>{const v=vagas.children[i];if(!v.classList.contains('cheia')){v.textContent=p[0];v.classList.add('cheia','ok')}});
          $('opcoes').querySelectorAll('button').forEach(x=>{x.disabled=true;x.setAttribute('aria-disabled','true')});
          say(d.wrong(pc)).then(()=>{if(G&&G.tok===tok)proximaVez()});
        }else{say(d.wrong(pc));arm()}}
    });
    $('opcoes').append(b)});
}

/* ===== Memória =====
   Um tabuleiro de pares é a sessão inteira (rondas=1). Cada carta é um <button>: quem usa
   teclado abre com Enter/Espaço e o nome acessível diz sempre o estado ("carta virada para
   baixo" ou o nome do objeto). Nada depende só da cor: o par encontrado ganha um visto
   desenhado e as cartas que não são par voltam a virar à vista, ao fim de 800 ms. */
function viraMem(b,item){
  const u=P.ui,mem=G&&G.mem;
  if(!G||G.locked||!mem||mem.bloq||b.classList.contains('vista'))return;
  mem.abertas.push({b,item});
  b.classList.add('vista');b.setAttribute('aria-label',item);
  say(item,600);
  if(mem.abertas.length<2)return;
  const x=mem.abertas[0],y=mem.abertas[1];mem.abertas=[];
  if(x.item===y.item){
    mem.pares++;
    [x,y].forEach(c=>{c.b.classList.add('par');c.b.setAttribute('aria-label',c.item+', '+u.memPar)});
    $('vivo').textContent=u.memPar;
    if(G.mode==='companhia'){
      /* par encontrado: ponto para quem está a jogar e mantém a vez */
      G.pts[G.turn]++;drawPlacar();
      if(mem.pares===mem.total){mem.bloq=true;setTimeout(()=>memFim(y.b),700)}
      else{const n=nomeJ(CUR);G.prompt=P.m.vez(n,sexJ(CUR));say(G.prompt)}
    }else if(mem.pares===mem.total){mem.bloq=true;setTimeout(()=>memFim(y.b),700)}
  }else{
    G.tries++;mem.bloq=true;
    setTimeout(()=>{
      if(!G||G.mem!==mem)return;
      [x,y].forEach(c=>{c.b.classList.remove('vista');c.b.setAttribute('aria-label',u.memBaixo)});
      mem.bloq=false;
      $('legenda').textContent=u.memVolta;$('vivo').textContent=u.memVolta;
      if(G.mode==='companhia'){
        G.turn=(G.turn+1)%G.jog.length;CUR=G.jog[G.turn];setQuem();drawNivel();drawPlacar();
        const n=nomeJ(CUR);
        G.prompt=P.m.vez(n,sexJ(CUR))+'. '+P.m.memPrompt;
        say(G.prompt);
      }
    },800);
  }
}
/* fim do tabuleiro: uma estrela, o anúncio "Encontraste todos os pares!" e o ecrã final */
function memFim(origem){
  if(!G||G.game!=='memoria'||!G.mem||G.locked)return;
  if(G.mode==='companhia'){
    G.locked=true;disarm();festa(2,origem);
    return fimCompanhia();
  }
  const first=G.tries===0;
  festa(first?2:0,origem);
  G.locked=true;disarm();
  G.stars.push(first);score(first);drawStars();
  G.fimTitulo=P.m.memFim;G.fimFala=P.m.memFim;
  endGame();
}

/* Bater Palmas: palmas desenhadas (1 a 4) e o cartão da palavra com a divisão silábica */
const palmasHTML=n=>'<span class="palmas" style="--n:'+n+'">'+Array.from({length:n},()=>'<span aria-hidden="true">👏</span>').join('')+'</span>';
const palmasCartao=w=>'<span class="emoji" aria-hidden="true">'+w.e+'</span><span class="palavra-p">'+w.p+'</span><span class="silabas">'+w.s.join(' · ')+'</span>';
/* Começa Por…: cartão só com a imagem; a palavra (com a primeira letra destacada) só aparece depois
   de responder. Os níveis 1 e 2 usam os sons regulares; o 3 junta j, ch e sh. */
const somPool=level=>P.SOM.filter(s=>level>=3||!['j','ch','sh'].includes(s.l));
const somParte=(p,l)=>'<span class="emoji" aria-hidden="true">'+p[1]+'</span><span class="palavra"><b>'+
  p[0].slice(0,l.length)+'</b>'+p[0].slice(l.length)+'</span>';
/* Rimar: banco por nível (1–2 rimas claras, 3 rimas de duas sílabas), palavra com o final
   destacado e o par que rima no fim da ronda. */
const rimPool=level=>P.RIM.filter(r=>r.n===(level===3?3:1));
const rimaPalavra=(w,fim)=>w.slice(0,w.length-fim.length)+'<b>'+w.slice(w.length-fim.length)+'</b>';
const rimaCartao=(w,e,fim,cls)=>'<span class="emoji" aria-hidden="true">'+e+'</span><span class="'+cls+'">'+rimaPalavra(w,fim)+'</span>';
function rimaParEl(set){
  const box=el('div','rimasPar');box.dataset.final=set.fim;
  box.innerHTML='<p><span class="emoji" aria-hidden="true">'+set.e+'</span><span class="palavra-p">'+rimaPalavra(set.p,set.fim)+'</span></p>'+
    '<span class="rimaMais" aria-hidden="true">+</span>'+
    '<p><span class="emoji" aria-hidden="true">'+set.ok[1]+'</span><span class="palavra-p">'+rimaPalavra(set.ok[0],set.fim)+'</span></p>'+
    '<p class="rimaFim">-'+set.fim+'</p>';
  return box;
}
/* Lê e Escolhe: banco por nível; a palavra em minúsculas tem uma letra por <span> (para as
   letras acenderem uma a uma) e a dica mostra a leitura devagar (sílabas com hífen, primeira
   letra destacada). As opções não têm imagem; a imagem grande fica só no palco. */
const lerPool=level=>P.LER.filter(r=>r.n===level);
const lerSilabas=set=>(set.s&&set.s.length?set.s:[set.ok]);
const lerLento=set=>lerSilabas(set).join('-');
const lerLetras=w=>'<span class="lerPalavra">'+w.split('').map((c,i)=>'<span class="lerLetra" style="--i:'+i+'">'+c+'</span>').join('')+'</span>';
function lerDicaEl(set){
  const box=el('div','lerDica');box.dataset.palavra=set.ok;
  box.innerHTML=lerSilabas(set).map((sil,i)=>i===0?'<b>'+sil[0]+'</b>'+sil.slice(1):sil).join('-');
  return box;
}
/* Pontinhos: pontos desenhados em HTML/CSS (nunca emoji), sempre em disposição estruturada.
   `DADO_G` são as posições da face do dado (grelha 3x3, índices 0–8) já agrupadas como a
   criança as pode ver: 4 = duas filas de 2, 5 = quatro cantos e o do meio, 6 = duas colunas
   de 3. No ten-frame (duas filas de 5 casas) o grupo é a fila de cima (5) e o resto. */
const DADO_G={1:[[4]],2:[[0,8]],3:[[0,4,8]],4:[[0,2],[6,8]],5:[[0,2,6,8],[4]],6:[[0,3,6],[2,5,8]]};
const PONT_LIM=[[1,3],[1,5],[1,6],[5,10]];
const pontGrupos=(n,padrao)=>padrao==='tenframe'?(n<=5?[n]:[5,n-5]):DADO_G[n].map(g=>g.length);
function pontosHTML(n,padrao){
  const ten=padrao==='tenframe';
  let s='<span class="pontosTab '+(ten?'tenframe':'dado')+'" aria-hidden="true">';
  if(ten){
    for(let i=0;i<10;i++){
      const g=i<5?0:1,cheia=i<n;
      s+='<span class="pontoCasa'+(cheia?' cheia':'')+'" data-casa="'+i+'">'+
        (cheia?'<i class="ponto" data-g="'+g+'" style="--g:'+g+'"></i>':'')+'</span>';
    }
    return s+'</span>';
  }
  const grelha={};DADO_G[n].forEach((gs,gi)=>gs.forEach(c=>{grelha[c]=gi}));
  for(let i=0;i<9;i++){
    const g=grelha[i];
    s+='<span class="pontoCasa'+(g===undefined?'':' cheia')+'" data-casa="'+i+'">'+
      (g===undefined?'':'<i class="ponto" data-g="'+g+'" style="--g:'+g+'"></i>')+'</span>';
  }
  return s+'</span>';
}
/* dica à vista depois de um erro: a divisão dos grupos (5 + 2) */
function pontosDicaEl(n,gs){
  const box=el('div','pontosDica');box.dataset.n=String(n);
  box.textContent=gs.join(' + ');
  return box;
}
/* Qual Falta?: sequências numéricas com um único espaço («?») sempre no meio (nunca no
   primeiro nem no último cartão), para haver pistas dos dois lados. Cada nível tem um banco
   finito de sequências — subir de 1 em 1 (1–5, 1–10, 1–20), descer de 1 em 1 (10–1) e saltos
   de 2, 5 e 10 (o de 10 vai até 50) — e a chave é a sequência com a posição do espaço, por
   isso wpick() nunca repete a mesma ronda a seguir. */
function faltaTermos(lo,hi,passo,dir){
  const t=[];for(let x=lo;x<=hi;x+=passo)t.push(x);
  return dir<0?t.reverse():t;
}
function faltaSeqBanco(lo,hi,passo,dir){
  const t=faltaTermos(lo,hi,passo,dir),out=[];
  [4,5].forEach(len=>{
    for(let i=0;i+len<=t.length;i++){
      const nums=t.slice(i,i+len);
      /* o espaço nunca é o primeiro nem o último cartão */
      for(let miss=1;miss<len-1;miss++)out.push({nums,miss})}
  });
  return out;
}
const FALTA_BANCO=[
  faltaSeqBanco(1,5,1,1),
  faltaSeqBanco(1,10,1,1),
  faltaSeqBanco(1,20,1,1),
  faltaSeqBanco(1,10,1,-1),
  [].concat(faltaSeqBanco(2,20,2,1),faltaSeqBanco(5,30,5,1),faltaSeqBanco(10,50,10,1))
];
const faltaChave=s=>s.nums.join('-')+'@'+s.miss;
/* a sequência dita pela voz, com uma pausa no espaço: «Um, dois… quatro, cinco.» */
function faltaFrase(nums,miss){
  let s=cap(P.NUM[nums[0]]);
  for(let i=1;i<nums.length;i++){
    if(i===miss)s+='…';
    else s+=(i===miss+1?' ': ', ')+P.NUM[nums[i]];
  }
  return s+'.';
}
function faltaFilaLabel(nums,miss){
  return nums.map((x,i)=>i===miss?'?':String(x)).join(', ');
}
function faltaFilaEl(nums,miss){
  const box=el('div','faltaFila');box.dataset.miss=String(miss);
  box.setAttribute('role','img');box.setAttribute('aria-label',faltaFilaLabel(nums,miss));
  nums.forEach((x,i)=>{
    const c=el('span','faltaCard'+(i===miss?' faltaVazia':''));
    c.dataset.i=String(i);
    if(i===miss)c.textContent='?';else{c.dataset.n=String(x);c.textContent=String(x)}
    box.append(c)});
  return box;
}
/* ao acertar, o «?» passa a mostrar o número e a fila ganha o visto (como as cartas certas) */
function faltaOkFila(box,nums,miss){
  const n=nums[miss],c=box.querySelector('.faltaCard.faltaVazia');
  if(c){c.textContent=String(n);c.dataset.n=String(n);c.classList.add('ok')}
  box.classList.add('ok');
  box.setAttribute('aria-label',faltaFilaLabel(nums,-1));
}
function faltaDicaEl(a,b){
  const box=el('div','faltaDica');
  box.dataset.antes=String(a);box.dataset.depois=String(b);
  box.textContent=P.m.faltaDica(a,b);
  return box;
}
/* demonstração: sequência fixa por nível (o 5 mostra um salto de 2) */
const FALTA_DEMO=[
  {nums:[1,2,3,4,5],miss:2,no:[2,4]},
  {nums:[3,4,5,6,7],miss:2,no:[4,6]},
  {nums:[12,13,14,15,16],miss:2,no:[13,15]},
  {nums:[5,4,3,2,1],miss:2,no:[4,2]},
  {nums:[2,4,6,8,10],miss:2,no:[5,7]}
];

/* Os jogos. Cada round() desenha a ronda e define G.key (o que se treina) e G.prompt (o que a voz pede).
   As frases e as palavras vêm do idioma em uso (P). nv = número de níveis, igual nos dois idiomas.
   cor = [céu, colina da frente, colina de trás, acento] — cada jogo tinge a noite da sua cor. */
const GAMES={
letras:{icon:'j-letras',cor:['#1B2A4A','#15233C','#0C1526','#FFD479'],nv:4,
  round(gs,level){
    const m=P.m,W=P.W,ls=letras(),fora=x=>x!==L&&!(P.conf[L]||'').includes(x);
    const L=wpick(ls,gs.m,G.last);G.last=L;G.key=L;
    const alvo=pick(W[L]),ops=$('opcoes');
    if(level>=4&&G.round%2===0){
      lupa('<span class="emoji">'+alvo[1]+'</span>');
      let pool=ls.filter(fora);if(pool.length<2)pool=P.BANK.filter(fora);
      shuffle([L].concat(sample(pool,2))).forEach(x=>ops.append(card(letterHTML(x),x===L,x===L?m.lrOk(alvo[0],L):m.lrNo(x),x+x.toLowerCase()+' — '+m.lAria(x))));
      G.prompt=m.lrPrompt(alvo[0]);
    }else{
      lupa(letterHTML(L));
      const n=[2,3,4,4][level-1];
      const ds=sample(P.BANK.filter(fora),n-1).map(x=>({L:x,w:pick(W[x])}));
      shuffle([{L:L,w:alvo}].concat(ds)).forEach(o=>{const w=o.w[0];
        ops.append(card('<span class="emoji">'+o.w[1]+'</span><span class="palavra"><b>'+w[0]+'</b>'+w.slice(1)+'</span>',o.L===L,o.L===L?m.lOk(w,L):m.lNo(w,o.L),w))});
      const anc=pick(W[L].filter(w=>w!==alvo));
      G.prompt=level<=2?m.lAjuda(L,anc[0]):m.lSem(L);
    }
  }},
contar:{icon:'j-contar',cor:['#1C2E52','#152340','#0C1526','#FF9E64'],nv:3,
  round(gs,level){
    const m=P.m,lim=[[1,5],[1,10],[6,20]][level-1];
    const n=wpick(range(lim[0],lim[1]),gs.m,G.last);G.last=n;G.key=n;
    const o=pick(OBJ);
    $('cena').append(grupo(n,o,5,n));
    numCards(n,perto(n,1,lim[1],2),m.cOk(n,o),m.cNo);
    G.onWrong=resetCount;
    G.prompt=m.cPrompt(o);
  }},
numeros:{icon:'j-numeros',cor:['#16334A','#11283A','#0A1725','#2EC4B6'],nv:4,
  round(gs,level){
    const m=P.m,lim=[[1,5],[1,10],[1,10],[11,20]][level-1];
    const n=wpick(range(lim[0],lim[1]),gs.m,G.last);G.last=n;G.key=n;
    if(level===3){
      const o=pick(OBJ);lupa(numHTML(n));
      shuffle([n].concat(perto(n,1,10,2))).forEach(k=>$('opcoes').append(card(miniHTML(k,o),k===n,k===n?m.nqOk(n,o):m.nqNo(k,n,o),P.qt(k,o))));
      G.prompt=m.nqPrompt(n,o);
    }else{
      lupa('<span class="letra">?</span>');
      numCards(n,perto(n,lim[0],lim[1],level===1?2:3),m.nOk(n),x=>m.nNo(x,n));
      G.onOk=()=>{$('lente').innerHTML=numHTML(n)};
      G.prompt=m.nPrompt(n);
    }
  }},
somar:{icon:'j-somar',cor:['#2A2340','#211B33','#171226','#FF8A6B'],nv:3,
  round(gs,level){
    const m=P.m,lim=level===3?[6,10]:[2,5];
    const sum=wpick(range(lim[0],lim[1]),gs.m,G.last);G.last=sum;G.key=sum;
    const a=level===1?sum-1:1+Math.floor(Math.random()*(sum-1)),b=sum-a;
    const o=pick(OBJ);
    const box=el('div','soma'),mais=el('span','mais'),conta=el('div','conta');
    mais.textContent='+';conta.textContent=a+' + '+b+' = '+sum;
    box.append(grupo(a,o,Math.min(a,5),sum),mais,grupo(b,o,Math.min(b,5),sum),conta);$('cena').append(box);
    numCards(sum,perto(sum,1,10,2),m.bem+' '+m.sFim(a,b,sum),x=>m.sNo(x,o));
    G.onOk=()=>conta.classList.add('ver');
    G.onWrong=resetCount;
    G.prompt=m.sPrompt(a,b,o);
  }},
mais:{icon:'j-mais',cor:['#2B2640','#221D33','#171226','#8FD8FF'],nv:4,
  round(gs,level){
    const m=P.m,hi=[5,10,10,20][level-1];
    const n=wpick(range(level===1?3:1,hi),gs.m,G.last);G.last=n;G.key=n;
    const mais=level===1||n===hi||(n!==1&&Math.random()<.5);
    const k=mais?1+Math.floor(Math.random()*(level===1?n-2:n-1)):n+1+Math.floor(Math.random()*(hi-n));
    if(level>=3){
      lupa('<span class="letra">?</span>');
      shuffle([n,k]).forEach(x=>$('opcoes').append(card(numHTML(x),x===n,x===n?m.mnOk(n,k,mais):m.mnNo(x,mais),numLabel(x))));
      G.prompt=m.mnPrompt(mais);
    }else{
      const o=pick(OBJ);
      lupa('<span class="emoji">'+des(o)+'</span>');
      shuffle([n,k]).forEach(x=>$('opcoes').append(card(miniHTML(x,o),x===n,x===n?m.mgOk(n,k,o,mais):m.mgNo(x,o,mais),P.qt(x,o))));
      G.prompt=m.mgPrompt(o,mais);
    }
  }},
juntar:{icon:'j-juntar',cor:['#241F45','#1C1838','#131028','#C4A7FF'],nv:5,
  round(gs,level){
    const d=P.juntar(level,(list,kf)=>{const keys=list.map(kf),k=wpick(keys,gs.m,G.last);G.last=k;return list[keys.indexOf(k)]});
    G.key=d.key;
    const box=el('div','pilha'),em=el('span','emoji');em.textContent=d.emoji;box.append(em);$('cena').append(box);
    pecas(box,d);G.prompt=d.prompt;
  }},
memoria:{icon:'j-memoria',cor:['#232B52','#1B2242','#101A2E','#C4A7FF'],nv:3,rondas:1,
  round(gs,level){
    const u=P.ui,npares=[4,6,8][level-1],itens=sample(P.MEM,npares);
    G.key='mem';G.mem={abertas:[],pares:0,total:npares,bloq:false};
    G.prompt=P.m.memPrompt;
    const ops=$('opcoes');ops.classList.add('memoria');
    /* dois de cada objeto, baralhados */
    shuffle(itens.concat(itens)).forEach(it=>{
      const emoji=it[0],nome=it[1];
      const b=el('button','carta memCarta');b.type='button';b.dataset.item=nome;
      b.innerHTML='<span class="costa" aria-hidden="true">★</span><span class="frente" aria-hidden="true">'+emoji+'</span>';
      b.setAttribute('aria-label',u.memBaixo);
      b.addEventListener('click',()=>viraMem(b,nome));
      ops.append(b)});
  }},
formas:{icon:'j-formas',cor:['#2B2740','#221F35','#171528','#FFD479'],nv:3,
  round(gs,level){
    const m=P.m,u=P.ui,F=P.FORM;
    /* nível 1: as três formas básicas; nível 2: juntam-se o retângulo e a estrela;
       nível 3: quatro opções, algumas rodadas e em tamanhos diferentes */
    const ativas=level===1?F.slice(0,3):F;
    const alvo=pick(ativas);
    G.key=alvo[0];
    const outras=sample(ativas.filter(x=>x[0]!==alvo[0]),level===3?3:2);
    shuffle([alvo].concat(outras)).forEach(s=>{
      const rot=level===3?pick([-32,-18,0,18,32]):0;
      const esc=level===3?pick([.62,.75,.88]):1;
      const b=card(formaSVG(s[0],s[3],rot,esc),s[0]===alvo[0],
        s[0]===alvo[0]?m.formasOk(alvo[2],alvo[1]):m.formasNo(s[2],s[1],alvo[2],alvo[1]),s[1]);
      b.dataset.forma=s[0];b.classList.add('formaCarta');
      $('opcoes').append(b)});
    /* que formas estão em jogo neste nível (útil para os testes e para depurar) */
    $('opcoes').dataset.formas=ativas.map(x=>x[0]).join(' ');
    G.prompt=level===3?m.formasPrompt(alvo[2],alvo[1])+' '+m.formasRodado:m.formasPrompt(alvo[2],alvo[1]);
  }},
palmas:{icon:'j-palmas',cor:['#1E3050','#162640','#0B1628','#FFD479'],nv:4,
  round(gs,level){
    const m=P.m,u=P.ui,bank=P.PAL,nSyl=w=>w.s.length,ops=$('opcoes');
    ops.classList.add('palmasOps');
    if(level>=4&&G.round%2===0){
      /* nível 4, ronda par: «Qual tem mais sílabas?» entre duas palavras */
      const a=pick(bank),b=pick(bank.filter(w=>nSyl(w)!==nSyl(a)));
      const mais=nSyl(a)>nSyl(b)?a:b;
      G.key=mais.p;G.last=mais.p;
      const ordem=shuffle([a,b]);
      ordem.forEach(w=>{
        const c=card('<span class="emoji" aria-hidden="true">'+w.e+'</span><span class="palavra-p">'+w.p+'</span>',w===mais,
          w===mais?m.palmasCmpOk(w,nSyl(w)):m.palmasCmpNo(w,nSyl(w)),w.p);
        c.classList.add('palmaOpt');c.dataset.palavra=w.p;c.dataset.silabas=String(nSyl(w));
        ops.append(c)});
      /* no fim, a divisão das duas palavras aparece ao lado das cartas */
      G.onOk=()=>{
        const box=el('div','palmasSplit');
        ordem.forEach(w=>{const p=el('p'),b=el('b');b.textContent=w.p;p.append(b);
          if(nSyl(w)>1){const s=el('span');s.textContent=w.s.join(' · ');p.append(s)}
          box.append(p)});
        $('cena').append(box);
      };
      G.prompt=m.palmasCmp(ordem[0].p,ordem[1].p);
    }else{
      /* ronda normal: imagem e palavra; quantas palmas tem? */
      const pool=level===1?bank.filter(w=>nSyl(w)<=2):level===2?bank.filter(w=>nSyl(w)===3):level===3?bank.filter(w=>nSyl(w)===4):bank;
      const keys=pool.map(w=>w.p),k=wpick(keys,gs.m,G.last);G.last=k;
      const w=pool[keys.indexOf(k)];G.key=k;
      const box=el('div','palmasPalavra');box.dataset.palavra=w.p;box.dataset.silabas=String(nSyl(w));
      box.innerHTML=palmasCartao(w);$('cena').append(box);
      shuffle(range(1,4)).forEach(n=>{
        const c=card(palmasHTML(n),n===nSyl(w),
          n===nSyl(w)?m.palmasOk(w,n):m.palmasNo(w),u.palma(n));
        c.classList.add('palmaNum');c.dataset.palmas=String(n);
        ops.append(c)});
      G.onOk=()=>{box.classList.add('ver');box.querySelector('.silabas').classList.add('ver')};
      G.prompt=m.palmasPrompt(w);
    }
  }},
comeca:{icon:'j-comeca',cor:['#1D2F4E','#15253E','#0B1628','#FFD479'],nv:3,
  round(gs,level){
    const m=P.m,pool=somPool(level),keys=pool.map(s=>s.l);
    const k=wpick(keys,gs.m,G.last);G.last=k;
    const alvo=pool[keys.indexOf(k)];G.key=k;
    /* o modelo («como em ...») nunca é uma das opções: a opção certa é outra palavra com o mesmo som */
    const modelo=pick(alvo.pal),alvoP=pick(alvo.pal.filter(w=>w!==modelo));
    const outras=sample(pool.filter(s=>s.l!==k),level===3?3:2);
    const itens=shuffle([{s:alvo,p:alvoP}].concat(outras.map(s=>({s,p:pick(s.pal)}))));
    const ops=$('opcoes');
    ops.dataset.som=alvo.l;ops.dataset.modelo=modelo[0];
    if(level>=2)lupa('<span class="letra">'+alvo.l+'</span>');
    itens.forEach(o=>{
      const ok=o.s===alvo,msg=ok?m.somOk(o.p[0],alvo.l):m.somNo(alvo.fala,modelo[0]);
      const b=card(somParte(o.p,o.s.l),ok,msg,o.p[0]);
      b.classList.add('somCarta');b.dataset.som=o.s.l;b.dataset.palavra=o.p[0];
      ops.append(b)});
    /* a opção errada fica desativada; a palavra dela aparece com a letra destacada */
    G.onWrong=()=>{document.querySelectorAll('#opcoes .somCarta.no').forEach(b=>{b.disabled=true})};
    const nomes=itens.map(o=>o.p[0]);
    G.prompt=level===1?m.somPrompt1(nomes,modelo[0]):m.somPrompt2(nomes,alvo.fala,modelo[0]);
  }},
rimar:{icon:'j-rimar',cor:['#223159','#1A2646','#101A30','#FF8A6B'],nv:3,
  round(gs,level){
    const m=P.m,pool=rimPool(level),keys=pool.map(r=>r.p);
    const k=wpick(keys,gs.m,G.last);G.last=k;
    const set=pool[keys.indexOf(k)];G.key=k;
    /* nível 2: os distratores começam pelo mesmo som da palavra-alvo (obriga a ouvir o fim) */
    const no=level===2?set.mesmo:set.no;
    const itens=shuffle([{p:set.ok,ok:true}].concat(no.map(p=>({p,ok:false}))));
    const nomes=itens.map(o=>o.p[0]);
    const box=el('div','rimasAlvo');
    box.dataset.palavra=set.p;box.dataset.final=set.fim;
    box.innerHTML=rimaCartao(set.p,set.e,set.fim,'palavra-p');
    $('cena').append(box);
    itens.forEach(o=>{
      const b=card(rimaCartao(o.p[0],o.p[1],set.fim,'palavra'),o.ok,
        o.ok?m.rimaOk(set.p,o.p[0],set.fim):m.rimaNo(set.p,nomes),o.p[0]);
      b.classList.add('rimaOpt');b.dataset.palavra=o.p[0];b.dataset.rima=o.ok?'1':'0';
      $('opcoes').append(b)});
    /* ao acertar, o par que rima aparece no palco com o final destacado nos dois */
    G.onOk=()=>{$('cena').append(rimaParEl(set))};
    /* a opção errada fica desativada; a voz repete as opções */
    G.onWrong=()=>{document.querySelectorAll('#opcoes .rimaOpt.no').forEach(b=>b.disabled=true)};
    G.prompt=m.rimaPrompt(set.p,nomes);
  }},
ler:{icon:'j-ler',cor:['#1F2E4E','#172540','#0C172A','#8FD8FF'],nv:4,
  round(gs,level){
    const m=P.m,u=P.ui,pool=lerPool(level),keys=pool.map(r=>r.ok);
    const k=wpick(keys,gs.m,G.last);G.last=k;
    const set=pool[keys.indexOf(k)];G.key=k;
    /* só a imagem grande no palco; as opções são palavras em minúsculas, sem imagem */
    const box=el('div','lerAlvo');box.dataset.palavra=set.ok;box.dataset.nivel=String(level);
    box.setAttribute('role','img');box.setAttribute('aria-label',u.lerImagem);
    box.innerHTML='<span class="emoji" aria-hidden="true">'+set.e+'</span>';
    $('cena').append(box);
    const ops=$('opcoes');ops.classList.add('lerOps');
    shuffle(set.ops.slice()).forEach(w=>{
      const b=card(lerLetras(w),w===set.ok,
        w===set.ok?m.lerOk(w):m.lerNo(lerLento(set)),w);
      b.classList.add('lerOpt');b.dataset.palavra=w;b.dataset.certo=w===set.ok?'1':'0';
      ops.append(b)});
    /* ao acertar, a dica sai e as letras acendem-se uma a uma (transição em app.css) */
    G.onOk=()=>{const d=$('cena').querySelector('.lerDica');if(d)d.remove()};
    /* ao errar, a opção fica desativada e aparece a leitura devagar com a 1.ª letra destacada */
    G.onWrong=()=>{document.querySelectorAll('#opcoes .lerOpt.no').forEach(b=>b.disabled=true);
      if(!$('cena').querySelector('.lerDica'))$('cena').append(lerDicaEl(set))};
    /* nos níveis 2–4 a voz não diz a palavra-alvo (daria a resposta); só lê a pergunta */
    G.prompt=level===1?m.lerPrompt1(set.ok):m.lerPrompt;
  }},
pontinhos:{icon:'j-pontinhos',cor:['#1E3050','#162640','#0B1628','#FFD479'],nv:4,
  round(gs,level){
    const m=P.m,lim=PONT_LIM[level-1],padrao=level>=4?'tenframe':'dado';
    const n=wpick(range(lim[0],lim[1]),gs.m,G.last);G.last=n;G.key=n;
    const grupos=pontGrupos(n,padrao);
    /* só o cartão com os pontos no palco; as opções são os números (com a voz a dizer o algarismo) */
    const box=el('div','pontosCartao');
    box.dataset.n=String(n);box.dataset.padrao=padrao;box.dataset.nivel=String(level);
    box.innerHTML=pontosHTML(n,padrao);$('cena').append(box);
    const ops=$('opcoes');ops.classList.add('pontosOps');
    shuffle([n].concat(perto(n,lim[0],lim[1],2))).forEach(x=>{
      const b=card(numHTML(x),x===n,
        x===n?m.pontOk(n,grupos):m.pontDica(n,grupos),numLabel(x));
      b.classList.add('pontosOpt');b.dataset.n=String(x);b.dataset.certo=x===n?'1':'0';
      ops.append(b)});
    /* ao acertar, os pontos acendem em grupos (transição com atraso por grupo, em app.css) */
    G.onOk=()=>{box.classList.add('ok');const d=$('cena').querySelector('.pontosDica');if(d)d.remove()};
    /* ao errar, a opção fica desativada e a divisão dos grupos fica à vista (5 + 2) */
    G.onWrong=()=>{document.querySelectorAll('#opcoes .pontosOpt.no').forEach(b=>b.disabled=true);
      if(grupos.length>1&&!$('cena').querySelector('.pontosDica'))$('cena').append(pontosDicaEl(n,grupos))};
    G.prompt=m.pontPrompt;
  }},
falta:{icon:'j-falta',cor:['#1F3157','#172643','#0B172B','#C4A7FF'],nv:5,
  round(gs,level){
    const m=P.m,banco=FALTA_BANCO[level-1],chaves=banco.map(faltaChave);
    const k=wpick(chaves,gs.m,G.last);G.last=k;G.key=k;
    const seq=banco[chaves.indexOf(k)],{nums,miss}=seq;
    const n=nums[miss],antes=nums[miss-1],depois=nums[miss+1];
    const box=faltaFilaEl(nums,miss);
    box.dataset.nivel=String(level);box.dataset.resposta=String(n);
    $('cena').append(box);
    const ops=$('opcoes');ops.classList.add('faltaOps');
    /* distratores próximos do número certo e dentro da sequência (nunca outro valor do espaço) */
    const lo=Math.min(...nums),hi=Math.max(...nums);
    shuffle([n].concat(perto(n,lo,hi,2))).forEach(x=>{
      const b=card(numHTML(x),x===n,
        x===n?m.faltaOk(n):m.faltaNo(faltaFrase(nums,miss),antes,depois),numLabel(x));
      b.classList.add('faltaOpt');b.dataset.n=String(x);b.dataset.certo=x===n?'1':'0';
      ops.append(b)});
    /* ao acertar, o «?» passa a mostrar o número; ao errar, fica a dica entre os dois vizinhos */
    G.onOk=()=>{faltaOkFila(box,nums,miss);const d=$('cena').querySelector('.faltaDica');if(d)d.remove()};
    G.onWrong=()=>{document.querySelectorAll('#opcoes .faltaOpt.no').forEach(b=>b.disabled=true);
      if(!$('cena').querySelector('.faltaDica'))$('cena').append(faltaDicaEl(antes,depois))};
    G.prompt=m.faltaPrompt(faltaFrase(nums,miss));
  }}
};
const meta=k=>P.jogos[k];
/* rondas de uma sessão: a memória joga-se num só tabuleiro, os outros jogos usam as rondas dos pais */
const rondasDe=k=>GAMES[k].rondas||S.rounds;

/* Estado guardado neste aparelho. Cada idioma tem o seu progresso (g = português, ge = inglês)
   e as suas letras em jogo; jogadores e rondas são comuns. */
const gs0=()=>({level:1,up:0,down:0,fixed:0,m:{}});
function fixP(p,i){
  if(typeof p.name!=='string'||/^(Jogador|Player|Criança|Child) [1-4]$/.test(p.name))p.name='';
  p.name=p.name.slice(0,NOME_MAX);p.av=AVD[p.av]?p.av:AVS[i%AVS.length];
  p.sexo=p.sexo==='f'?'f':'m';
  /* cada criança tem a sua faixa de idade (o estado antigo tinha uma só para todos) */
  p.faixa=FAIXAS.includes(p.faixa)?p.faixa:'5-6';
  /* histórico do duelo: só guarda o essencial, no máximo os últimos 10 */
  p.duelos=Array.isArray(p.duelos)
    ?p.duelos.filter(d=>d&&typeof d==='object'&&isFinite(d.pontos)).slice(-10).map(d=>(
      {t:+d.t||0,pontos:Math.max(0,Math.min(5,d.pontos|0)),rival:String(d.rival||'').slice(0,NOME_MAX),venceu:!!d.venceu}))
    :[];
  /* histórico do modo companhia: resultados dos jogos a 2–4, por jogador */
  p.companhia=Array.isArray(p.companhia)
    ?p.companhia.filter(d=>d&&typeof d==='object'&&isFinite(d.pontos)).slice(-10).map(d=>(
      {t:+d.t||0,jogo:GIDS.includes(d.jogo)?d.jogo:'letras',pontos:Math.max(0,Math.min(20,d.pontos|0)),max:Math.max(1,Math.min(20,d.max|0))||5,jogadores:Array.isArray(d.jogadores)?d.jogadores.slice(0,4).map(x=>String(x).slice(0,NOME_MAX)):[],venceu:!!d.venceu}))
    :[];
  if(!p.g){p.g={letras:{level:p.level||1,up:p.up||0,down:p.down||0,fixed:0,m:p.m||{}}};delete p.level;delete p.up;delete p.down;delete p.m}
  /* conta online: só um objeto com token e nome em texto; estado antigo ou estragado fica sem conta */
  if(p.online&&typeof p.online==='object'&&typeof p.online.token==='string'&&p.online.token&&typeof p.online.nome==='string'){
    p.online={token:p.online.token,nome:p.online.nome,avatar:typeof p.online.avatar==='string'?p.online.avatar:''};
  }else p.online=null;
  ['g','ge'].forEach(c=>{if(!p[c]||typeof p[c]!=='object')p[c]={};
    GIDS.forEach(k=>{if(!p[c][k])p[c][k]=gs0();const g=p[c][k],mx=GAMES[k].nv;
      g.level=Math.min(Math.max(1,g.level|0),mx);g.fixed=Math.min(Math.max(0,g.fixed|0),mx);g.up=g.up|0;g.down=g.down|0;g.m=g.m||{}})});
  return p;
}
const def=()=>({t:0,players:[fixP({},0),fixP({},1)],letters:PACKS.pt.letras0.slice(),lettersEn:PACKS.en.letras0.slice(),rounds:8,faixa:'5-6',audio:'lib',velocidade:'normal',mudo:false,lastGame:''});
/* valida e completa um estado lido do aparelho ou da conta; devolve null se não servir */
function limpa(r){try{
  if(r&&Array.isArray(r.players)&&r.players.length&&Array.isArray(r.letters)){
    r.letters=r.letters.filter(l=>PACKS.pt.W[l]);
    r.lettersEn=Array.isArray(r.lettersEn)?r.lettersEn.filter(l=>PACKS.en.W[l]):[];
    if(r.lettersEn.length<3)r.lettersEn=PACKS.en.letras0.slice();
    r.players=r.players.slice(0,4).map((p,i)=>{
      const tinha=!!p&&FAIXAS.includes(p.faixa);
      const q=fixP(p&&typeof p==='object'?p:{},i);
      /* estado antigo: a faixa era comum a todos os jogadores */
      if(!tinha)q.faixa=FAIXAS.includes(r.faixa)?r.faixa:'5-6';
      return q});
    r.rounds=[6,8,10].includes(r.rounds)?r.rounds:8;r.t=+r.t||1;
    r.faixa=FAIXAS.includes(r.faixa)?r.faixa:'5-6';
    r.audio=r.audio==='tts'?'tts':'lib';
    r.velocidade=r.velocidade==='devagar'?'devagar':'normal';
    r.mudo=r.mudo===true;
    r.lastGame=GIDS.includes(r.lastGame)?r.lastGame:'';
    if(r.letters.length>=3)return r}}catch(e){}
  return null}
function load(){let r=null;try{r=JSON.parse(localStorage.getItem(KEY))}catch(e){}return limpa(r)||def()}
function saveLocal(){try{localStorage.setItem(KEY,JSON.stringify(S))}catch(e){}}
/* cada alteração fica com a hora (t) e é guardada logo no aparelho */
function save(){S.t=Date.now();saveLocal();agendaEnvio()}
let S=load();
const GK=()=>LANG==='en'?'ge':'g';
const LK=()=>LANG==='en'?'lettersEn':'letters';
const gsDe=(p,k)=>p[GK()][k];
const letras=()=>S[LK()];
const nomeJ=i=>S.players[i].name||P.ui.crianca(i+1);
/* nomes por omissão ("Criança N") são femininos: «Vez da Criança 1», «A Criança 1 ganhou!» */
const sexJ=i=>(!S.players[i].name||S.players[i].sexo==='f')?'f':'m';

/* Voz */
const synth=('speechSynthesis' in window)?window.speechSynthesis:null;
function findVoice(){if(!synth)return;let vs=[];try{vs=synth.getVoices()||[]}catch(e){}
  const nl=(navigator.language||'').replace('_','-').toLowerCase();
  voice=null;
  /* em inglês, primeiro a variante do próprio aparelho (britânico, americano…) */
  if(LANG==='en'&&/^en/.test(nl))voice=vs.find(v=>(v.lang||'').replace('_','-').toLowerCase()===nl)||null;
  for(let i=0;!voice&&i<P.vozes.length;i++)voice=vs.find(v=>P.vozes[i].test(v.lang||''))||null;
  if(voice)$('semvoz').hidden=true}
if(synth){try{synth.addEventListener('voiceschanged',findVoice)}catch(e){}}
let avisoT=null;
function avisoVoz(){clearTimeout(avisoT);$('semvoz').hidden=true;avisoT=setTimeout(()=>{$('semvoz').hidden=!!voice},2500)}
/* Velocidade da fala (JGP-46): «devagar» atrasa o MP3 (playbackRate 0.8) e o TTS
   (0.85 × 0.8 = 0.68). «normal» mantém 1× e 0.85. A velocidade e o mudo vivem em S. */
const VEL_DEVAGAR=.8,VEL_TTS=.85;
const velocidadeAudio=()=>S.velocidade==='devagar'?VEL_DEVAGAR:1;
function fala(t){const u=new SpeechSynthesisUtterance(t);u.lang=(voice&&voice.lang)||P.fala;if(voice)u.voice=voice;u.rate=VEL_TTS*velocidadeAudio();return u}
/* Biblioteca de áudio gravada (gerada fora do jogo por tools/audio/gen_audio*.py):
   assets/audio/<idioma>/<sha1(frase)>.mp3 + manifest dividido por jogo (JGP-44):
   manifest.comum.json (frases fixas, voz dos pais e partilhadas — carrega no arranque) e
   manifest.<jogo>.json (só é pedido quando o jogo abre; ver tools/audio/split_manifest.py).
   JGP-47: cada idioma tem a sua biblioteca (assets/audio/pt/ e assets/audio/en/); o idioma
   ativo (LANG/P.id) escolhe a pasta. AUDIO junta as entradas dos manifests carregados desse
   idioma. Se a frase não existir no manifest, ou o áudio falhar, ou o modo for «voz do
   aparelho» (S.audio==='tts'), a fala volta ao TTS do aparelho (speechSynthesis). */
let AUDIO={},audioAtual=null;
const MANIFESTS={},MANIFEST_RAW={},MANIFEST_OK={},MANIFEST_TIMEOUT=800;
/* chave composta idioma|nome: o idioma muda sem recarregar (setLang) e os parciais de cada
   idioma ficam em cache separados; os já carregados não se repetem ao voltar atrás. */
const mkey=(nome,lang)=>(lang||LANG)+'|'+nome;
function loadManifest(nome){
  const k=mkey(nome);
  if(MANIFESTS[k])return MANIFESTS[k];
  const lang=LANG;
  const url='assets/audio/'+lang+'/manifest.'+nome+'.json';
  const p=(typeof fetch==='function'?fetch(url):Promise.reject())
    .then(r=>r&&r.ok?r.json():null)
    .then(m=>{if(m&&typeof m==='object'){MANIFEST_RAW[k]=m;if(lang===LANG)for(const h in m)if(typeof m[h]==='string')AUDIO[h]=m[h];MANIFEST_OK[k]=true;return true}return false})
    .catch(()=>false);
  MANIFESTS[k]=p;
  return p;
}
const manifestPronto=jogo=>!!MANIFEST_OK[mkey('comum')]&&(!jogo||!GIDS.includes(jogo)||!!MANIFEST_OK[mkey(jogo)]);
/* espera pelo manifest do jogo (e pelo comum) com timeout curto: resolve sempre, nunca rejeita.
   Sem isto a 1.ª frase de um jogo apanhava AUDIO ainda vazio e caía no TTS do aparelho. */
function manifestReady(jogo){
  const ps=[loadManifest('comum')];
  if(jogo&&GIDS.includes(jogo))ps.push(loadManifest(jogo));
  return Promise.race([
    Promise.all(ps).then(()=>true,()=>false),
    new Promise(res=>setTimeout(()=>res(false),MANIFEST_TIMEOUT))
  ]);
}
loadManifest('comum');
/* Mudar de idioma (setLang): troca a biblioteca ativa para a do novo idioma. Os manifests já
   carregados ficam em MANIFEST_RAW (chave idioma|nome); só se pede o comum se ainda não vier. */
function trocaIdiomaAudio(){
  pararPrefetch();pararAudio();
  AUDIO={};
  for(const k in MANIFEST_RAW){
    if(!k.startsWith(LANG+'|'))continue;
    const m=MANIFEST_RAW[k];
    for(const h in m)if(typeof m[h]==='string')AUDIO[h]=m[h];
  }
  if(!MANIFEST_OK[mkey('comum')])loadManifest('comum');
}
/* Prefetch do áudio do jogo (JGP-45): depois de o manifest do jogo chegar, pede os MP3
   em segundo plano (3 em paralelo, por ociosidade) para o service worker os guardar na
   cache persistente sabichao-audio — sem atraso na 1.ª vez e disponíveis offline.
   Não bloqueia o jogo nem o `min` de say(); falhas são ignoradas; para quando o jogo
   fecha ou se abre outro. Não prefetcha em ligações poupadas/2g. */
let PRE={tok:0,id:0};
function pararPrefetch(){
  PRE.tok++;
  try{if(PRE.id)cancelIdleCallback(PRE.id)}catch(e){}
  try{if(PRE.id)clearTimeout(PRE.id)}catch(e){}
  PRE.id=0;
}
function prefetchPermitido(){
  if(typeof fetch!=='function'||typeof caches==='undefined')return false;
  try{if(!/^https?:$/.test(location.protocol))return false}catch(e){return false}
  try{
    const c=navigator.connection;
    if(c&&(c.saveData===true||/^(slow-)?2g$/.test(c.effectiveType||'')))return false;
  }catch(e){}
  return true;
}
function prefetchJogo(jogo){
  if(!jogo||!GIDS.includes(jogo))return;
  pararPrefetch();
  if(!prefetchPermitido())return;
  const tok=PRE.tok;
  const depois=()=>{
    if(tok!==PRE.tok||!G||G.game!==jogo)return;
    const m=MANIFEST_RAW[mkey(jogo)];if(!m)return;
    const fila=[],vistos={};
    for(const h in m){
      const rel=m[h];
      if(typeof rel==='string'&&!vistos[rel]){vistos[rel]=1;fila.push(rel)}
    }
    let ativos=0;
    const ocioso=fn=>{
      if(tok!==PRE.tok)return;
      if(typeof requestIdleCallback==='function'){
        try{PRE.id=requestIdleCallback(fn,{timeout:1000});return}catch(e){}
      }
      PRE.id=setTimeout(fn,0);
    };
    const bomba=()=>{
      if(tok!==PRE.tok)return;
      while(ativos<3&&fila.length){
        const url=fila.shift();ativos++;
        let p;
        try{p=fetch(url)}catch(e){p=Promise.reject(e)}
        p.catch(()=>{}).then(()=>{ativos--;if(tok===PRE.tok)bomba()});
      }
    };
    ocioso(bomba);
  };
  const p=loadManifest(jogo);
  if(p&&typeof p.then==='function')p.then(depois,depois);else depois();
}
/* SHA-1 síncrono de texto→hex (crypto.subtle não existe em file:// no APK) */
function sha1Hex(str){
  try{
    const b=new TextEncoder().encode(str),len=b.length,total=(((len+9)+63)&~63);
    const buf=new Uint8Array(total);buf.set(b);buf[len]=0x80;
    const dv=new DataView(buf.buffer);dv.setUint32(total-8,len>>>29,false);dv.setUint32(total-4,(len*8)>>>0,false);
    let h0=0x67452301,h1=0xEFCDAB89,h2=0x98BADCFE,h3=0x10325476,h4=0xC3D2E1F0;
    const w=new Int32Array(80);
    for(let off=0;off<total;off+=64){
      for(let i=0;i<16;i++)w[i]=dv.getInt32(off+i*4,false);
      for(let i=16;i<80;i++){const x=w[i-3]^w[i-8]^w[i-14]^w[i-16];w[i]=(x<<1)|(x>>>31)}
      let a=h0,bb=h1,c=h2,d=h3,e=h4;
      for(let i=0;i<80;i++){
        let f,k;
        if(i<20){f=(bb&c)|(~bb&d);k=0x5A827999}
        else if(i<40){f=bb^c^d;k=0x6ED9EBA1}
        else if(i<60){f=(bb&c)|(bb&d)|(c&d);k=0x8F1BBCDC}
        else{f=bb^c^d;k=0xCA62C1D6}
        const t=(((a<<5)|(a>>>27))|0)+f+e+k+w[i];
        e=d;d=c;c=(bb<<30)|(bb>>>2);bb=a;a=t;
      }
      h0=(h0+a)|0;h1=(h1+bb)|0;h2=(h2+c)|0;h3=(h3+d)|0;h4=(h4+e)|0;
    }
    return [h0,h1,h2,h3,h4].map(x=>(x>>>0).toString(16).padStart(8,'0')).join('');
  }catch(e){return ''}
}
/* para a fala em curso (TTS e áudio gravado) — nunca duas vozes ao mesmo tempo */
let sayId=0;
function pararAudio(){const a=audioAtual;audioAtual=null;if(!a)return;
  a.onended=a.onerror=a.onloadedmetadata=null;try{a.pause()}catch(e){}}
function pararVoz(){sayId++;try{synth&&synth.cancel()}catch(e){}pararAudio()}
function audioDaFrase(t){
  if(S.audio==='tts')return '';
  const h=sha1Hex(t);return (h&&AUDIO&&typeof AUDIO[h]==='string')?AUDIO[h]:'';
}
function say(msg,min){
  min=min||900;
  const show=msg.replace(/\[([^|\]]*)\|([^\]]*)\]/g,'$1').replace(/\{(\w)\}/g,'$1');
  const speak=msg.replace(/\[([^|\]]*)\|([^\]]*)\]/g,'$2').replace(/\{(\w)\}/g,(_,l)=>nome(l));
  $('legenda').textContent=show;$('demoLegenda').textContent=show;
  /* uma única região aria-live anuncia a pergunta e os resultados (também nos ecrãs sem legenda à vista) */
  $('vivo').textContent=show;
  const id=++sayId,t0=Date.now();
  const jogo=G&&G.game?G.game:null;
  return new Promise(res=>{
    let done=false,to=null,seg=null;
    const fin=()=>{if(done)return;done=true;clearTimeout(to);clearTimeout(seg);setTimeout(res,Math.max(0,min-(Date.now()-t0)))};
    to=setTimeout(fin,(min<900?700:1500)+speak.length*85);
    try{synth&&synth.cancel()}catch(e){}
    pararAudio();
    /* mudo (JGP-46): mantém a legenda e a região aria-live, mas não toca nada; resolve no min */
    if(S.mudo){fin();return}
    const tts=()=>{if(done||id!==sayId||!synth)return;
      try{const u=fala(speak);
        u.onend=()=>{if(id===sayId)fin()};u.onerror=()=>{if(id===sayId)fin()};synth.speak(u)}catch(e){}};
    /* espera pelo manifest do jogo (timeout curto) antes de escolher biblioteca vs TTS;
       com os manifests já em memória, arranca no mesmo tick (comportamento anterior) */
    const arranca=()=>{
      if(done||id!==sayId)return;
      const url=audioDaFrase(speak);
      if(url){
        try{
          const a=new Audio(url);audioAtual=a;
          const vel=velocidadeAudio();
          try{a.playbackRate=vel}catch(e){}
          const solta=()=>{if(audioAtual===a)audioAtual=null};
          a.onended=()=>{solta();if(id===sayId)fin()};
          a.onerror=()=>{solta();if(id===sayId)tts()};
          a.onloadedmetadata=()=>{/* timeout de segurança = duração (já com a velocidade) + 1 s */
            clearTimeout(to);
            const d=(isFinite(a.duration)&&a.duration>0)?a.duration:speak.length*.09+1;
            seg=setTimeout(()=>{if(id===sayId){solta();fin()}},d/vel*1000+1000);
          };
          const p=a.play();
          if(p&&p.then)p.then(null,()=>{solta();if(id===sayId)tts()});
          return;
        }catch(e){}
      }
      tts();
    };
    if(manifestPronto(jogo))arranca();else manifestReady(jogo).then(arranca);
  });
}
/* diz um texto sem mexer na legenda do jogo (para o teste de voz dos pais) */
function falar(t){
  sayId++;try{synth&&synth.cancel()}catch(e){}pararAudio();
  if(S.mudo)return;
  const url=audioDaFrase(t);
  if(url){
    try{
      const a=new Audio(url);audioAtual=a;
      try{a.playbackRate=velocidadeAudio()}catch(e){}
      let caiu=false;
      const solta=()=>{if(audioAtual===a)audioAtual=null};
      const tts=()=>{if(caiu)return;caiu=true;solta();if(!synth)return;try{synth.speak(fala(t))}catch(e){}};
      a.onended=()=>{if(audioAtual===a)audioAtual=null;caiu=true};
      a.onerror=tts;
      const p=a.play();if(p&&p.catch)p.catch(tts);
      return;
    }catch(e){}
  }
  if(!synth)return;try{synth.speak(fala(t))}catch(e){}
}
function quiet(){pararVoz()}

/* Modais (demonstração, nível, pais): prendem o foco enquanto estão abertos, fecham com Escape
   e devolvem o foco ao botão que os abriu. O resto da página fica inerte. */
const FOCO='a[href],button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])';
let TRAP=null;
function focaveis(box){return Array.from(box.querySelectorAll(FOCO)).filter(e=>e.getClientRects().length>0)}
function abrirModal(box,origem){
  TRAP={box,origem:origem||document.activeElement};
  if($('principal'))$('principal').inert=true;
  const f=focaveis(box);(f[0]||box).focus();
}
function fecharModal(box,devolverFoco){
  if(!TRAP||TRAP.box!==box)return;
  const o=TRAP.origem;TRAP=null;
  if($('principal'))$('principal').inert=false;
  if(devolverFoco!==false&&o&&o.focus&&document.contains(o))o.focus();
}
document.addEventListener('keydown',e=>{
  if(!TRAP)return;
  if(e.key==='Escape'||e.key==='Esc'){
    e.preventDefault();
    if(TRAP.box===$('demo'))closeDemo();
    else if(TRAP.box===$('nivelPainel'))closeNivel(false);
    else if(TRAP.box===$('conta'))fecharPorta();
    else if(TRAP.box===$('dlgCriar'))fecharDlg('criar');
    else if(TRAP.box===$('dlgEntrar'))fecharDlg('entrar');
    else if(TRAP.box===$('pais'))fecharPais();
    return;
  }
  if(e.key!=='Tab')return;
  const f=focaveis(TRAP.box),a=document.activeElement;
  if(!f.length){e.preventDefault();return}
  const primeiro=f[0],ultimo=f[f.length-1];
  if(!TRAP.box.contains(a)){e.preventDefault();(e.shiftKey?ultimo:primeiro).focus();return}
  if(e.shiftKey&&a===primeiro){e.preventDefault();ultimo.focus()}
  else if(!e.shiftKey&&a===ultimo){e.preventDefault();primeiro.focus()}
});

/* Ecrãs */
let G=null,TOK=0,CUR=0,PEND=null,DT=0,IDLE=null,VSEL=null,QUEM=null,REPLAY=null;
/* Se a criança ficar parada, o botão de ouvir chama a atenção */
function disarm(){clearTimeout(IDLE);$('repetir').classList.remove('chama')}
function arm(){disarm();if(G&&!G.locked&&$('demo').hidden)IDLE=setTimeout(()=>$('repetir').classList.add('chama'),12000)}
function show(id){DT++;
  if(!$('demo').hidden){$('demo').hidden=true;fecharModal($('demo'),false)}
  if(!$('nivelPainel').hidden){$('nivelPainel').hidden=true;fecharModal($('nivelPainel'),false)}
  if(!$('conta').hidden){$('conta').hidden=true;fecharModal($('conta'),false)}
  if(!$('dlgCriar').hidden){$('dlgCriar').hidden=true;fecharModal($('dlgCriar'),false)}
  if(!$('dlgEntrar').hidden){$('dlgEntrar').hidden=true;fecharModal($('dlgEntrar'),false)}
  disarm();FP=[];BIG=null;['inicio','modo','companhia','escolha','menu','jogo','fim','onboarding','dueloFim','ranking'].forEach(x=>$(x).hidden=x!==id);
  /* no questionário a lua decorativa esconderia o título */
  document.body.classList.toggle('em-onb',id==='onboarding');}
function gameCard(k,tag){const d=GAMES[k],t=meta(k),b=el(tag,'jogador');
  /* a cor do jogo pinta a barra do cartão */
  b.style.setProperty('--a',d.cor[3]);b.dataset.jogo=k;
  const a=el('span','av');a.innerHTML=des(d.icon);const n=el('span');n.textContent=t.nome;
  b.append(a,n);return b}
function renderHome(){
  const box=$('entrada');box.innerHTML='';
  GIDS.forEach(k=>{const b=gameCard(k,'a');b.href='#'+k;
    b.addEventListener('click',e=>{e.preventDefault();openModo(k)});box.append(b)});
}
/* Ecrã de modo: escolher o jogo leva primeiro a «Quem vai jogar?» (sozinho ou com companhia) */
function openModo(k,silent){
  if(!GIDS.includes(k))k='letras';
  pararPrefetch();quiet();G=null;TOK++;PEND=k;
  S.lastGame=k;save();
  tema(k);setHash(k);
  $('modoJogo').textContent=meta(k).nome;
  show('modo');
  try{$('modoSozinho').focus({preventScroll:true})}catch(e){}
  if(!silent)say(P.ui.modoH);
}
/* Escolha de quem joga no modo companhia (2 a 4 jogadores) */
function openQuem(aviso){
  quiet();
  const k=PEND||S.lastGame||'letras';
  QUEM={jogo:k,sel:new Set(S.players.map((_,i)=>i))};
  $('compH').textContent=P.ui.compH;
  renderQuem();
  show('companhia');
  say(P.ui.compH+'. '+(aviso||P.ui.compSub));
  try{($('quemComecar').disabled?$('quemAdd'):$('quemComecar')).focus({preventScroll:true})}catch(e){}
}
function renderQuem(){
  const box=$('quemLista');box.innerHTML='';
  S.players.forEach((p,i)=>{
    const on=QUEM.sel.has(i);
    const b=el('button','jogador quemJogador');b.type='button';b.dataset.jogador=String(i);
    b.setAttribute('aria-pressed',String(on));if(on)b.classList.add('sel');
    const a=el('span','av');a.innerHTML=avHTML(p.av);a.setAttribute('aria-hidden','true');
    const n=el('span');n.textContent=nomeJ(i);
    const m=el('span','quemMar');m.setAttribute('aria-hidden','true');m.textContent=on?'✓':'';
    b.append(a,n,m);
    b.addEventListener('click',()=>toggleQuem(i));
    box.append(b)});
  $('quemComecar').disabled=QUEM.sel.size<2;
  $('quemAdd').hidden=S.players.length>=4;
}
/* menos de 4 crianças: acrescenta uma com os valores por omissão e deixa-a escolhida */
function addCriancaQuem(){
  if(!QUEM||S.players.length>=4)return;
  const i=S.players.length;
  S.players.push(fixP({},i));save();
  if(QUEM.sel.size<4)QUEM.sel.add(i);
  renderQuem();
  const b=$('quemLista').querySelector('[data-jogador="'+i+'"]');
  if(b)b.focus({preventScroll:true});
  $('vivo').textContent=P.ui.compSel(QUEM.sel.size);
}
$('quemAdd').addEventListener('click',addCriancaQuem);
function toggleQuem(i){
  if(!QUEM)return;
  if(QUEM.sel.has(i)){
    if(QUEM.sel.size<=2){$('vivo').textContent=P.ui.compMin;return}
    QUEM.sel.delete(i);
  }else{
    if(QUEM.sel.size>=4){$('vivo').textContent=P.ui.compMax;return}
    QUEM.sel.add(i);
  }
  renderQuem();
  const b=$('quemLista').querySelector('[data-jogador="'+i+'"]');
  if(b)b.focus({preventScroll:true});
  $('vivo').textContent=P.ui.compSel(QUEM.sel.size);
}
$('modoSozinho').addEventListener('click',()=>chooseGame(PEND||S.lastGame||'letras'));
$('modoCompanhia').addEventListener('click',()=>{
  openQuem(S.players.length<2?P.ui.duelFaltam:'');
});
$('modoVoltar').addEventListener('click',goHome);
$('quemVoltar').addEventListener('click',()=>openQuemVoltar());
function openQuemVoltar(){
  const k=(QUEM&&QUEM.jogo)||PEND||S.lastGame||'letras';
  QUEM=null;openModo(k);
}
$('quemComecar').addEventListener('click',()=>{
  if(!QUEM)return;
  const jog=Array.from(QUEM.sel).sort((a,b)=>a-b).slice(0,4);
  if(jog.length<2)return;
  const jogo=QUEM.jogo;
  QUEM=null;
  startCompanhia(jogo,jog);
});
/* Nome e lema vêm de APP_NAME/APP_TAGLINE: a marca muda-se num só sítio */
function aplicaMarca(){
  document.title=APP_NAME;
  const h=$('marcaNome');if(h)h.textContent=APP_NAME;
  document.querySelectorAll('meta[property="og:title"],meta[property="og:site_name"],meta[name="twitter:title"],meta[name="apple-mobile-web-app-title"],meta[name="author"]')
    .forEach(m=>m.setAttribute('content',APP_NAME));
}
/* Textos fixos do ecrã: cada elemento diz que texto quer (data-t) ou que nome acessível (data-ta) */
function setSync(){$('sync').textContent=P.ui.syncAparelho}
function aplicaTextos(){const u=P.ui;
  document.documentElement.lang=P.html;
  document.querySelectorAll('[data-t]').forEach(e=>{e.textContent=u[e.dataset.t]});
  document.querySelectorAll('[data-ta]').forEach(e=>e.setAttribute('aria-label',u[e.dataset.ta]));
  aplicarMudo();
  $('lingua').querySelectorAll('button[data-lang]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.lang===LANG)));
  $('lingua').setAttribute('aria-label',u.idiomaAria);
  $('apagar').textContent=u.apagar;$('apagar').dataset.c='';
  setSync();
  aplicaRanki();
}
/* Mudar de idioma: só no painel das definições. Troca palavras, letras, voz, textos e o progresso
   em uso, e redesenha o painel (que fica aberto) com o foco no botão escolhido. */
function setLang(l){
  LANG=l==='en'?'en':'pt';P=PACKS[LANG];PRON=loadPron();VSEL=null;
  trocaIdiomaAudio();
  try{localStorage.setItem(LKEY,LANG)}catch(e){}
  quiet();aplicaTextos();findVoice();avisoVoz();renderHome();
  if(!$('pais').hidden)renderPais('[data-lang="'+LANG+'"]');
}
$('lingua').querySelectorAll('button[data-lang]').forEach(b=>b.addEventListener('click',()=>{
  if(b.dataset.lang!==LANG)setLang(b.dataset.lang)}));
/* Cada jogo tem o seu endereço (#letras, #contar, #numeros, #somar…) */
function setHash(k){try{
  const h=location.hash.slice(1);
  if(h===k)return;
  if(k)location.hash=k;
  else history.replaceState(null,'',location.pathname+location.search);
}catch(e){}}
/* cada jogo tinge o céu, as colinas e o acento da sua cor */
function tema(k){const st=document.body.style,c=k&&GAMES[k]?GAMES[k].cor:null;
  ['--noite','--colina1','--colina2','--acento'].forEach((v,i)=>{if(c)st.setProperty(v,c[i]);else st.removeProperty(v)})}
function setQuem(){const q=$('quem');q.innerHTML=avHTML(S.players[CUR].av);q.append(nomeJ(CUR))}
function goHome(){pararPrefetch();quiet();G=null;PEND=null;QUEM=null;TOK++;tema(null);setHash('');renderHome();
  $('placarJogo').hidden=true;$('placarJogo').innerHTML='';$('estrelas').hidden=false;$('nivel').disabled=false;show('inicio')}
function chooseGame(k,silent){
  pararPrefetch();quiet();G=null;TOK++;PEND=k;S.lastGame=k;save();tema(k);setHash(k);
  if(GIDS.includes(k))loadManifest(k);
  if(S.players.length===1){CUR=0;return startGame(k)}
  const t=meta(k);$('escolhaJogo').textContent=t.nome;
  const box=$('jogadores');box.innerHTML='';
  S.players.forEach((p,i)=>{const b=el('button','jogador');b.type='button';
    const a=el('span','av');a.innerHTML=avHTML(p.av);const n=el('span');n.textContent=nomeJ(i);
    b.append(a,n);b.addEventListener('click',()=>{CUR=i;startGame(k)});box.append(b)});
  show('escolha');if(!silent)say(P.m.quem);
}
function route(first){const k=location.hash.slice(1);
  if(k==='ranking'){if($('ranking').hidden)openRanking(true);return}
  if(GIDS.includes(k)){if(!(G&&G.game===k)&&PEND!==k)chooseGame(k,true)}
  else if(k){if(!first&&$('inicio').hidden&&$('onboarding').hidden)goHome();else setHash('')}
  else if(!first&&$('inicio').hidden&&$('onboarding').hidden)goHome()}
function openMenu(pi){
  tema(null);
  quiet();G=null;TOK++;CUR=Math.min(pi,S.players.length-1);
  $('placarJogo').hidden=true;$('placarJogo').innerHTML='';$('estrelas').hidden=false;$('nivel').disabled=false;
  $('menuTitulo').textContent=P.m.menu(nomeJ(CUR));
  const box=$('jogos');box.innerHTML='';
  GIDS.forEach(k=>{const b=gameCard(k,'button');b.type='button';b.addEventListener('click',()=>startGame(k));box.append(b)});
  show('menu');say(P.m.menu(nomeJ(CUR)));
}

/* Celebração: estrelas e confetes desenhados por cima do jogo */
const CORES=['#ffc83a','#ff6a48','#2f8fd6','#35b56a','#8a6be0'];
const CALMO=!!(window.matchMedia&&window.matchMedia('(prefers-reduced-motion:reduce)').matches);
let FP=[],BIG=null,FRAF=0,FLAST=0;
function estrela(c,x,y,r,rot){c.save();c.translate(x,y);c.rotate(rot);c.beginPath();
  for(let i=0;i<10;i++){const a=i*Math.PI/5-Math.PI/2,q=i%2?r*.45:r;c.lineTo(Math.cos(a)*q,Math.sin(a)*q)}
  c.closePath();c.fill();c.restore()}
function festa(tier,origem){
  if(CALMO)return;
  const cv=$('festa');let ctx=null;try{ctx=cv.getContext('2d')}catch(e){}
  if(!ctx)return;
  const Wd=window.innerWidth,Ht=window.innerHeight,dpr=Math.min(2,window.devicePixelRatio||1),u=Math.min(Wd,Ht)/100;
  if(cv.width!==Math.round(Wd*dpr)||cv.height!==Math.round(Ht*dpr)){cv.width=Math.round(Wd*dpr);cv.height=Math.round(Ht*dpr)}
  const r=origem&&origem.getBoundingClientRect?origem.getBoundingClientRect():null;
  const ox=r?r.left+r.width/2:Wd/2,oy=r?r.top+r.height/2:Ht/2;
  const add=(x,y,vx,vy,fita,life)=>FP.push({x,y,vx,vy,fita,life,age:0,rot:Math.random()*6.28,vr:(Math.random()-.5)*10,
    size:(fita?1.6+Math.random()*1.4:2+Math.random()*2.4)*u,color:pick(CORES)});
  const salta=(n,v,life)=>{for(let i=0;i<n;i++){const a=Math.random()*6.283,s=v*(.4+Math.random()*.8)*u;
    add(ox,oy,Math.cos(a)*s,Math.sin(a)*s-v*.5*u,i%3===0,life)}};
  const chove=n=>{for(let i=0;i<n;i++)add(Math.random()*Wd,-Math.random()*Ht*.4,(Math.random()-.5)*18*u,(25+Math.random()*35)*u,true,2.6)};
  if(tier<=0)salta(6,40,.8);
  else if(tier===1)salta(14,55,1);
  else if(tier===2)salta(30,72,1.3);
  else if(tier===3){salta(34,78,1.4);chove(70)}
  else{salta(44,88,1.5);chove(130);BIG={age:0}}
  if(!FRAF){FLAST=performance.now();FRAF=requestAnimationFrame(quadro)}
}
function quadro(t){
  const cv=$('festa'),ctx=cv.getContext('2d'),Wd=window.innerWidth,Ht=window.innerHeight,u=Math.min(Wd,Ht)/100;
  const dt=Math.min(.05,(t-FLAST)/1000);FLAST=t;
  ctx.setTransform(cv.width/Wd,0,0,cv.height/Ht,0,0);ctx.clearRect(0,0,Wd,Ht);
  FP=FP.filter(p=>p.age<p.life&&p.y<Ht+40);
  FP.forEach(p=>{p.age+=dt;p.vy+=90*u*dt*(p.fita?.35:1);p.x+=p.vx*dt;p.y+=p.vy*dt;p.rot+=p.vr*dt;
    ctx.globalAlpha=Math.max(0,Math.min(1,(p.life-p.age)/.3));ctx.fillStyle=p.color;
    if(p.fita){ctx.save();ctx.translate(p.x,p.y);ctx.rotate(p.rot);ctx.fillRect(-p.size/2,-p.size/4,p.size,p.size/2);ctx.restore()}
    else estrela(ctx,p.x,p.y,p.size,p.rot)});
  if(BIG){BIG.age+=dt;const k=BIG.age/1.5;
    if(k>=1)BIG=null;
    else{const s=Math.min(1,k*4),R=20*u*(.3+.7*(1-Math.pow(1-s,3))),rot=(1-s)*-.6;
      ctx.globalAlpha=k>.7?(1-k)/.3:1;
      ctx.fillStyle='#14302e';estrela(ctx,Wd/2,Ht*.42,R*1.1,rot);ctx.fillStyle='#ffc83a';estrela(ctx,Wd/2,Ht*.42,R,rot)}}
  ctx.globalAlpha=1;
  if(FP.length||BIG)FRAF=requestAnimationFrame(quadro);else{FRAF=0;ctx.clearRect(0,0,Wd,Ht)}
}

/* Motor comum das rondas */
const COMP_RONDAS=5;
const gsAtual=()=>gsDe(S.players[CUR],G.game);
function startGame(game){PEND=game;tema(game);setHash(game);
  loadManifest(game);
  G={game,mode:'solo',round:0,stars:[],last:null,tok:0,count:0,okCard:null};
  $('jogoTitulo').textContent=meta(game).nome;
  $('estrelas').hidden=false;$('nivel').disabled=false;
  $('placarJogo').hidden=true;$('placarJogo').innerHTML='';
  setQuem();show('jogo');prefetchJogo(game);nextRound()}
function resetRonda(){
  G.tries=0;G.locked=false;G.count=0;G.onOk=null;G.onWrong=null;G.okCard=null;
  G.fimTitulo=null;G.fimFala=null;G.tok=++TOK;
  $('cena').innerHTML='';$('opcoes').innerHTML='';
  $('opcoes').className='opcoes';delete $('opcoes').dataset.n;
  delete $('opcoes').dataset.som;delete $('opcoes').dataset.modelo;delete $('opcoes').dataset.formas;
}
function nextRound(){
  if(G.mode==='companhia')return nextRoundComp();
  const gs=gsAtual();
  if(G.round>=rondasDe(G.game))return endGame();
  G.round++;resetRonda();
  GAMES[G.game].round(gs,gs.fixed||gs.level);
  $('opcoes').dataset.n=$('opcoes').children.length;
  drawNivel();drawStars();say(G.prompt);arm();
}
/* ---- Modo companhia: rondas do jogo escolhido, 2 a 4 jogadores por turnos ----
   Não mexe nos níveis nem no progresso guardado de cada jogador. */
function drawPlacar(){
  const box=$('placarJogo');if(!box)return;
  if(!G||G.mode!=='companhia'){box.hidden=true;box.innerHTML='';return}
  box.hidden=false;box.innerHTML='';
  G.jog.forEach((pi,slot)=>{
    const s=el('span','placarItem'+(slot===G.turn?' agora':''));
    const a=el('span','av');a.innerHTML=avHTML(S.players[pi].av);
    const n=el('span','placarNome');n.textContent=nomeJ(pi);
    const p=el('b');p.textContent=G.pts[slot];
    s.append(a,n,p);box.append(s)});
}
function startCompanhia(game,jog){
  if(!jog||jog.length<2)return false;
  jog=jog.slice(0,4);quiet();TOK++;PEND=null;QUEM=null;
  S.lastGame=game;save();
  loadManifest(game);
  CUR=jog[0];tema(game);setHash(game);
  G={game,mode:'companhia',jog,turn:0,cnt:jog.map(()=>0),pts:jog.map(()=>0),round:0,stars:[],last:null,tok:0,count:0,okCard:null};
  $('jogoTitulo').textContent=meta(game).nome;
  $('estrelas').hidden=true;$('nivel').disabled=true;
  setQuem();drawNivel();drawPlacar();
  show('jogo');
  prefetchJogo(game);
  if(game==='memoria'){
    /* tabuleiro partilhado: nível mais baixo entre os jogadores, par = ponto e mantém a vez */
    const minL=Math.min(...jog.map(pi=>{const g=gsDe(S.players[pi],game);return g.fixed||g.level}));
    resetRonda();
    GAMES.memoria.round({level:minL,fixed:minL,m:{}},minL);
    $('opcoes').dataset.n=$('opcoes').children.length;
    G.prompt=P.m.vez(nomeJ(CUR),sexJ(CUR))+'. '+G.prompt;
    drawPlacar();say(G.prompt);arm();
    return true;
  }
  nextRoundComp();
  return true;
}
function nextRoundComp(){
  if(!G||G.mode!=='companhia'||G.game==='memoria')return;
  if(G.cnt.every(c=>c>=COMP_RONDAS))return fimCompanhia();
  let k=0;while(G.cnt[G.turn]>=COMP_RONDAS&&k++<G.jog.length)G.turn=(G.turn+1)%G.jog.length;
  G.round++;G.cnt[G.turn]++;CUR=G.jog[G.turn];
  resetRonda();
  const gs=gsAtual();
  GAMES[G.game].round(gs,gs.fixed||gs.level);
  $('opcoes').dataset.n=$('opcoes').children.length;
  setQuem();drawNivel();drawPlacar();
  G.prompt=P.m.vez(nomeJ(CUR),sexJ(CUR))+'. '+G.prompt;
  say(G.prompt);arm();
}
function proximaVez(){
  if(!G||G.mode!=='companhia'||G.game==='memoria')return;
  if(G.cnt.every(c=>c>=COMP_RONDAS))return fimCompanhia();
  G.turn=(G.turn+1)%G.jog.length;
  nextRoundComp();
}
/* errou: uma tentativa só — mostra a certa e passa a vez */
function perdeu(msg){
  if(!G||G.mode!=='companhia')return;
  const tok=G.tok;
  G.locked=true;disarm();
  if(G.okCard)G.okCard.classList.add('vista','ok');
  $('opcoes').querySelectorAll('button').forEach(b=>{b.disabled=true;b.setAttribute('aria-disabled','true')});
  say(msg).then(()=>{if(G&&G.tok===tok)proximaVez()});
}
function win(msg,origem){
  const tok=G.tok,first=G.tries===0,gs=gsAtual(),mx=GAMES[G.game].nv;
  /* à primeira, a festa cresce com o nível (1 a 4, o 4 é o nível mais alto do jogo); com erros, é discreta */
  festa(first?Math.round(1+3*((gs.fixed||gs.level)-1)/(mx-1)):0,origem);
  G.locked=true;disarm();
  if(G.mode==='companhia'){
    if(first)G.pts[G.turn]++;
    drawPlacar();
    if(G.onOk)G.onOk();
    say(msg).then(()=>{if(G&&G.tok===tok)proximaVez()});
    return;
  }
  score(first);G.stars.push(first);drawStars();
  if(G.onOk)G.onOk();
  say(msg).then(()=>{if(G&&G.tok===tok)nextRound()});
}
/* Indicador de nível e painel rápido para os pais */
function drawNivel(){
  const gs=gsAtual(),mx=GAMES[G.game].nv,L=gs.fixed||gs.level,b=$('nivel');
  b.innerHTML='';for(let i=1;i<=mx;i++){const d=el('i',i<=L?'on':'');b.append(d)}
  b.setAttribute('aria-label',G.mode==='companhia'?P.ui.nivelAtual(L,mx):P.ui.nivelAria(L,mx));
  b.classList.remove('mudou');if(G.lv&&G.lv!==L){void b.offsetWidth;b.classList.add('mudou')}
  G.lv=L;
}
function openNivel(){
  if(!G||G.locked||G.mode==='companhia'||!$('demo').hidden)return;
  quiet();disarm();
  const t=meta(G.game),gs=gsAtual(),L=gs.fixed||gs.level,box=$('nivelLista');
  $('nivelJogo').textContent=t.nome+' · '+nomeJ(CUR);
  box.innerHTML='';
  t.niveis.forEach((txt,j)=>{const b=el('button');b.type='button';b.setAttribute('aria-pressed',j+1===L);
    const n=el('b');n.textContent=j+1;const s=el('span');s.textContent=txt;b.append(n,s);
    b.addEventListener('click',()=>{if(gs.fixed)gs.fixed=j+1;else gs.level=j+1;gs.up=0;gs.down=0;save();closeNivel(j+1!==L)});
    box.append(b)});
  $('nivelModo').textContent=gs.fixed?P.ui.modoFixo:P.ui.modoAuto;
  $('nivelPainel').hidden=false;abrirModal($('nivelPainel'),$('nivel'));
}
function closeNivel(mudou){
  const aberto=!$('nivelPainel').hidden;
  $('nivelPainel').hidden=true;
  if(aberto)fecharModal($('nivelPainel'));
  if(!G)return;
  if(mudou){G.round--;G.last=null;nextRound()}else if(G.prompt){say(G.prompt);arm()}
}
function card(html,ok,msg,label){
  const b=el('button','carta');b.type='button';b.innerHTML=html;b.setAttribute('aria-label',label);
  if(ok&&G)G.okCard=b;
  b.addEventListener('click',()=>{
    if(!G||G.locked||b.classList.contains('no'))return;
    b.classList.add('vista');
    if(ok){b.classList.add('ok');win(msg,b)}
    else{G.tries++;b.classList.add('no');if(G.onWrong)G.onWrong();
      if(G.mode==='companhia')perdeu(msg);else{say(msg);arm()}}
  });
  return b;
}
function score(first){
  const gs=gsAtual(),mx=GAMES[G.game].nv,m=gs.m[G.key]||0;
  gs.m[G.key]=first?Math.min(5,m+1):Math.max(0,m-1);
  if(!gs.fixed){
    if(first){gs.up++;gs.down=0;if(gs.up>=3&&gs.level<mx){gs.level++;gs.up=0}}
    else{gs.down++;gs.up=0;if(gs.down>=2&&gs.level>1){gs.level--;gs.down=0}}
  }
  save();
}
function drawStars(){
  const box=$('estrelas');box.innerHTML='';
  for(let i=0;i<rondasDe(G.game);i++){const s=el('span');s.textContent='★';if(i<G.stars.length)s.className=G.stars[i]?'cheia':'meia';box.append(s)}
}
function endGame(){
  const n=G.stars.filter(Boolean).length;G.tok=++TOK;
  $('fimTitulo').textContent=G.fimTitulo||P.m.fimT(nomeJ(CUR));
  const pr=$('premio');pr.innerHTML='';
  G.stars.forEach(x=>{const s=el(x?'span':'i');s.textContent='★';pr.append(s)});
  $('trocar').hidden=S.players.length<2;show('fim');
  say(G.fimFala||P.m.fimS(nomeJ(CUR),n));
}
/* Ecrã final do modo companhia: ranking com todos os jogadores.
   Devolve o slot vencedor (ou -1 em caso de empate). */
function fimRanking(o){
  const jog=o.jog,pts=o.pts,maxP=Math.max(...pts);
  const tops=jog.map((_,s)=>s).filter(s=>pts[s]===maxP);
  const venc=tops.length===1?tops[0]:-1;
  const titulo=venc<0?P.m.dueloEmpate:P.m.dueloVenceu(nomeJ(jog[venc]),sexJ(jog[venc]));
  const box=$('dueloPlacarFim');box.innerHTML='';
  const ordem=jog.map((_,s)=>s).sort((a,b)=>pts[b]-pts[a]||a-b);
  ordem.forEach(s=>{
    const pi=jog[s];
    const c=el('div','placarLado'+(venc===s?' venceu':''));
    const a=el('span','av');a.innerHTML=avHTML(S.players[pi].av);
    const n=el('span','placarNome');n.textContent=nomeJ(pi);
    const p=el('span','placarPontos');p.textContent=pts[s]+'/'+o.max;
    c.append(a,n,p);
    if(venc===s){const m=el('span','medalha');m.textContent='🏆';m.setAttribute('aria-hidden','true');c.append(m)}
    box.append(c)});
  $('dueloFimTitulo').textContent=titulo;
  show('dueloFim');
  festa(venc<0?2:3,$('dueloFimTitulo'));
  say(titulo);
  try{$('dueloOutra').focus({preventScroll:true})}catch(e){}
  return venc;
}
function fimCompanhia(){
  if(!G)return;
  const game=G.game,jog=G.jog.slice(),pts=G.pts.slice();
  const max=game==='memoria'?(G.mem?G.mem.total:4):COMP_RONDAS;
  G.tok=++TOK;G.locked=true;disarm();
  REPLAY={tipo:'jogo',game,jog:jog.slice()};
  const venc=fimRanking({jog,pts,max});
  const t=Date.now(),nomes=jog.map(pi=>nomeJ(pi));
  jog.forEach((pi,slot)=>{const p=S.players[pi];
    p.companhia=(p.companhia||[]).concat({t,jogo:game,pontos:pts[slot],max,jogadores:nomes,venceu:venc===slot}).slice(-10)});
  save();
}
$('casa').addEventListener('click',()=>openMenu(CUR));
$('menuVoltar').addEventListener('click',goHome);
$('trocar').addEventListener('click',()=>chooseGame(G?G.game:PEND||'letras'));
$('escolhaVoltar').addEventListener('click',goHome);
$('outroJogo').addEventListener('click',()=>openMenu(CUR));
$('outra').addEventListener('click',()=>startGame(G?G.game:'letras'));
$('repetir').addEventListener('click',()=>{if(G&&!G.locked&&G.prompt){say(G.prompt);arm()}});

/* Demonstrações: mostram como se joga, até ao limite do nível atual */
const DEMOS={
async letras(level,step,cena){
  const m=P.m,W=P.W,ls=letras(),pool=ls.filter(l=>l!==G.key),L=pick(pool.length?pool:ls);
  const X=pick(P.BANK.filter(x=>x!==L&&!(P.conf[L]||'').includes(x)));
  const w1=pick(W[L]),w2=pick(W[X]);
  const ops=el('div','opcoes');ops.dataset.n=2;
  const mk=w=>{const c=el('div','carta');c.innerHTML='<span class="emoji">'+w[1]+'</span><span class="palavra"><b>'+w[0][0]+'</b>'+w[0].slice(1)+'</span>';ops.append(c);return c};
  const c2=mk(w2),c1=mk(w1);
  const lp=el('div');lp.innerHTML=lupaHTML(letterHTML(L));cena.append(lp.firstChild,ops);
  await step(m.dl1(L));
  c2.classList.add('vista','no');await step(m.dl2(w2[0],X));
  c1.classList.add('vista','ok');await step(m.dl3(w1[0],L));
  if(level>=4)await step(m.dl4);
},
async contar(level,step,cena){
  const m=P.m,N=[5,10,20][level-1],o=pick(OBJ);
  const g=grupo(N,o,5,N,true),num=el('div','total'),box=el('div','pilha');
  num.textContent=N;box.append(g,num);cena.append(box);
  await step(m.dc1(o));
  for(let i=1;i<=N;i++){g.children[i-1].classList.add('contado');await step(cap(P.NUM[i]),650)}
  num.classList.add('ver');await step(m.dc2(N,o));
},
async numeros(level,step,cena){
  const m=P.m,lim=[[1,5],[1,10],[1,10],[11,20]][level-1],o=pick(OBJ);
  const tira=el('div','tira'),box=el('div','pilha');
  range(lim[0],lim[1]).forEach(n=>{const s=el('span');s.textContent=n;tira.append(s)});box.append(tira);
  let g=null;
  if(level===3){g=grupo(10,o,5,10,true);Array.from(g.children).forEach(c=>c.style.visibility='hidden');box.append(g)}
  cena.append(box);
  await step(level===3?m.dn3:m.dn1(lim[0],lim[1]));
  for(let n=lim[0];n<=lim[1];n++){const c=tira.children[n-lim[0]];
    if(c.previousElementSibling)c.previousElementSibling.className='feito';c.className='ativo';
    if(g)g.children[n-1].style.visibility='';
    await step(cap(P.NUM[n]),650)}
  tira.lastElementChild.className='feito';
},
async somar(level,step,cena){
  const m=P.m,ab=[[4,1],[3,2],[6,4]][level-1],a=ab[0],b=ab[1],sum=a+b,o=pick(OBJ);
  const box=el('div','soma'),mais=el('span','mais'),conta=el('div','conta');
  mais.textContent='+';conta.textContent=a+' + '+b+' = '+sum;
  const ga=grupo(a,o,Math.min(a,5),sum,true),gb=grupo(b,o,Math.min(b,5),sum,true);
  mais.style.visibility=gb.style.visibility='hidden';
  box.append(ga,mais,gb,conta);cena.append(box);
  await step(m.ds1(a,o));
  mais.style.visibility=gb.style.visibility='';
  await step(m.ds2(b,o));
  await step(m.ds3(o));
  const all=Array.from(ga.children).concat(Array.from(gb.children));
  for(let i=0;i<sum;i++){all[i].classList.add('contado');await step(cap(P.NUM[i+1]),650)}
  conta.classList.add('ver');await step(m.sFim(a,b,sum));
},
async mais(level,step,cena){
  const m=P.m;
  if(level>=3){
    const hi=level===3?10:20,a=level===3?4:12,b=level===3?7:17,tira=el('div','tira');
    range(1,hi).forEach(n=>{const s=el('span','feito');s.textContent=n;tira.append(s)});cena.append(tira);
    await step(m.dm1(hi));
    tira.children[a-1].className='ativo';await step(m.dm2(a));
    tira.children[b-1].className='ativo';await step(m.dm3(b,a));
    await step(m.dm4(b,a));
  }else{
    const o=pick(OBJ),a=level===1?2:6,b=level===1?5:9,box=el('div','soma');
    const mk=n=>{const p=el('div','pilha'),t=el('div','total');t.textContent=n;p.append(grupo(n,o,5,10,true),t);box.append(p);return t};
    const ta=mk(a),tb=mk(b);cena.append(box);
    ta.classList.add('ver');await step(m.dg1(a,o));
    tb.classList.add('ver');await step(m.dg1(b,o));
    await step(m.dg2(b,a,o));
    if(level===2)await step(m.dg3(a,b,o));
  }
},
async juntar(level,step,cena){
  const d=P.juntar(level,list=>pick(list));
  const box=el('div','pilha'),em=el('span','emoji'),vagas=el('div','vagas'),ops=el('div','opcoes');
  em.textContent=d.emoji;d.alvo.forEach(()=>vagas.append(el('span','vaga')));box.append(em,vagas);
  const tiles=d.alvo.map(pc=>pecaEl('div',pc));
  shuffle(tiles).forEach(c=>ops.append(c));ops.dataset.n=tiles.length;cena.append(box,ops);
  await step(d.prompt);
  for(let i=0;i<d.alvo.length;i++){const pc=d.alvo[i],v=vagas.children[i];
    tiles[i].classList.add('usada');v.textContent=pc[0];v.classList.add('cheia');await step('['+pc[0]+'|'+pc[1]+']',650)}
  await step(d.fim);
},
async memoria(level,step,cena){
  const u=P.ui,itens=P.MEM.slice(0,2),tab=el('div','opcoes memoria');
  shuffle(itens.concat(itens)).forEach(it=>{
    const c=el('div','carta memCarta');c.dataset.item=it[1];
    c.innerHTML='<span class="costa" aria-hidden="true">★</span><span class="frente" aria-hidden="true">'+it[0]+'</span>';
    tab.append(c)});
  cena.append(tab);
  await step(P.m.memPrompt);
  /* as duas cartas iguais ficam à vista: é isso que se procura */
  Array.from(tab.children).filter(c=>c.dataset.item===itens[0][1]).forEach(c=>c.classList.add('vista'));
  await step(itens[0][1]);
  Array.from(tab.children).filter(c=>c.dataset.item===itens[0][1]).forEach(c=>c.classList.add('par'));
  await step(u.memPar);
},
async formas(level,step,cena){
  const m=P.m,F=level>=2?P.FORM:P.FORM.slice(0,3),alvo=F[0],outras=F.slice(1);
  const ops=el('div','opcoes');
  const mk=s=>{const c=el('div','carta formaCarta');c.innerHTML=formaSVG(s[0],s[3],0,1);return c};
  const cAlvo=mk(alvo),cOutras=outras.map(mk);
  shuffle([cAlvo].concat(cOutras)).forEach(c=>ops.append(c));
  ops.dataset.n=String(ops.children.length);
  ops.style.gridTemplateColumns='repeat('+ops.children.length+',minmax(0,1fr))';
  cena.append(ops);
  await step(m.formasPrompt(alvo[2],alvo[1]));
  cOutras[0].classList.add('vista','no');
  await step(m.formasNo(outras[0][2],outras[0][1],alvo[2],alvo[1]));
  cAlvo.classList.add('vista','ok');
  await step(m.formasOk(alvo[2],alvo[1]));
},
async palmas(level,step,cena){
  const m=P.m,palN=P.PALN;
  if(level>=4){
    /* nível 4: comparação «qual tem mais sílabas?» entre duas palavras */
    const a=pick(P.PAL),b=pick(P.PAL.filter(w=>w.s.length!==a.s.length));
    const mais=a.s.length>b.s.length?a:b,menos=mais===a?b:a;
    const ops=el('div','opcoes palmasOps');ops.dataset.n='2';
    const mk=w=>{const c=el('div','carta palmaOpt');c.dataset.palavra=w.p;
      c.innerHTML='<span class="emoji" aria-hidden="true">'+w.e+'</span><span class="palavra-p">'+w.p+'</span><span class="silabas">'+w.s.join(' · ')+'</span>';
      return c};
    const cartas=[a,b].map(mk);shuffle(cartas).forEach(c=>ops.append(c));
    cena.append(ops);
    const ordem=cartas.map(c=>c.dataset.palavra);
    await step(m.palmasCmp(ordem[0],ordem[1]));
    const cMais=cartas.find(c=>c.dataset.palavra===mais.p),cMenos=cartas.find(c=>c.dataset.palavra===menos.p);
    cMenos.classList.add('vista','no');
    await step(m.palmasCmpNo(menos,menos.s.length));
    cMais.classList.add('vista','ok');
    [cMais,cMenos].forEach(c=>c.querySelector('.silabas').classList.add('ver'));
    await step(m.palmasCmpOk(mais,mais.s.length));
    return;
  }
  /* ronda normal: a palavra aparece, batem-se as palmas uma a uma e mostra-se a divisão */
  const pool=level===1?P.PAL.filter(w=>w.s.length<=2):level===2?P.PAL.filter(w=>w.s.length===3):P.PAL.filter(w=>w.s.length===4);
  const w=pick(pool);
  const box=el('div','palmasPalavra');box.dataset.palavra=w.p;
  box.innerHTML=palmasCartao(w);
  const ops=el('div','opcoes palmasOps');ops.dataset.n='4';
  range(1,4).forEach(n=>{const c=el('div','carta palmaNum');c.dataset.palmas=String(n);
    c.innerHTML=palmasHTML(n);ops.append(c)});
  cena.append(box,ops);
  await step(m.palmasPrompt(w));
  const row=el('span','palmas');row.style.setProperty('--n',String(w.s.length));
  box.append(row);
  for(let i=0;i<w.s.length;i++){
    const h=el('span');h.setAttribute('aria-hidden','true');h.textContent='👏';row.append(h);
    await step(cap(palN[i+1]),650);
  }
  box.classList.add('ver');box.querySelector('.silabas').classList.add('ver');
  ops.children[w.s.length-1].classList.add('vista','ok');
  await step(m.palmasOk(w,w.s.length));
},
async comeca(level,step,cena){
  const m=P.m,pool=somPool(level);
  const alvo=pick(pool),modelo=pick(alvo.pal),alvoP=pick(alvo.pal.filter(w=>w!==modelo));
  const outras=sample(pool.filter(s=>s.l!==alvo.l),level===3?3:2);
  const itens=shuffle([{s:alvo,p:alvoP}].concat(outras.map(s=>({s,p:pick(s.pal)}))));
  const ops=el('div','opcoes');ops.dataset.n=String(itens.length);
  let cAlvo=null;const errados=[];
  itens.forEach(o=>{
    const c=el('div','carta somCarta');c.innerHTML=somParte(o.p,o.s.l);ops.append(c);
    if(o.s===alvo)cAlvo=c;else errados.push(c)});
  if(level>=2){const lp=el('div');lp.innerHTML=lupaHTML('<span class="letra">'+alvo.l+'</span>');cena.append(lp.firstChild)}
  cena.append(ops);
  const nomes=itens.map(o=>o.p[0]);
  await step(level===1?m.somPrompt1(nomes,modelo[0]):m.somPrompt2(nomes,alvo.fala,modelo[0]));
  errados[0].classList.add('vista','no');
  await step(m.somNo(alvo.fala,modelo[0]));
  cAlvo.classList.add('vista','ok');
  await step(m.somOk(alvoP[0],alvo.l));
},
async rimar(level,step,cena){
  const m=P.m,set=pick(rimPool(level));
  const no=level===2?set.mesmo:set.no;
  const itens=shuffle([{p:set.ok,ok:true}].concat(no.map(p=>({p,ok:false}))));
  const nomes=itens.map(o=>o.p[0]);
  const box=el('div','rimasAlvo');box.dataset.palavra=set.p;box.dataset.final=set.fim;
  box.innerHTML=rimaCartao(set.p,set.e,set.fim,'palavra-p');
  const ops=el('div','opcoes');ops.dataset.n='3';
  let cAlvo=null;const errados=[];
  itens.forEach(o=>{
    const c=el('div','carta rimaOpt');c.dataset.palavra=o.p[0];c.dataset.rima=o.ok?'1':'0';
    c.innerHTML=rimaCartao(o.p[0],o.p[1],set.fim,'palavra');
    if(o.ok)cAlvo=c;else errados.push(c);
    ops.append(c)});
  cena.append(box,ops);
  await step(m.rimaPrompt(set.p,nomes));
  errados[0].classList.add('vista','no');
  await step(m.rimaNo(set.p,nomes));
  cAlvo.classList.add('vista','ok');
  cena.append(rimaParEl(set));
  await step(m.rimaOk(set.p,set.ok[0],set.fim));
},
async ler(level,step,cena){
  const m=P.m,set=pick(lerPool(level)),ops=el('div','opcoes lerOps');
  ops.dataset.n=String(set.ops.length);
  const box=el('div','lerAlvo');box.dataset.palavra=set.ok;box.dataset.nivel=String(level);
  box.innerHTML='<span class="emoji" aria-hidden="true">'+set.e+'</span>';
  let cAlvo=null;const errados=[];
  shuffle(set.ops.slice()).forEach(w=>{
    const c=el('div','carta lerOpt');c.dataset.palavra=w;c.innerHTML=lerLetras(w);
    if(w===set.ok)cAlvo=c;else errados.push(c);
    ops.append(c)});
  cena.append(box,ops);
  await step(level===1?m.lerPrompt1(set.ok):m.lerPrompt);
  errados[0].classList.add('vista','no');
  cena.append(lerDicaEl(set));
  await step(m.lerNo(lerLento(set)));
  cAlvo.classList.add('vista','ok');
  await step(m.lerOk(set.ok));
},
async pontinhos(level,step,cena){
  const m=P.m,lim=PONT_LIM[level-1],padrao=level>=4?'tenframe':'dado';
  /* número fixo por nível: 3 (só um grupo), 4 e 6 (em dado) e 7 = cinco e dois (ten-frame) */
  const n=[3,4,6,7][level-1],grupos=pontGrupos(n,padrao);
  const box=el('div','pontosCartao');
  box.dataset.n=String(n);box.dataset.padrao=padrao;box.dataset.nivel=String(level);
  box.innerHTML=pontosHTML(n,padrao);
  const ops=el('div','opcoes pontosOps');ops.dataset.n='3';
  let cAlvo=null;const errados=[];
  shuffle([n].concat(perto(n,lim[0],lim[1],2))).forEach(x=>{
    const c=el('div','carta pontosOpt');c.dataset.n=String(x);c.dataset.certo=x===n?'1':'0';
    c.innerHTML=numHTML(x);
    if(x===n)cAlvo=c;else errados.push(c);
    ops.append(c)});
  cena.append(box,ops);
  await step(m.pontPrompt);
  errados[0].classList.add('vista','no');
  if(grupos.length>1)cena.append(pontosDicaEl(n,grupos));
  await step(m.pontDica(n,grupos));
  cAlvo.classList.add('vista','ok');
  const d=cena.querySelector('.pontosDica');if(d)d.remove();
  box.classList.add('ok');
  await step(m.pontOk(n,grupos));
},
async falta(level,step,cena){
  const m=P.m,{nums,miss}=FALTA_DEMO[level-1];
  const n=nums[miss],antes=nums[miss-1],depois=nums[miss+1];
  const fila=faltaFilaEl(nums,miss);fila.dataset.nivel=String(level);
  const ops=el('div','opcoes faltaOps');ops.dataset.n='3';
  let cAlvo=null;const errados=[];
  shuffle([n].concat(FALTA_DEMO[level-1].no)).forEach(x=>{
    const c=el('div','carta faltaOpt');c.dataset.n=String(x);c.dataset.certo=x===n?'1':'0';
    c.innerHTML=numHTML(x);
    if(x===n)cAlvo=c;else errados.push(c);
    ops.append(c)});
  cena.append(fila,ops);
  await step(m.faltaPrompt(faltaFrase(nums,miss)));
  errados[0].classList.add('vista','no');
  cena.append(faltaDicaEl(antes,depois));
  await step(m.faltaNo(faltaFrase(nums,miss),antes,depois));
  const dica=cena.querySelector('.faltaDica');if(dica)dica.remove();
  cAlvo.classList.add('vista','ok');
  faltaOkFila(fila,nums,miss);
  await step(m.faltaOk(n));
}
};
async function runDemo(){
  if(!G||G.locked)return;
  const t=++DT,cena=$('demoCena'),gs=gsAtual();
  disarm();cena.innerHTML='';$('demo').hidden=false;abrirModal($('demo'),$('ajuda'));
  const step=async(msg,min)=>{await say(msg,min);if(t!==DT)throw 0};
  try{await DEMOS[G.game](gs.fixed||gs.level,step,cena);await step(P.m.agora);closeDemo()}
  catch(e){if(e!==0)throw e}
}
function closeDemo(){DT++;quiet();$('demo').hidden=true;fecharModal($('demo'));if(G&&!G.locked&&G.prompt){say(G.prompt);arm()}}
$('ajuda').addEventListener('click',runDemo);
$('demoFechar').addEventListener('click',closeDemo);

/* ===== Onboarding =====
   Três perguntas na primeira utilização: quantas crianças, como se chamam e que idades têm.
   Sem contas e sem servidor — fica tudo no localStorage deste aparelho. */
let ONB=null,ONBST=1,ONBD=null;
function lerOnb(){try{return localStorage.getItem(ONBKEY)==='1'}catch(e){return false}}
function marcaOnb(){ONB=true;try{localStorage.setItem(ONBKEY,'1')}catch(e){}}
/* um passo do questionário: cartão com um rádio por baixo (o rótulo é o cartão todo) */
function onbOpcao(nome,valor,texto,sel,aoEscolher){
  const lab=el('label','onbOpcao'+(sel?' sel':''));lab.dataset.v=String(valor);
  const inp=el('input');inp.type='radio';inp.name=nome;inp.value=String(valor);inp.checked=sel;
  const sp=el('span');sp.textContent=texto;
  lab.append(inp,sp);
  inp.addEventListener('change',()=>{
    Array.from(lab.parentNode.children).forEach(x=>x.classList.toggle('sel',x===lab));
    if(aoEscolher)aoEscolher(valor)});
  return lab;
}
/* menino/menina: só o artigo da voz depende disto ("O Xavier ganhou!" / "A Maria ganhou!") */
function onbSexo(i){
  const u=P.ui,box=el('div','seg onbSexo');
  box.setAttribute('role','group');box.setAttribute('aria-label',u.sexoAria(i+1));
  [['m',u.sexoM],['f',u.sexoF]].forEach(([v,t])=>{
    const b=el('button');b.type='button';b.dataset.sexo=v;
    b.setAttribute('aria-pressed',ONBD.sexos[i]===v);b.textContent=t;
    b.addEventListener('click',()=>{
      ONBD.sexos[i]=v;
      Array.from(box.children).forEach(x=>x.setAttribute('aria-pressed',x===b))});
    box.append(b)});
  return box;
}
function faixaTexto(f){return f==='3-4'?P.ui.onbIdade1:f==='5-6'?P.ui.onbIdade2:P.ui.onbIdade3}
function renderOnb(passo){
  ONBST=passo;
  const u=P.ui,corpo=$('onbCorpo');
  if(!ONBD)ONBD={n:2,nomes:['','','',''],sexos:['m','m','m','m'],faixas:['5-6','5-6','5-6','5-6']};
  corpo.innerHTML='';
  $('onbPasso').textContent=u.onbPasso(passo,3);
  $('onbVoltar').hidden=passo===1;
  $('onbSeguir').textContent=passo===3?u.onbComecar:u.onbSeguir;
  const fs=el('fieldset','onbGrupo'),lg=el('legend');
  const grupo=el('div','onbOpcoes'),dica=el('p','onbDica');
  let anuncio='';
  if(passo===1){
    lg.textContent=u.onbQtdH;
    [[1,u.onbQtd1],[2,u.onbQtd2],[3,u.onbQtd3],[4,u.onbQtd4]].forEach(([v,t])=>grupo.append(
      onbOpcao('onbN',v,t,ONBD.n===v,val=>{ONBD.n=val})));
    fs.append(lg,grupo);anuncio=u.onbQtdH;
  }else if(passo===2){
    lg.textContent=u.onbNomesH;fs.append(lg);
    for(let i=0;i<ONBD.n;i++){
      const linha=el('div','onbPessoa');
      const lab=el('label','onbCampo');lab.htmlFor='onbNome'+i;
      const sp=el('span');sp.textContent=u.onbNomeRot(i+1);
      const inp=el('input');inp.id='onbNome'+i;inp.type='text';inp.maxLength=NOME_MAX;
      inp.value=ONBD.nomes[i]||'';inp.placeholder=u.crianca(i+1);
      inp.setAttribute('autocomplete','off');inp.setAttribute('spellcheck','false');
      inp.addEventListener('input',()=>{ONBD.nomes[i]=inp.value});
      lab.append(sp,inp);linha.append(lab,onbSexo(i));fs.append(linha);
    }
    dica.textContent=u.onbNomeDica;fs.append(dica);anuncio=u.onbNomesH;
  }else{
    /* uma idade por criança: com dois irmãos, um pode ter 4 anos e o outro 7 */
    lg.textContent=ONBD.n===1?u.onbIdadeH1:u.onbIdadeH;
    fs.append(lg);
    for(let i=0;i<ONBD.n;i++){
      const nome=String(ONBD.nomes[i]||'').trim()||u.crianca(i+1);
      const bloco=el('div','onbIdade');
      if(ONBD.n>1){const quem=el('p','onbIdadeQuem');quem.textContent=nome;bloco.append(quem)}
      const opcoes=el('div','onbOpcoes onbIdades');
      opcoes.setAttribute('role','group');opcoes.setAttribute('aria-label',u.onbIdadeDe(nome));
      FAIXAS.forEach(f=>opcoes.append(
        onbOpcao('onbIdade'+i,f,faixaTexto(f),(ONBD.faixas[i]||'5-6')===f,val=>{ONBD.faixas[i]=val})));
      bloco.append(opcoes);fs.append(bloco);
    }
    dica.textContent=u.onbIdadeP;fs.append(dica);anuncio=lg.textContent;
  }
  corpo.append(fs);
  /* foco gerido: o controlo já escolhido (ou o primeiro) recebe o foco, sem rolar a página */
  const primeiro=corpo.querySelector('input:checked')||corpo.querySelector('input');
  if(primeiro){try{primeiro.focus({preventScroll:true})}catch(e){}}
  /* o aria-live (#vivo) e a voz anunciam o passo */
  say(u.onbAnuncio(passo,3,anuncio));
}
function abrirOnb(){
  ONBD={n:Math.min(4,Math.max(1,S.players.length)),
    nomes:S.players.map(p=>p.name||''),
    sexos:S.players.map(p=>p.sexo||'m'),
    faixas:S.players.map(p=>FAIXAS.includes(p.faixa)?p.faixa:(S.faixa||'5-6'))};
  quiet();pararPrefetch();G=null;PEND=null;TOK++;tema(null);setHash('');
  show('onboarding');renderOnb(1);
}
function onbPasso(){if(ONBST<3)return renderOnb(ONBST+1);aplicarOnb(ONBD)}
/* aplica as respostas ao estado guardado: jogadores, nomes e faixa de idade */
function aplicarOnb(d){
  const n=Math.max(1,Math.min(4,d.n|0));
  while(S.players.length<n)S.players.push(fixP({},S.players.length));
  if(S.players.length>n)S.players=S.players.slice(0,n);
  S.players.forEach((p,i)=>{
    const bruto=String(d.nomes[i]||'').trim().slice(0,NOME_MAX);
    /* deixar o nome pré-preenchido é o mesmo que não escolher nome nenhum */
    p.name=bruto===P.ui.crianca(i+1)?'':bruto;
    p.sexo=(d.sexos&&d.sexos[i])==='f'?'f':'m';
    p.faixa=FAIXAS.includes(d.faixas&&d.faixas[i])?d.faixas[i]:'5-6';
  });
  S.faixa=S.players[0].faixa;
  aplicaFaixa();
  CUR=0;save();marcaOnb();
  renderHome();show('inicio');
  const alvo=$('entrada')&&$('entrada').firstElementChild;
  if(alvo&&alvo.focus){try{alvo.focus({preventScroll:true})}catch(e){}}
  say(P.ui.onbPronto);
}
/* a idade de cada criança dá o seu ponto de partida; o nível continua a subir e a descer sozinho */
function aplicaFaixa(so){
  S.players.forEach((p,i)=>{
    if(so!=null&&i!==so)return;
    const lv=NIVEL_FAIXA[p.faixa]||2;
    ['g','ge'].forEach(c=>{
      if(!p[c])return;
      GIDS.forEach(k=>{const g=p[c][k];if(!g)return;
        g.level=Math.min(lv,GAMES[k].nv);g.up=0;g.down=0})});
  });
}
$('onbForm').addEventListener('submit',e=>{e.preventDefault();onbPasso()});
$('onbVoltar').addEventListener('click',()=>{if(ONBST>1)renderOnb(ONBST-1)});
$('onbSaltar').addEventListener('click',()=>{
  aplicarOnb({n:2,nomes:['',''],sexos:['m','m'],faixas:['5-6','5-6']})});

$('dueloFimCasa').addEventListener('click',()=>goHome());
$('dueloOutra').addEventListener('click',()=>{
  if(REPLAY&&REPLAY.tipo==='jogo')startCompanhia(REPLAY.game,REPLAY.jog);
});

/* ===== Ranking público, contas online e pontuações na nuvem (JGP-39) =====
   A API vive em /api/ (Vercel Functions, docs/ranking.md). Sem rede, o jogo continua igual:
   os pedidos falham em silêncio e nunca bloqueiam a criança. */
const ENVIO_MS=1200;
let envioT=null,envioAlvo=null,rankSeq=0,rankData=null,CONTA_AVISO=false,DLG={tipo:null,i:0,origem:null};
const ENVIADOS={},EM_SINCRONIA=new Set();

/* JSON + token no header + timeout de 8 s; devolve sempre {ok,status,data}, nunca lança */
async function api(rota,opt){
  opt=opt||{};
  const ctl=(typeof AbortController!=='undefined')?new AbortController():null;
  const to=setTimeout(()=>{try{ctl&&ctl.abort()}catch(e){}},8000);
  const headers={'Accept':'application/json'};
  if(opt.body!==undefined)headers['Content-Type']='application/json';
  if(opt.token)headers['Authorization']='Bearer '+opt.token;
  try{
    const res=await fetch(API+rota,{method:opt.method||'GET',headers:headers,
      body:opt.body!==undefined?JSON.stringify(opt.body):undefined,signal:ctl?ctl.signal:undefined});
    clearTimeout(to);
    let data=null;
    if(res.status!==204){try{data=await res.json()}catch(e){}}
    return {ok:res.ok,status:res.status,data:data};
  }catch(e){clearTimeout(to);return {ok:false,status:0,data:null}}
}

/* --- Ranking --- */
function renderRankSelect(){
  const sel=$('rankJogo');if(!sel)return;
  const cur=sel.value||'geral';
  sel.innerHTML='';
  const g=el('option');g.value='geral';g.textContent=P.ui.rankGeral;sel.append(g);
  GIDS.forEach(k=>{const o=el('option');o.value=k;o.textContent=P.jogos[k].nome;sel.append(o)});
  sel.value=(cur==='geral'||GIDS.includes(cur))?cur:'geral';
}
function aplicaRanki(){
  if(!$('rankJogo'))return;
  renderRankSelect();
  if(rankData)renderRankLista();
}
function renderRankLista(){
  const ol=$('rankLista');if(!ol)return;
  ol.innerHTML='';
  if(!rankData)return;
  const top=rankData.top,jogo=rankData.jogo;
  if(!top.length){$('rankEstado').textContent=P.ui.rankVazio;return}
  $('rankEstado').textContent='';
  top.slice(0,20).forEach(x=>{
    const li=el('li','rankItem');
    const pos=el('span','rankPos');pos.textContent=String(x&&x.posicao!=null?x.posicao:0);
    li.append(pos);
    /* o avatar pode faltar: o espaço fica reservado para os nomes ficarem alinhados */
    const av=el('span','rankAv');av.setAttribute('aria-hidden','true');
    av.textContent=(x&&typeof x.avatar==='string')?x.avatar:'';
    li.append(av);
    const nome=el('span','rankNome');nome.textContent=String(x&&x.nome!=null?x.nome:'');
    const val=el('span','rankVal');
    if(jogo==='geral')val.textContent=P.ui.rankPontos((x&&x.total)|0);
    else val.textContent=P.ui.rankNivel((x&&x.nivel)|0,GAMES[jogo]?GAMES[jogo].nv:1);
    li.append(nome,val);
    ol.append(li);
  });
}
function cargaRank(){
  const sel=$('rankJogo'),jogo=sel?sel.value:'geral';
  const seq=++rankSeq;rankData=null;
  $('rankLista').innerHTML='';$('rankRetry').hidden=true;$('rankEstado').textContent=P.ui.rankCarregando;
  api('/api/ranking?jogo='+encodeURIComponent(jogo)).then(r=>{
    if(seq!==rankSeq)return;
    if(!r.ok||!r.data||!Array.isArray(r.data.top)){
      $('rankEstado').textContent=P.ui.rankErro;$('rankRetry').hidden=false;return;
    }
    rankData={jogo:jogo,top:r.data.top};
    renderRankLista();
  });
}
function openRanking(silent){
  pararPrefetch();quiet();G=null;PEND=null;QUEM=null;TOK++;tema(null);setHash('ranking');
  renderRankSelect();$('rankJogo').value='geral';
  show('ranking');
  cargaRank();
  try{$('rankJogo').focus({preventScroll:true})}catch(e){}
}

/* --- Pontuações: máximo dos dois idiomas e níveis fixados, limitado ao máximo do jogo --- */
function pontuacoesDe(p){
  const out={};
  GIDS.forEach(k=>{
    const a=(p.g&&p.g[k])||{},b=(p.ge&&p.ge[k])||{};
    const n=Math.max(1,a.level|0,a.fixed|0,b.level|0,b.fixed|0);
    out[k]=Math.min(Math.max(1,n),GAMES[k].nv);
  });
  return out;
}
function fundirPont(p,srv){
  if(!srv||typeof srv!=='object')return false;
  let mudou=false;
  GIDS.forEach(k=>{
    const raw=srv[k];
    if(typeof raw!=='number'||!isFinite(raw))return;
    const s=Math.min(Math.max(1,raw|0),GAMES[k].nv);
    ['g','ge'].forEach(c=>{
      const q=p[c]&&p[c][k];if(!q)return;
      if(s>q.level){q.level=s;q.up=0;q.down=0;mudou=true}
    });
  });
  return mudou;
}
/* grava sem agendar envio (para sincronizações em segundo plano) */
function guarda(){S.t=Date.now();saveLocal()}

function agendaEnvio(){
  if(!S||!S.players)return;
  const p=S.players[CUR];
  if(!p||!p.online||typeof p.online.token!=='string'||!p.online.token)return;
  if(EM_SINCRONIA.has(p.online.token))return;
  if(envioT)clearTimeout(envioT);
  envioAlvo={i:CUR,tok:p.online.token};
  envioT=setTimeout(()=>{
    envioT=null;const a=envioAlvo;envioAlvo=null;
    if(!a)return;const q=S.players[a.i];
    if(!q||!q.online||q.online.token!==a.tok)return;
    void enviarPontuacoes(q);
  },ENVIO_MS);
}
async function enviarPontuacoes(p){
  if(!p||!p.online)return false;
  const tok=p.online.token,body=pontuacoesDe(p),key=JSON.stringify(body);
  if(ENVIADOS[tok]===key)return true;
  const r=await api('/api/pontuacao',{method:'POST',token:tok,body:{pontuacoes:body}});
  if(!p.online||p.online.token!==tok)return false;
  if(r.status===401){sessaoTerminou(p);return false}
  if(!r.ok)return false;
  ENVIADOS[tok]=key;
  return true;
}
function sessaoTerminou(p){
  if(p&&p.online){delete ENVIADOS[p.online.token];p.online=null}
  CONTA_AVISO=true;
  guarda();
  if(!$('pais').hidden)renderPais();
}
function aplicarContaServidor(p,d){
  if(!d||!d.conta)return;
  if(typeof d.conta.nome==='string'&&d.conta.nome)p.online.nome=d.conta.nome;
  if(typeof d.conta.avatar==='string'&&d.conta.avatar)p.online.avatar=d.conta.avatar;
}
/* criar/entrar: enviar o progresso local, ler o do servidor, fundir com o máximo e gravar */
async function sincronizarAposConta(p){
  if(!p||!p.online)return false;
  const tok=p.online.token,local=pontuacoesDe(p);
  const env=await api('/api/pontuacao',{method:'POST',token:tok,body:{pontuacoes:local}});
  if(env.status===401){sessaoTerminou(p);return false}
  if(env.ok)ENVIADOS[tok]=JSON.stringify(local);
  const r=await api('/api/conta',{token:tok});
  if(!p.online||p.online.token!==tok)return false;
  if(r.status===401){sessaoTerminou(p);return false}
  if(!r.ok||!r.data)return false;
  aplicarContaServidor(p,r.data);
  fundirPont(p,r.data.pontuacoes);
  ENVIADOS[tok]=JSON.stringify(pontuacoesDe(p));
  guarda();
  return true;
}
async function ligarConta(i,data){
  const p=S.players[i];
  if(!p||!data||typeof data.token!=='string'||!data.token)return false;
  const conta=(data.conta&&typeof data.conta==='object')?data.conta:{};
  p.online={token:data.token,
    nome:typeof conta.nome==='string'?conta.nome:'',
    avatar:typeof conta.avatar==='string'&&conta.avatar?conta.avatar:p.av};
  CONTA_AVISO=false;
  EM_SINCRONIA.add(data.token);
  save();
  if(!$('pais').hidden)renderPais('.contaRow[data-jogador="'+i+'"] button');
  try{await sincronizarAposConta(p)}
  finally{EM_SINCRONIA.delete(data.token)}
  if(!$('pais').hidden)renderPais('.contaRow[data-jogador="'+i+'"] button');
  return true;
}
/* arranque: ler a conta e as pontuações de cada criança com sessão, em segundo plano */
function arranqueContas(){
  S.players.forEach(p=>{if(p&&p.online&&p.online.token)void sincronizaArranque(p)});
}
async function sincronizaArranque(p){
  if(!p||!p.online)return;
  const tok=p.online.token;
  EM_SINCRONIA.add(tok);
  try{
    const r=await api('/api/conta',{token:tok});
    if(!p.online||p.online.token!==tok)return;
    if(r.status===401){sessaoTerminou(p);return}
    if(!r.ok||!r.data)return;
    aplicarContaServidor(p,r.data);
    const local=pontuacoesDe(p),srv=(r.data.pontuacoes&&typeof r.data.pontuacoes==='object')?r.data.pontuacoes:{};
    let maior=false;
    GIDS.forEach(k=>{if((local[k]|0)>(srv[k]|0))maior=true});
    fundirPont(p,srv);
    if(maior){
      const env=await api('/api/pontuacao',{method:'POST',token:tok,body:{pontuacoes:pontuacoesDe(p)}});
      if(!p.online||p.online.token!==tok)return;
      if(env.status===401){sessaoTerminou(p);return}
      if(env.ok)ENVIADOS[tok]=JSON.stringify(pontuacoesDe(p));
    }else ENVIADOS[tok]=JSON.stringify(pontuacoesDe(p));
    guarda();
    if(!$('pais').hidden)renderPais();
  }finally{EM_SINCRONIA.delete(tok)}
}
async function sairConta(i){
  const p=S.players[i];if(!p||!p.online)return;
  const tok=p.online.token;
  if(envioAlvo&&envioAlvo.tok===tok){if(envioT)clearTimeout(envioT);envioT=null;envioAlvo=null}
  delete ENVIADOS[tok];
  p.online=null;CONTA_AVISO=false;save();
  if(!$('pais').hidden)renderPais('.contaRow[data-jogador="'+i+'"] button');
  await api('/api/sair',{method:'POST',token:tok});
}
async function apagarConta(i){
  const p=S.players[i];if(!p||!p.online)return;
  const tok=p.online.token;
  const r=await api('/api/conta',{method:'DELETE',token:tok});
  if(r.status===204||r.status===200||r.status===401){
    if(envioAlvo&&envioAlvo.tok===tok){if(envioT)clearTimeout(envioT);envioT=null;envioAlvo=null}
    delete ENVIADOS[tok];
    p.online=null;CONTA_AVISO=false;save();
    if(!$('pais').hidden)renderPais('.contaRow[data-jogador="'+i+'"] button');
  }else if(!$('pais').hidden){
    $('contaAviso').textContent=P.ui.contaErroSemLigacao;
  }
}

/* --- Secção «Conta online» no painel dos pais e diálogos (criar / entrar) --- */
function renderContaOnline(){
  const box=$('contaLista');if(!box)return;
  const u=P.ui;box.innerHTML='';
  S.players.forEach((p,i)=>{
    const row=el('div','linha contaRow');row.dataset.jogador=String(i);
    const n=el('span','quemdif');n.textContent=nomeJ(i);
    const st=el('span','contaEstado');st.textContent=p.online?u.contaTem(p.online.nome):u.contaSem;
    row.append(n,st);
    if(p.online){
      const s=el('button','acao');s.type='button';s.textContent=u.contaSair;s.dataset.conta='sair';s.dataset.i=String(i);
      const d=el('button','acao perigo');d.type='button';d.textContent=u.contaApagar;d.dataset.conta='apagar';d.dataset.i=String(i);
      row.append(s,d);
    }else{
      const c=el('button','acao');c.type='button';c.textContent=u.contaCriar;c.dataset.conta='criar';c.dataset.i=String(i);
      const e=el('button','acao');e.type='button';e.textContent=u.contaLogin;e.dataset.conta='entrar';e.dataset.i=String(i);
      row.append(c,e);
    }
    box.append(row);
  });
  $('contaAviso').textContent=CONTA_AVISO?u.contaErroSessao:'';
}
function abrirDlgConta(tipo,i,origem){
  const p=S.players[i];if(!p)return;
  DLG={tipo:tipo,i:i,origem:origem||document.activeElement};
  const box=tipo==='criar'?$('dlgCriar'):$('dlgEntrar');
  if(tipo==='criar'){
    $('criarQuem').textContent=P.ui.contaQuem(nomeJ(i));
    $('criarNome').value=nomeJ(i);
    $('criarPin').value='';$('criarPin2').value='';$('criarErro').textContent='';
  }else{
    $('entrarQuem').textContent=P.ui.contaQuem(nomeJ(i));
    $('entrarNome').value=p.name||'';
    $('entrarPin').value='';$('entrarErro').textContent='';
  }
  box.hidden=false;
  abrirModal(box,origem);
  try{(tipo==='criar'?$('criarNome'):$('entrarNome')).focus()}catch(e){}
}
function fecharDlg(tipo,devolver){
  const box=tipo==='criar'?$('dlgCriar'):$('dlgEntrar');
  const o=TRAP&&TRAP.box===box?TRAP.origem:null;
  box.hidden=true;
  if(!$('pais').hidden){
    TRAP={box:$('pais'),origem:$('config')};
    if($('principal'))$('principal').inert=true;
    if(devolver!==false&&o&&document.contains(o)){try{o.focus({preventScroll:true})}catch(e){}}
  }else{TRAP=null;if($('principal'))$('principal').inert=false}
}
function erroApi(r){
  const e=r&&r.data&&r.data.erro;
  if(!r||r.status===0)return P.ui.contaErroSemLigacao;
  if(e==='bloqueado')return P.ui.contaErroBloqueado(Math.max(1,(r.data.segundos|0)));
  switch(e){
    case 'nome_existe':return P.ui.contaErroNomeExiste;
    case 'nome':return P.ui.contaErroNome;
    case 'nome_proibido':return P.ui.contaErroNomeProibido;
    case 'pin_formato':return P.ui.contaErroPinFormato;
    case 'pin':return P.ui.contaErroPin;
    case 'sessao':return P.ui.contaErroSessao;
    default:return P.ui.contaErroServidor;
  }
}
async function criarConta(){
  const i=DLG.i,p=S.players[i],err=$('criarErro');
  if(!p)return;
  const nome=$('criarNome').value.trim(),pin=$('criarPin').value.trim(),pin2=$('criarPin2').value.trim();
  if(nome.length<3||nome.length>NOME_MAX){err.textContent=P.ui.contaErroNome;return}
  if(!/^\d{4}$/.test(pin)){err.textContent=P.ui.contaErroPinFormato;return}
  if(pin!==pin2){err.textContent=P.ui.contaErroPins;return}
  const btn=$('criarOk');if(btn.disabled)return;btn.disabled=true;
  try{
    const r=await api('/api/conta',{method:'POST',body:{nome:nome,pin:pin,avatar:p.av}});
    if(!r.ok||!r.data||typeof r.data.token!=='string'){err.textContent=erroApi(r);return}
    fecharDlg('criar');
    await ligarConta(i,r.data);
  }catch(e){err.textContent=P.ui.contaErroSemLigacao}
  finally{btn.disabled=false}
}
async function entrarConta(){
  const i=DLG.i,p=S.players[i],err=$('entrarErro');
  if(!p)return;
  const nome=$('entrarNome').value.trim(),pin=$('entrarPin').value.trim();
  if(nome.length<3||nome.length>NOME_MAX){err.textContent=P.ui.contaErroNome;return}
  if(!/^\d{4}$/.test(pin)){err.textContent=P.ui.contaErroPinFormato;return}
  const btn=$('entrarOk');if(btn.disabled)return;btn.disabled=true;
  try{
    const r=await api('/api/entrar',{method:'POST',body:{nome:nome,pin:pin}});
    if(!r.ok||!r.data||typeof r.data.token!=='string'){err.textContent=erroApi(r);return}
    fecharDlg('entrar');
    await ligarConta(i,r.data);
  }catch(e){err.textContent=P.ui.contaErroSemLigacao}
  finally{btn.disabled=false}
}
$('rankBtn').addEventListener('click',()=>openRanking());
$('rankVoltar').addEventListener('click',goHome);
$('rankRetry').addEventListener('click',cargaRank);
$('rankJogo').addEventListener('change',cargaRank);
$('contaLista').addEventListener('click',e=>{
  const b=e.target.closest('button[data-conta]');if(!b)return;
  const i=+b.dataset.i,p=S.players[i];if(!p)return;
  const a=b.dataset.conta;
  if(a==='criar'||a==='entrar')abrirDlgConta(a,i,b);
  else if(a==='sair')void sairConta(i);
  else if(a==='apagar'){
    if(!b.dataset.c){b.dataset.c='1';b.textContent=P.ui.contaApagarConf;return}
    void apagarConta(i);
  }
});
$('criarForm').addEventListener('submit',e=>{e.preventDefault();void criarConta()});
$('entrarForm').addEventListener('submit',e=>{e.preventDefault();void entrarConta()});
$('criarCancelar').addEventListener('click',()=>fecharDlg('criar'));
$('entrarCancelar').addEventListener('click',()=>fecharDlg('entrar'));
[['criarPin','criarErro'],['criarPin2','criarErro'],['entrarPin','entrarErro']].forEach(([id,er])=>{
  $(id).addEventListener('input',()=>{const x=$(id);x.value=x.value.replace(/\D/g,'').slice(0,4);$(er).textContent=''});
});
[['criarNome','criarErro'],['entrarNome','entrarErro']].forEach(([id,er])=>{
  $(id).addEventListener('input',()=>{$(er).textContent=''});
});

/* Painel dos pais.
   Os blocos são redesenhados a cada alteração: depois de redesenhar, o foco volta para o
   controlo equivalente para se poder continuar com o teclado. */
function focaEm(sel){
  if(typeof sel!=='string')return;
  const t=sel.charAt(0)==='#'?$(sel.slice(1)):$('pais').querySelector(sel);
  /* preventScroll: focar não pode arrastar o overlay para o topo a meio do toque */
  if(t&&t.focus){try{t.focus({preventScroll:true})}catch(e){}}
}
/* Só o nome do jogador mudou: atualiza o estado e o texto que depende dele,
   sem recriar o DOM do painel (recriar roubava o foco e o 1.º toque em "Fechar"). */
function renderNomeJogador(i){
  const p=S.players[i];if(!p)return;
  const n=nomeJ(i);
  const linhas=$('dif').querySelectorAll('.linha');
  for(const l of linhas){
    const f=l.htmlFor||'';
    if(f.slice(0,4)==='dif-'&&f.slice(f.lastIndexOf('-')+1)===String(i)){
      const q=l.querySelector('.quemdif');if(q)q.textContent=n;
    }
  }
}
function renderPais(foco){
  const u=P.ui,pj=$('pj');const st=$('pais').scrollTop;pj.innerHTML='';
  S.players.forEach((p,i)=>{const row=el('div','linha');const c=el('span','cor j'+i);
    const av=el('button','avbtn');av.type='button';av.innerHTML=avHTML(p.av);av.setAttribute('aria-label',u.trocaAnimal(i+1));
    av.addEventListener('click',()=>{p.av=AVS[(AVS.indexOf(p.av)+1)%AVS.length];save();av.innerHTML=avHTML(p.av)});
    const inp=el('input');inp.id='nome'+i;inp.type='text';inp.value=p.name;inp.placeholder=u.crianca(i+1);inp.maxLength=NOME_MAX;inp.setAttribute('aria-label',u.nomeAria(i+1));
    inp.addEventListener('input',()=>{p.name=inp.value.trim();save()});
    inp.addEventListener('change',()=>{p.name=inp.value.trim();save();renderNomeJogador(i)});
    /* menino/menina: só muda o artigo da voz ("O Xavier ganhou!" / "A Maria ganhou!") */
    const sx=el('select');sx.id='sexo'+i;sx.setAttribute('aria-label',u.sexoAria(i+1));
    [['m',u.sexoM],['f',u.sexoF]].forEach(([v,t])=>{const o=el('option');o.value=v;o.textContent=t;sx.append(o)});
    sx.value=p.sexo;sx.addEventListener('change',()=>{p.sexo=sx.value==='f'?'f':'m';save()});
    row.append(c,av,inp,sx);
    if(S.players.length>1){const rm=el('button','acao perigo');rm.type='button';rm.textContent=u.remover;
      rm.addEventListener('click',()=>{if(!rm.dataset.c){rm.dataset.c='1';rm.textContent=u.removerConf;return}
        S.players.splice(i,1);CUR=0;save();renderPais('#addJog')});row.append(rm)}
    pj.append(row)});
  $('addJog').hidden=S.players.length>=4;

  /* idade de cada criança: muda o ponto de partida daquele jogador */
  const fb=$('faixa');fb.innerHTML='';
  S.players.forEach((p,i)=>{
    const linha=el('div','linha faixaJ');
    const n=el('span','quemdif');n.textContent=nomeJ(i);
    const seg=el('div','seg');seg.setAttribute('role','group');seg.setAttribute('aria-label',u.onbIdadeDe(nomeJ(i)));
    FAIXAS.forEach(f=>{const b=el('button');b.type='button';b.dataset.faixa=f;b.dataset.jogador=String(i);
      b.setAttribute('aria-pressed',p.faixa===f);b.textContent=faixaTexto(f);
      b.addEventListener('click',()=>{p.faixa=f;S.faixa=S.players[0].faixa;aplicaFaixa(i);save();
        renderPais('[data-jogador="'+i+'"][data-faixa="'+f+'"]')});
      seg.append(b)});
    linha.append(n,seg);fb.append(linha)});
  /* último jogo com companhia (histórico guardado por jogador no progresso local) */
  const dh=$('dueloHist');
  let ult=null;
  S.players.forEach(p=>(p.companhia||[]).forEach(d=>{if(!ult||d.t>ult.t)ult={t:d.t,jogo:d.jogo}}));
  if(ult){
    const pares=[];
    S.players.forEach((p,i)=>{
      const d=(p.companhia||[]).find(x=>x.t===ult.t);
      if(d)pares.push({nome:nomeJ(i),pontos:d.pontos,max:d.max,i});
    });
    pares.sort((a,b)=>b.pontos-a.pontos||a.i-b.i);
    dh.textContent=pares.length
      ?P.ui.companhiaHist(meta(ult.jogo).nome,pares.map(x=>x.nome+' '+x.pontos+'/'+x.max))
      :P.ui.companhiaSem;
  }else dh.textContent=P.ui.companhiaSem;

  const dif=$('dif');dif.innerHTML='';
  GIDS.forEach(k=>{const t=meta(k),box=el('div','bloco');
    const h=el('h4');h.textContent=t.nome;const ol=el('ol');
    t.niveis.forEach(x=>{const li=el('li');li.textContent=x;ol.append(li)});box.append(h,ol);
    S.players.forEach((p,i)=>{const g=gsDe(p,k),row=el('label','linha');row.htmlFor='dif-'+k+'-'+i;
      const c=el('span','cor j'+i),n=el('span','quemdif');n.textContent=nomeJ(i);
      const s=el('select');s.id='dif-'+k+'-'+i;
      const o0=el('option');o0.value='0';o0.textContent=u.auto(g.level);s.append(o0);
      t.niveis.forEach((x,j)=>{const o=el('option');o.value=String(j+1);o.textContent=u.sempre(j+1);s.append(o)});
      s.value=String(g.fixed);s.addEventListener('change',()=>{g.fixed=+s.value;save()});
      row.append(c,n,s);box.append(row)});
    dif.append(box)});

  const gl=$('gl');gl.innerHTML='';
  P.BANK.forEach(L=>{const b=el('button','tecla');b.type='button';b.dataset.foco='gl-'+L;
    b.setAttribute('aria-pressed',letras().includes(L));b.setAttribute('aria-label',u.letraAria(L));
    const s=el('span');s.textContent=L;b.append(s);
    S.players.forEach((p,i)=>{const m=el('i','med j'+i);m.style.setProperty('--m',(gsDe(p,'letras').m[L]||0)/5);b.append(m)});
    b.addEventListener('click',()=>{
      if(letras().includes(L)){if(letras().length<=3){$('aviso').textContent=u.min3;return}S[LK()]=letras().filter(x=>x!==L)}
      else letras().push(L);
      $('aviso').textContent='';save();renderPais('[data-foco="gl-'+L+'"]')});
    gl.append(b)});
  document.querySelectorAll('[data-r]').forEach(b=>b.setAttribute('aria-pressed',+b.dataset.r===S.rounds));
  document.querySelectorAll('[data-audio]').forEach(b=>b.setAttribute('aria-pressed',b.dataset.audio===S.audio));
  document.querySelectorAll('[data-vel]').forEach(b=>b.setAttribute('aria-pressed',b.dataset.vel===S.velocidade));
  aplicarMudo();
  const ap=$('apagar');ap.textContent=u.apagar;ap.dataset.c='';
  renderVoz();
  renderContaOnline();
  $('pais').scrollTop=st;
  focaEm(foco);
}
function renderVoz(foco){
  const u=P.ui,vl=$('vl');vl.innerHTML='';
  Object.keys(P.NAMES).forEach(L=>{const b=el('button','tecla');b.type='button';b.setAttribute('aria-pressed',L===VSEL);
    b.dataset.foco='vz-'+L;
    /* o nome acessível começa pelo que está à vista (letra e forma de a dizer) */
    b.setAttribute('aria-label',L+nome(L)+' — '+u.ouvirLetra(L));
    const s=el('span');s.textContent=L;const t=el('small');t.textContent=nome(L);b.append(s,t);
    b.addEventListener('click',()=>{VSEL=L;falar(P.m.letraFrase(nome(L)));renderVoz('[data-foco="vz-'+L+'"]')});vl.append(b)});
  const box=$('vozOps');box.innerHTML='';
  if(!VSEL){$('vozDica').hidden=false;focaEm(foco);return}
  $('vozDica').hidden=true;
  const lab=el('span','quemdif');lab.textContent=u.ditaComo(VSEL);box.append(lab);
  const ops=P.ALT[VSEL].slice();if(PRON[VSEL]&&!ops.includes(PRON[VSEL]))ops.push(PRON[VSEL]);
  ops.forEach((v,k)=>{const c=el('button','acao');c.type='button';c.textContent=v;c.setAttribute('aria-pressed',v===nome(VSEL));
    c.dataset.foco='vo-'+k;
    c.addEventListener('click',()=>{setPron(VSEL,v);falar(P.m.letraFrase(v));renderVoz('[data-foco="vo-'+k+'"]')});box.append(c)});
  const inp=el('input');inp.id='vozOutra';inp.type='text';inp.maxLength=12;inp.placeholder=u.outraForma;
  inp.dataset.foco='vi';
  inp.setAttribute('aria-label',u.outraFormaAria(VSEL));
  inp.addEventListener('change',()=>{const v=inp.value.trim();if(v){setPron(VSEL,v);falar(P.m.letraFrase(v));renderVoz('[data-foco="vi"]')}});
  box.append(inp);
  focaEm(foco);
}
function openPais(){quiet();renderPais();$('pais').hidden=false;abrirModal($('pais'),$('config'))}
function fecharPais(){$('pais').hidden=true;fecharModal($('pais'));renderHome();
  /* se o ecrã «Quem joga?» estiver aberto, a lista e a seleção seguem o estado atual */
  if(QUEM&&!$('companhia').hidden){QUEM.sel=new Set(S.players.map((_,i)=>i));renderQuem()}}
$('addJog').addEventListener('click',()=>{if(S.players.length<4){S.players.push(fixP({},S.players.length));save();renderPais('#nome'+(S.players.length-1))}});
document.querySelectorAll('[data-r]').forEach(b=>b.addEventListener('click',()=>{S.rounds=+b.dataset.r;save();renderPais()}));
/* Áudio: biblioteca gravada (por omissão) ou voz do aparelho (TTS). Vale para a fala seguinte. */
document.querySelectorAll('[data-audio]').forEach(b=>b.addEventListener('click',()=>{
  S.audio=b.dataset.audio==='tts'?'tts':'lib';save();renderPais('[data-audio="'+b.dataset.audio+'"]')}));
/* Velocidade da fala (JGP-46): normal (1×) ou devagar (0.8× no MP3 e 0.68 no TTS). */
document.querySelectorAll('[data-vel]').forEach(b=>b.addEventListener('click',()=>{
  S.velocidade=b.dataset.vel==='devagar'?'devagar':'normal';save();
  renderPais('[data-vel="'+b.dataset.vel+'"]')}));
/* Mudo (JGP-46): cala o áudio gravado e o TTS mas mantém a legenda e a região aria-live.
   O mesmo estado vale para o botão do painel dos pais e o do topo do ecrã do jogo. */
function aplicarMudo(){
  const on=S.mudo?'true':'false';
  document.querySelectorAll('[data-mudo]').forEach(b=>b.setAttribute('aria-pressed',on));
}
function alternarMudo(){
  S.mudo=!S.mudo;save();
  if(S.mudo)quiet();
  aplicarMudo();
}
document.querySelectorAll('[data-mudo]').forEach(b=>b.addEventListener('click',alternarMudo));
/* apaga o progresso dos dois idiomas; os níveis fixados pelos pais mantêm-se */
$('apagar').addEventListener('click',e=>{const b=e.currentTarget;
  if(!b.dataset.c){b.dataset.c='1';b.textContent=P.ui.apagarConf;return}
  S.players.forEach(p=>{['g','ge'].forEach(c=>GIDS.forEach(k=>{const f=p[c][k].fixed;p[c][k]=gs0();p[c][k].fixed=f}))});save();renderPais()});
$('fecharPais').addEventListener('click',fecharPais);
/* Conta de adulto: a roda dentada do ecrã inicial abre esta porta em vez do painel.
   Uma multiplicação de fatores 3–9 que só um adulto resolve; errar troca a conta. */
let CONTA=null;
function novaConta(){
  const a=3+Math.floor(Math.random()*7),b=3+Math.floor(Math.random()*7);
  CONTA={a,b,r:a*b};
  $('contaPergunta').textContent=P.ui.contaPergunta(a,b);
  return CONTA;
}
function abrirPorta(){
  quiet();novaConta();
  $('contaResp').value='';$('contaErro').textContent='';
  $('conta').hidden=false;abrirModal($('conta'),$('config'));
  try{$('contaResp').focus()}catch(e){}
}
function fecharPorta(){$('conta').hidden=true;fecharModal($('conta'))}
function entrarPorta(){
  const v=$('contaResp').value.trim();
  if(CONTA&&/^\d+$/.test(v)&&Number(v)===CONTA.r){
    $('conta').hidden=true;fecharModal($('conta'),false);openPais();return;
  }
  $('contaErro').textContent=P.ui.contaErrada;
  novaConta();$('contaResp').value='';
  try{$('contaResp').focus()}catch(e){}
}
$('config').addEventListener('click',abrirPorta);
$('contaCancelar').addEventListener('click',fecharPorta);
$('contaResp').addEventListener('input',()=>{$('contaErro').textContent=''});
$('contaForm').addEventListener('submit',e=>{e.preventDefault();entrarPorta()});
/* manter premido 1,2 s: evita que uma criança abra os painéis por acaso.
   Com teclado, Enter ou Espaço abrem logo (o foco visível já mostra onde se está). */
function segura(b,fn){let t=null;
  const stop=()=>{clearTimeout(t);t=null;b.classList.remove('premir')};
  b.addEventListener('pointerdown',()=>{b.classList.add('premir');t=setTimeout(()=>{stop();fn()},1200)});
  ['pointerup','pointerleave','pointercancel'].forEach(ev=>b.addEventListener(ev,stop));
  b.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '||e.key==='Spacebar'){e.preventDefault();fn()}});
  b.addEventListener('contextmenu',e=>e.preventDefault());
}
segura($('nivel'),openNivel);
$('nivelFechar').addEventListener('click',()=>closeNivel(false));

/* A app funciona offline: sem contas, sem rede. O progresso fica no localStorage deste aparelho. */
window.addEventListener('hashchange',()=>route(false));
function boot(){
  ONB=lerOnb();
  aplicaMarca();aplicaTextos();findVoice();avisoVoz();renderHome();
  /* primeira utilização: o questionário aparece antes da página inicial */
  if(!ONB)return abrirOnb();
  route(true);
  arranqueContas();
}
boot();

/* PWA: service worker cache-first para abrir sem rede (ignorado em file://) */
if('serviceWorker' in navigator&&/^https?:$/.test(location.protocol)){
  window.addEventListener('load',()=>{navigator.serviceWorker.register('sw.js').catch(()=>{})});
}
