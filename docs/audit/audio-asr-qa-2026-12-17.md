# JGP-48 — QA do áudio PT com ASR: os 6 841 MP3 dizem o que deviam?

Verificação automática de **conteúdo** da biblioteca de áudio PT-PT (`assets/audio/pt/`),
porque até agora só se testava existência, tamanho, duração e a chave sha1 do manifest.
Cada MP3 foi transcrito com Whisper (`faster-whisper large-v3`, CTranslate2 int8, CPU) e
comparado com a frase original do inventário (`tools/audio/phrases_pt.json`).

- **Transcrições (reaproveitáveis):** `docs/audit/audio-asr-2026-12-17.jsonl` — 6841 linhas, uma por MP3 (`sha1`, `text`, `cat`, `asr`, `ratio`, `cls`, `dur`).
- **Data:** execução de 18 de dezembro de 2026; nomes de ficheiro fixados no cartão (`2026-12-17`).
- **Nada foi apagado nem regravado:** esta tarefa só lê os MP3 e escreve relatório/jsonl.
- **Ferramenta:** `tools/audio/asr_qa.py` (`run` transcreve, `report` gera este relatório).

## Resultado

| Classificação | Critério | MP3 | % |
|---|---|---:|---:|
| **OK** | similaridade ≥ 0,90 | 5966 | 87.21% |
| **SUSPEITO** | texto transcrito e similaridade < 0,90 | 779 | 11.39% |
| **VAZIO** | o ASR não devolveu texto | 96 | 1.40% |
| **Total** | | 6841 | 100% |

- **Taxa de suspeitos (SUSPEITO + VAZIO): 875/6841 = 12.79%**.
- Similaridade média normalizada, sem os vazios: **0.966**; com os vazios a contar 0: **0.953**.
- Com a normalização crua do 1.º passe (sem números/letras), OK=3435/6841 — a diferença é
  sobretudo «dezoito» ⇄ «18» e nomes de letras («pê» ⇄ «P»), que a normalização do passo 2 resolve.

### Por categoria do inventário

| Categoria | Total | OK | SUSPEITO | VAZIO | % ok |
|---|---:|---:|---:|---:|---:|
| A_fixas | 18 | 17 | 0 | 1 | 94.4% |
| A_voz_pais | 44 | 22 | 18 | 4 | 50.0% |
| B_letras | 965 | 798 | 160 | 7 | 82.7% |
| C_juntar | 325 | 193 | 86 | 46 | 59.4% |
| D_contar | 482 | 460 | 21 | 1 | 95.4% |
| E_numeros | 1107 | 1021 | 84 | 2 | 92.2% |
| F_somar | 600 | 573 | 25 | 2 | 95.5% |
| G_mais | 1716 | 1594 | 117 | 5 | 92.9% |
| H_memoria | 16 | 10 | 2 | 4 | 62.5% |
| I_formas | 35 | 28 | 6 | 1 | 80.0% |
| J_palmas | 515 | 465 | 45 | 5 | 90.3% |
| K_comeca | 116 | 68 | 47 | 1 | 58.6% |
| L_rimar | 392 | 271 | 119 | 2 | 69.1% |
| M_ler | 76 | 53 | 20 | 3 | 69.7% |
| N_pontinhos | 21 | 17 | 3 | 1 | 81.0% |
| O_falta | 393 | 366 | 25 | 2 | 93.1% |
| Z_numeros | 20 | 10 | 1 | 9 | 50.0% |

## Como foi medido

### Escolha do motor (tempos medidos)

| Opção | Medição | Resultado |
|---|---|---|
| `whisper-stt` do llama-swap (`/v1/audio/transcriptions`, 192.168.1.5:8082) | **8,4–10,1 s/clip** (12 clips) | rejeitado: 6841 clips ≈ 16 h e pior em clips curtos («vé» → «E aí», «vê» → «E aí», «Um» → «E aí») |
| `faster-whisper large-v3` int8 CPU, 1 clip isolado | **6,49 s/clip** (50 clips = 324 s; carga ~4 s) | referência: 6841 clips ≈ 12,3 h |
| `faster-whisper large-v3` int8 CPU, **janelas de ~29 s** com vários clips + `word_timestamps` + alinhamento DP | **~1,5 s/clip** | **escolhido** (~4,3× mais rápido) |

O encoder do Whisper processa sempre uma janela de 30 s (custo fixo por janela, independente da
duração do clip): empacotar dezenas de MP3 curtos numa janela aproveita quase todo o encoder.
Entre clips vão 0,8 s de silêncio; os segmentos com timestamps devolvidos pelo Whisper são
atribuídos aos clips por **programação dinâmica monotónica** (ordem preservada, segmento ao clip
temporalmente mais compatível), tolerante à deriva de ~0,3–1 s dos timestamps em áudio concatenado.

**Validação contra o modo isolado** (50 clips amostrados por todos os comprimentos + «vé»/«vê»):
similaridade média normalizada **0,919**, 44/50 OK — contra 0,883/39 OK do modo isolado (o
empacotado tem mais contexto e acerta mais; onde difere é sobretudo formatação de números).
Tempo: 79 s contra 324 s. Um primeiro protótipo (atribuição por centro de palavra) perdia o
«Muito bem!» inicial em ~2% dos clips por deriva; com o DP, 11/12 clips «Muito bem!» mantêm o
prefixo (o 12.º é omissão do próprio Whisper, também no modo isolado).

### Normalização (aplicada aos dois lados)

- minúsculas, manter acentos;
- tirar pontuação (`. , ! ? : ; « » … -`), colapsar espaços;
- **números por extenso ⇄ dígitos**: `um/uma`→1, `dois/duas`→2 … `nove`→9, `dez`…`dezanove`→10…19,
  `vinte`→20 … `noventa`→90, e compostos `vinte e cinco`→25, `trinta e dois`→32 (o inventário já
  tem dígitos em «O número que falta está entre 1 e 3», o ASR ora escreve `18` ora `dezoito`);
- **nomes de letras → letra**: `á`→a, `bê`→b, `cê`→c, `dê`→d, `éfe`→f, `guê`/`gê`→g, `jota`→j,
  `cá`→k, `éle`→l, `éme`→m, `éne`→n, `pê`→p, `érre`→r, `ésse`→s, `tê`→t, `ú`→u, `vê`→v, `zê`→z
  (o ASR escreve a letra, a frase diz o nome);
- `por que`/`porquê` → `porque` (o ASR junta quase sempre).

Similaridade = `difflib.SequenceMatcher(...).ratio()` sobre as formas normalizadas (0–1).
Classificação: **OK ≥ 0,90**, **SUSPEITO < 0,90**, **VAZIO** quando a transcrição não tem nenhum
carácter alfanumérico. O jsonl guarda o `ratio`/`cls` já normalizados (mesma regra deste relatório).

## Veredicto sobre o «vé»

**O «vé» não foi ouvido como «Obrigado» nesta execução.** Os dois clips de uma sílaba
(`vé` = `cabe1a1cd516bf9377cb9b0937f1f3b8a846ac2b`, `vê` = `a4ca9520f4ba8bf215645e92bd7407805458a1bf`,
ambos com 0,99 s, categoria `C_juntar`) ficaram **VAZIO**: o Whisper não devolveu transcrição nenhuma.

- A suspeita do cartão («vé» → «Obrigado») vinha de um teste exploratório anterior (clip isolado);
  no lote empacotado o resultado é **ausência de texto**, não uma palavra errada.
- É sistemático em `C_juntar`: **46 dos 96 VAZIO** são sílabas isoladas (`á`, `bê`, `guê`, `má`, `ró`, …)
  de cerca de 1 s, onde o Whisper não tem contexto para fixar uma palavra. As outras 50 são números
  soltos (`Um`…`Vinte`), nomes de letras (`O. Letra O.`) e algumas frases completas.
- Conclusão: **o ASR não serve para validar sílabas isoladas** — para essas, a verificação tem de ser
  escuta humana (ou comparação de duração/forma de onda). Para frases completas é útil:
  5 966 dos 6 745 clips com texto (88,4 %) têm similaridade ≥ 0,90.

## Top 100 suspeitos (piores primeiro)

Ordenados por similaridade normalizada crescente; os VAZIO vão no fim (similaridade 0).
Caminho do MP3 = `assets/audio/pt/<sha1>.mp3`; a coluna *sha1* identifica o ficheiro.

| # | Ratio | Cls | Frase original | Transcrição ASR | sha1 |
|---:|---:|---|---|---|---|
| 1 | 0.00 | SUSPEITO | pato | 4. | `269cb45d944e48836d6e92d5f74ea339807882af` |
| 2 | 0.00 | SUSPEITO | Doze | Doce. | `62189997bf02d4e96d55d77e903d13822c791971` |
| 3 | 0.00 | SUSPEITO | guê | B. | `647c11043fd77dc99c631749c22bdd4def3f65d6` |
| 4 | 0.00 | SUSPEITO | uh. Letra uh. | O | `69a550d29f22bb2625a21aa32565c9fa4f9876ef` |
| 5 | 0.00 | SUSPEITO | ja | Não. | `84572ef2253ef81e2d8cd8c65849f4d9a3881f47` |
| 6 | 0.00 | SUSPEITO | éle | É o... | `97c04f95e50f001a2eb54df075b1668f150d8523` |
| 7 | 0.00 | SUSPEITO | ra | Fá. | `fb2b9eca64fdf06848a11b0636ff4e92ac288d06` |
| 8 | 0.18 | SUSPEITO | éfe. Letra éfe. | 4F | `96d372bccb1fbed50b4f1d1c3230efd3a9e9eb27` |
| 9 | 0.25 | SUSPEITO | gá, to: gato. | Pronto. | `1e8a4038b766159a563e5b88276343bdefe4bc46` |
| 10 | 0.25 | SUSPEITO | M. Letra M. | Não é 3. | `c9ccce9cc187ecc6d404d523fba820cce0f3ed85` |
| 11 | 0.27 | SUSPEITO | Sino começa por ésse. Encontrámos! | Houve outra vez. | `925b6992b22eef4335a73eb8c536ae9ad1583cb3` |
| 12 | 0.27 | SUSPEITO | G. Letra G. | Lê por ajeito. | `f32a1e83392521a1a2d26ae00ad159248f3791a9` |
| 13 | 0.31 | SUSPEITO | bó, la: bola. | Bom, lá está E aí | `65b886015adf233bc00d185728ec1d57606690f6` |
| 14 | 0.33 | SUSPEITO | dá, do: dado. | Dá. | `ed48c1283b45f09f81e838db50054120e1e4e9cc` |
| 15 | 0.38 | SUSPEITO | ih. Letra ih. | I Sim. | `9a16eb7d4045d6aae858842381b390bf37db069b` |
| 16 | 0.38 | SUSPEITO | bô, lo: bolo. | Bolo ou boa | `a8117ada435c557862feb2dfef893531cbbd8798` |
| 17 | 0.38 | SUSPEITO | Quase. Lê devagar: u-va. | Quase. | `b4c9940aef1108c82b77411f247b2a673eac8556` |
| 18 | 0.40 | SUSPEITO | go | Bom. | `1ec558a60b5dda24597816c924776716018caf8b` |
| 19 | 0.40 | SUSPEITO | nâ | Não. | `ebee907cd4c2c6e4cd2c91861d46f5d7ef0ae9a3` |
| 20 | 0.43 | SUSPEITO | si, no: sino. | sigo no sino, quase, lido devagar folha | `7133776387c181b336cd4058caa43bbafe9a0365` |
| 21 | 0.43 | SUSPEITO | bé. Letra bé. | Bem, já travo. | `aeb8a2e3826ea1ce3047d018c04eaa8065b1cda0` |
| 22 | 0.44 | SUSPEITO | Seis pontos: cinco e um. | 6.51. | `3a9f52b13f2605029cf090ee38d045c926262be1` |
| 23 | 0.44 | SUSPEITO | Sete pontos: cinco e dois. | 7.52 | `a87d3155c7b0eb4d71fbe9fc17618089487e3433` |
| 24 | 0.46 | SUSPEITO | Muito bem! éme com oó faz mó, como em mota. | Muito bem. Vamos contar as bolas. | `06b48c6e28ebef0b3b7c564e0324255a934527f5` |
| 25 | 0.47 | SUSPEITO | Aqui há dois morangos. | Aqui há 5 bolas, aqui há 2 morangos, esse é o 19, procuro o 20. | `96412c316125be0c5eedbebf060e3ba5a81e5867` |
| 26 | 0.47 | SUSPEITO | Dois mais seis são oito. | 2 mais 6 são 8. Houve outra vez B como em bola. | `7f5a95350a19e252cd2d52c6c29de7f438805098` |
| 27 | 0.48 | SUSPEITO | Dois, quatro… oito. Qual falta? | Dois, quatro, oito. | `a2b1a25f499fa9fc03acdb65138d90e53c90333e` |
| 28 | 0.50 | SUSPEITO | má | Mã. | `143cd9524a4d79dc37dc2998b867f81e4b65f2da` |
| 29 | 0.50 | SUSPEITO | sa | Sá. | `3608a6d1a05aba23ea390e5f3b48203dbb7241f7` |
| 30 | 0.50 | SUSPEITO | Dez pontos: cinco e cinco. | 10.55 | `5ec357c9ffa71a9d8b2e51ca6d95309565270f7f` |
| 31 | 0.50 | SUSPEITO | ba | Bá. | `6c0596b8ac609191181a90517d51c0b486f23799` |
| 32 | 0.50 | SUSPEITO | P. Letra P. | Pelé, trapezoide | `d0f1829d48393464b40e0191385fd0a6dd9d4c60` |
| 33 | 0.50 | SUSPEITO | Ouve outra vez: Pato, pera ou mão. Qual rima com pão? | Houve outra vez, pato corre uma com pão. Muito bem, o 8 é menor do que o 20. | `ac35a5d392c10907b2fa93cefbd04bac7ec1a7e6` |
| 34 | 0.53 | SUSPEITO | Ouve outra vez: mmm, como em mala. | Um come em mala. | `f1a9d6c6b49b3cb5611bab1d7dc2806da828c5be` |
| 35 | 0.54 | SUSPEITO | Ouve outra vez: Pão, peixe ou rato. Qual rima com pato? | Ouve outra vez, paulanginho chapato. | `8e8316478d64a982c44f4ab890c2cb8f8b9c46f4` |
| 36 | 0.54 | SUSPEITO | Ouve outra vez: lll, como em leão. | Ouvi comer um leão. | `1cc5f59b3b98087a8b178a6fd178e6d373bec6cb` |
| 37 | 0.55 | SUSPEITO | lu, a: lua. | Lua. | `34a2f0c3840562bb7c96ac7bd181278906700ae5` |
| 38 | 0.55 | SUSPEITO | Gato começa por guê. Encontrámos! | Já te começo por G. | `0b7dc4edbc1ee9b07cc3907af649ce87bc17a887` |
| 39 | 0.56 | SUSPEITO | São vinte patos. | São 24. | `70c7c7d6e76ad39fc9da57275b97c79739eecc2b` |
| 40 | 0.56 | SUSPEITO | Esse é o oito. Procura o menor. | Esse é o 8. | `916d8d28ddc32549ce3548363fc8f4e52379aa55` |
| 41 | 0.56 | SUSPEITO | Ouve outra vez: sss, como em sapo. | Como em sapo. | `1ed8242f5458b868fe280012cad3036285f719e9` |
| 42 | 0.56 | SUSPEITO | São sete bolas. | São 7 bolas, quase, devagar, só. | `b433a38de68eb5734f47aa350360877eecf8cf71` |
| 43 | 0.56 | SUSPEITO | Peixe começa por p. | Depois começa a beber | `ef167c68be4275bf64ce04e010c181466933815d` |
| 44 | 0.57 | SUSPEITO | ba, nâ, na: banana. | Banana. | `36160d3658437f9e36cf403303578a6fc00783b3` |
| 45 | 0.58 | SUSPEITO | Muito bem! Treze joaninhas. | Muito bem. | `273c5bf096f817a6561e6b9ad36187c8976903ca` |
| 46 | 0.58 | SUSPEITO | Vamos contar as bolas. Toca em cada uma, devagar. | Toquem cada uma devagar. | `06bbc943598bfc6a976d8f02ed0f17bc3352d677` |
| 47 | 0.59 | SUSPEITO | São cinco carros. | São 5 | `a11c91923ceb52f7d70c7a9763baa2c20a8fe86a` |
| 48 | 0.60 | SUSPEITO | ma, cá, co: macaco. | Macaco. | `158447789fd03508cdc4b02476349e50cd0a0eae` |
| 49 | 0.62 | SUSPEITO | Muito bem! É uma flor. | É uma flor. | `663d7a861eec2e50d293af9cd6036ef22fc230bd` |
| 50 | 0.62 | SUSPEITO | Um balão e mais quatro. Quantos são ao todo? | Um balão e mais 4. | `774c851dc6983c9e30953f08948e851dea2de509` |
| 51 | 0.62 | SUSPEITO | Oito, nove, dez… doze. Qual falta? | 8, 9, 10, 12. | `a3bc8bc98d14f7e6de5012d7bfc8c4706646e9b1` |
| 52 | 0.62 | SUSPEITO | Ouve outra vez: vvv, como em vela. | Ouve outra vez. | `118e75810b587ad9ae98c90d3bb5383937a9bc5c` |
| 53 | 0.62 | SUSPEITO | Ouve outra vez: lll, como em luva. | Ouve outra vez. | `6def5d6ac34ecae841a890ba905d3c563422bbc6` |
| 54 | 0.62 | SUSPEITO | Osso começa por oó. Tenta outra. | Ou se começa por O. | `5e1145786fb1f6fa5f67c48ad3356d66ecc32932` |
| 55 | 0.62 | SUSPEITO | Esse é o seis. Procura o cinco. | Esse é o 5. | `f87fb81cffd2e2c73a7b6301e4dae8df7fa845ca` |
| 56 | 0.63 | SUSPEITO | mó, ta: mota. | Moto. Moto. | `4b7bbce32cae6c5308eb3601a2348c80b909536e` |
| 57 | 0.63 | SUSPEITO | Dois… quatro, cinco, seis. Qual falta? | Muito bem, 14 bananas, 2, 4, 5, 6, qual falta? | `96055db6f2fd71d5de36930db55e11553bf245a1` |
| 58 | 0.63 | SUSPEITO | Muito bem! Sereia começa por ésse. | Bem. Seria que eu pensa por S. | `c9d8d85cbcb362e3d3369165eaf0bfeae2bcbfbd` |
| 59 | 0.64 | SUSPEITO | Ouve outra vez: ga-to. | Ou vou-te a ver jogar tu. | `631021e07565ac428c7fbb36bc112202e3865705` |
| 60 | 0.64 | SUSPEITO | Ouve outra vez: p, como em peixe. | Eu como em peixes. | `07828544659eff7764003645f47740deae49b07a` |
| 61 | 0.65 | SUSPEITO | Quase. Lê devagar: ca-sa. | Quase, leite, vacaça | `1fde07ddd5938b995e35f4d5f24f0b11e86d09c2` |
| 62 | 0.65 | SUSPEITO | Ouve outra vez: Pera, pato ou mão. Qual rima com pão? | Ouve outra vez, pera para a tua mão, corre e me acompanhe. | `9c01fbdfa783ff38315628d04bb89133a6f940b5` |
| 63 | 0.66 | SUSPEITO | Aí diz na. Procura outra sílaba. | Aida e Jná procuram outra cinta. | `20b997e6756643cfe23116febf8e70b9d640cf58` |
| 64 | 0.66 | SUSPEITO | Diamante começa por dê. Não é o que procuramos. | Se eu muito penso em perder, não é o que procuramos. | `e33d4bbc834ebd48ce2fdb496b25a2203b927975` |
| 65 | 0.67 | SUSPEITO | Muito bem! Treze bolas. | Muito bem. | `04ce8be006f885139074aa837219dd5588d187fb` |
| 66 | 0.67 | SUSPEITO | Muito bem! Onze bananas. | Onze bananas. | `11f73990b696c4a802dc9d15634117f66a099a98` |
| 67 | 0.67 | SUSPEITO | Muito bem! Um pato. | Muito bem, um pato, uma flor e mais 4. | `1ba115dfab63e6b411f849612bcdbedd42c3e08e` |
| 68 | 0.67 | SUSPEITO | oó | O. | `80f398dbf8edcf30669ca71e461e792a66e3c2e5` |
| 69 | 0.67 | SUSPEITO | cá, za: casa. | Casa, casa. | `afeb847b76ecfa83630d9369620a6fd06c646048` |
| 70 | 0.67 | SUSPEITO | Cão: uma palma! | Que é uma palma. | `b851769da59c688bf2c31d2e707c90e003812705` |
| 71 | 0.67 | SUSPEITO | Quatro joaninhas e mais três. Quantas são ao todo? | 4 joaninhas e mais 3. | `e219a9782aca0f58a636adbd572a9be20a0ed86f` |
| 72 | 0.67 | SUSPEITO | Ouve outra vez: b, como em barco. | B como em barco. | `ec897f92a3362509ef7d8c0a653aa2ca0485b40d` |
| 73 | 0.68 | SUSPEITO | Ioiô. Por que letra começa ioiô? | Eu, eu. Porque a letra começa eu, eu. | `d331e160ccf85b51f6885f13de7aa517873748aa` |
| 74 | 0.68 | SUSPEITO | Ouve outra vez: au-to-car-ro. | Ou vou atravessar o teu carro? | `144812b091b401a4623ab2b221f4b5f2c2d42522` |
| 75 | 0.68 | SUSPEITO | Quatro peixes e mais cinco. Quantos são ao todo? | O palhaço começa por P, encontramos 4 peixes e mais 5, quantos são ao todo? | `aa9254091e38a8322c3244544e5528ca388fe95e` |
| 76 | 0.68 | SUSPEITO | Ouve outra vez: g, como em gorro. | Ou vê como engorro. | `0981eb5fb26a684421c692e370b3e91592981931` |
| 77 | 0.68 | SUSPEITO | Ouve outra vez: Uva, chave ou chapéu. Qual rima com chuva? | Houve outra vez, achava o chapéu. | `c40dc9792a4311464e30cfae57db59666d72eb75` |
| 78 | 0.68 | SUSPEITO | Oito começa por oó. Encontrámos! | 8 começa por O | `e1eb79c90572ebb84668d6bfe04777f9bcceb44f` |
| 79 | 0.69 | SUSPEITO | Qual rima com pão? Pera, pato ou mão. | Corre-me com pão, pera para a tua mão. | `d8832bca7f140823ae23e5d4a2f54cc9c6c82258` |
| 80 | 0.69 | SUSPEITO | Dois carros e mais cinco. Quantos são ao todo? | Estrela começa por E, encontramos 2 carros e mais 5, quantos são ao todo? | `66e97d62adb88ec39197abdfd4e36d63e210cd32` |
| 81 | 0.69 | SUSPEITO | Barco! Muito bem! Barco começa por bê. | Barca começa por B. | `d3488d033f4e85d3f488e5c9b51c9d7ffcefd5fc` |
| 82 | 0.69 | SUSPEITO | Flor começa por éfe. Encontrámos! | O que é que o palhaço começa por F? Encontramos. | `31be187a11590ee00aca9cc19da6c0dd8d69cc70` |
| 83 | 0.70 | SUSPEITO | Onde há mais joaninhas? | Vão dar mais baninhas. | `2cbde3443a616b92487c1b122600aa9615eec0a0` |
| 84 | 0.70 | SUSPEITO | Quase. Lê devagar: da-do. | Quase. Leve-se devagar. | `cf37669f4eae51267dd9c26d22b2339404cf0426` |
| 85 | 0.70 | SUSPEITO | Urso! Muito bem! Urso começa por ú. | urso urso começa por U Obrigado. | `19dd2c00a2455e7b9ae0a769c379a3a5d2eb0781` |
| 86 | 0.70 | SUSPEITO | ele. Letra ele. | Letra L. | `1a80d4ce094320917fcf1746df5b199fe258749c` |
| 87 | 0.70 | SUSPEITO | Muito bem! Três morangos são mais do que um morango. | Também 3 morangos, toma com morango. | `cb17a113a6c5534d350cafc0dd6cfa0ef6b72fee` |
| 88 | 0.70 | SUSPEITO | oh. Letra oh. | Bom, letra. | `d8ffdaf45d39ec8368626f1392c0a1757865a789` |
| 89 | 0.70 | SUSPEITO | Maçã começa por m. | Mas só começo por aí. | `79b9fc79d18a8af2d77cf9250325dba08206b7fe` |
| 90 | 0.70 | SUSPEITO | Uma flor e mais quatro. Quantas são ao todo? | Quantas são ao todo? | `1ba31fece27e6243792dd0766d4930a7bdad85b9` |
| 91 | 0.70 | SUSPEITO | Aí diz la. Procura outra sílaba. | aí deslá, procura outro 5 | `3d0985552ce2acc05afb1d33fafcacaf9c0ca469` |
| 92 | 0.70 | SUSPEITO | Qual rima com gato? Pato, peixe ou bola. | Corre-me com gato. Pato fechou bola. | `644c25e0ac0191e5a7db9257826d8d14e53826b3` |
| 93 | 0.71 | SUSPEITO | Muito bem! Onze patos. | Muito bem, onze patos são nove estrelas. | `c669f12c6592f1d367fce707fe6b4af633bad96e` |
| 94 | 0.71 | SUSPEITO | Muito bem! éfe com oó faz fô, como em fogo. | Muito bem, é ficou um alface-fogo como em fogo. | `960e6f7e144c6acc7d108eb3035ca81558fda7bd` |
| 95 | 0.71 | SUSPEITO | Qual rima com panela? Janela, carro ou uva. | Corre e me acompanhela, janela, carro ou uvo | `c48639ae174af118311b1a6abe316544a15811aa` |
| 96 | 0.71 | SUSPEITO | Ouve outra vez: lll, como em lápis. | Ou vou atravessar com o meu lápis. | `92b56cbf0e10c94f859e4431db5954f8a8502a55` |
| 97 | 0.71 | SUSPEITO | éle com oó faz lô, como em lobo. | Ela com o ovo faz louco, o homem louco. | `d37b5eab9a49280cf54565116003ae7a17754db4` |
| 98 | 0.71 | SUSPEITO | Ouve outra vez: sss, como em sol. | Houve outro em sol. | `74bd9812bbb496ba90d4beba8fa3d5c43f7fb6ce` |
| 99 | 0.71 | SUSPEITO | Sol tem uma palma: sol! | Soltei uma palma, soltei uma palma. | `ebe77f3f9a2a6765f3481abd0fe3c8dd98ad320a` |
| 100 | 0.71 | SUSPEITO | Qual rima com sol? Caracol, lua ou estrela. | Corre-me com sol, cará, com a lua, estrela. | `a76ac2c3d7c19e191786bfa41259816188e71add` |

… e mais 775 suspeitos/vazios (lista completa no jsonl: linhas com `cls != "OK"`).

### Clips sem texto (VAZIO)

| Frase original | Duração (s) | sha1 |
|---|---:|---|
| a | 0.79 | `86f7e437faa5a7fce15d1ddcb9eaeaea377667b8` |
| i | 0.79 | `042dc4512fa3d391c5170cf3aa61e6a638f84342` |
| á | 0.79 | `2b9cc8d86a48fd3e4e76e117b1bd08884ec9691d` |
| é | 0.79 | `bf15be717ac1b080b4f1c456692825891ff5073d` |
| ú | 0.79 | `3f3f9d1ec56f10691c0a6c1f815fc2469861be18` |
| Um | 0.99 | `91bdaa2d048f6fd2ba599568e1096ee08237145e` |
| bo | 0.99 | `dc45fe023482b3b890b5e574e53c1d051f45b1ef` |
| bê | 0.99 | `0aa6b2f1e0459f797615db82b020eafed4c6e49a` |
| bó | 0.99 | `6eec33dafd104d7befb0c50e597f02a165847f09` |
| bô | 0.91 | `46ecc8c9faf3662c94cf5a06cb3a7e12ffe2641f` |
| ca | 0.99 | `1c42c72cf95aa1b76609b585b34baf6b501d713e` |
| co | 0.99 | `87dda20416649f2a6a1b03d4e13d48a80b1a357f` |
| cá | 0.99 | `d2aa5dda138135971036f3a5c5c564c68cbc9615` |
| cê | 0.99 | `7ef67f12674e5dcae2bedf376a6c9378fba832ce` |
| da | 0.99 | `cdd4f874095045f4ae6670038cbbd05fac9d4802` |
| do | 0.99 | `eadcd9bd2a09c75aef04954e6799e50278ee124a` |
| dá | 0.99 | `7b7bdc737ed846b56292e411f3195e166d5e293d` |
| dê | 0.99 | `939e6778382e5cd9238ff15a1adc393b8281453f` |
| fá | 0.99 | `f6af9305c98fa80417e4c959735956c94ef7b5b7` |
| fô | 0.99 | `8a9e96494758c5efee0a58384b77c5f6849110ad` |
| gá | 0.99 | `be92d8aa31b328db3c11db7ca6d2b1dc9179672c` |
| la | 0.99 | `3efd4c0fe185135dd2c584b9698f506803cfaf81` |
| lo | 0.99 | `638e8f0171575864326f06d2a5f8e72287427b15` |
| lô | 0.99 | `942841caff44a741486530b53965097b6650e452` |
| ma | 0.99 | `1382244e1784be148fb78b24983c206ebc95928f` |
| mi | 0.99 | `9c51ad8660eaae45f7965cd83d1f447cf6378547` |
| na | 0.99 | `5efb4ac2212f109ebc889dc2a735f791dfc4119a` |
| no | 0.99 | `fd1286353570c5703799ba76999323b7c7447b06` |
| né | 0.99 | `cb0bb1e0bb41a62d00d47a3f8f466bf1baa9aeb9` |
| pe | 0.99 | `1db828bcd41de75377dce59825af73ae7fca5651` |
| pi | 0.99 | `b02e5b66ace6dc3b459be661062c452b50ea1c13` |
| pá | 0.99 | `1870be099e61fe289015edf4463d0fbd26377922` |
| ró | 0.99 | `2861f10a80ad9f31964e2c50829b8f3076d95b73` |
| ta | 0.99 | `00a6ba21da70f3e781567c43a9a22e8923e617c4` |
| te | 0.99 | `33e9505d12942e8259a3c96fb6f88ed325b95797` |
| to | 0.99 | `4374aaee247fb237ce6c97d5c8d64bbe474d16de` |
| tá | 0.99 | `ada329e198443eae5ac32a4b04d66dbbd811ccb4` |
| tê | 0.99 | `42456854289ffb9bb0180a7a66be07829b6ad41e` |
| vá | 0.99 | `f8dade8d5a92e1bf2977d2683a5725b8160c6c5f` |
| vé | 0.99 | `cabe1a1cd516bf9377cb9b0937f1f3b8a846ac2b` |
| vê | 0.99 | `a4ca9520f4ba8bf215645e92bd7407805458a1bf` |
| za | 0.98 | `85c9baff15217366743dfbda4b499260c0cfffbb` |
| uva | 1.11 | `2d2c2a1400d9792ee9e31ccf1ad8d4d62df049f2` |
| éfe | 1.11 | `de97dc470d31bd73bc80f3e385a4294b14a7683c` |
| éne | 1.11 | `2d866c95b0ca91c2864e698e5a13a994308a722f` |
| Nove | 1.19 | `77155e507ce93675196ef92f933dae1818862b0f` |
| Sete | 1.19 | `ed7aa7ad67be8f1afaa4466785e4b13fba3c0e2e` |
| Três | 1.19 | `3d448fb2fe148a480d4f90871c63b4c855c37796` |
| bola | 1.19 | `2ddb786aae2a2ad6506d1119ac86f1241a35b251` |
| urso | 1.19 | `107c97c451f84c4b8630a2bfefea1857a6e12dc0` |
| érre | 1.19 | `7ffe1bc90a19e43e24c10f3739fd8da5298d9710` |
| ésse | 1.19 | `8441cd5d834b275a70b43c1790cd1fba6c3a40d7` |
| Cinco | 1.27 | `fe9f9a42df78f942d2bace10e12a4dc78eaefb6b` |
| Treze | 1.27 | `1bcf0c0e84af68050f17941e9ef7f94f4cf2c06e` |
| Vinte | 1.27 | `5d96345da560088bdc9793782960e07694ff402b` |
| Quatro | 1.11 | `6205b27cdd5faf73556ab582402d34f23bf62eda` |
| banana | 1.35 | `250e77f12a5ab6972a0895d290c4792f0a326ea8` |
| quatro | 1.35 | `a7943ca9b91c4327c88c76197ec993e714fb1b30` |
| Catorze | 1.39 | `1b75414353f3bc66618be8c30afcce251c3dcb65` |
| Muito bem! | 1.51 | `0a66934e39a451f1999a06a94cd47df3aa081a50` |
| E. Letra E. | 1.47 | `1d7655e78e679992467643cfc8285be81f0056d8` |
| J. Letra J. | 1.47 | `4398d45f4e25050edbfdfd44802370f56ff58ac1` |
| L. Letra L. | 1.47 | `21f5c5d2ad887e6c7e2d8e683d5c3387f574c178` |
| N. Letra N. | 1.47 | `94851b8132c3e7925dfa9554233305e2fb74d150` |
| O. Letra O. | 1.47 | `086568e51d34e6b5cd2ad4a50718c54fc477d8cd` |
| Três maçãs. | 1.55 | `920770b158271c03b8785323348df01c8f046485` |
| í. Letra í. | 1.47 | `2ea448b269cb64c07d3a9ecd004817fa8451d7dc` |
| ó. Letra ó. | 1.47 | `68ddf0f25d2ec8d449cb25c06034224956f67d89` |
| ú. Letra ú. | 1.47 | `60a10e238daa01190644df71699442e4e11562d4` |
| dê. Letra dê. | 1.59 | `1253946a457cb1ecb6164f9ca76a285bb76fb7e3` |
| Faltava o dois. | 1.71 | `a6be4b9436c9cac429a0b219f15bd58b0a238d5e` |
| Mão: uma palma! | 1.67 | `923bdb19feee2b6aa08a351d996957b8c085aacd` |
| Escreveste mota. | 1.75 | `be6632add9ac2d2806e09c0f14d4bff6eacbcfae` |
| Muito bem! Fada. | 1.71 | `9247f1b6056d31cc84a446f9f77882471ce5977c` |
| São nove estrelas. | 1.79 | `c66a918efd05de4109d1ad817a692fe8f555b79f` |
| Aqui há cinco bolas. | 1.87 | `964101bd4e76babf06e6f97341ab6f007bfb9528` |
| Aqui há cinco flores. | 1.87 | `997215d509c0c87f97e1b7f7f7ac7435f73cf27c` |
| Onde está o quadrado? | 1.87 | `b1d6a437e6f365e88bc55bc80a2e687eeef7a0fc` |
| Ouve outra vez: bo-la. | 1.87 | `ac3ccb3850b656bf673c5f13af08c366240b5ba3` |
| Quase. Lê devagar: sol. | 1.91 | `b44fb22bff94715306551a79855342034adff30b` |
| Sete mais três são dez. | 1.91 | `67417ba42a31c80dea63c2d767ed73811860171f` |
| Ouve outra vez: ma-ca-co. | 1.95 | `face88f35e1da1f724d1b32f036782cb5e5418d3` |
| Oito pontos: cinco e três. | 1.99 | `9635d997f78858093d01474cf81a1d8b6426f1e1` |
| Quase. Lê devagar: fo-lha. | 1.99 | `713c26ae525c365c852b4fa82e602c4a617a5ce1` |
| Muito bem! Catorze bananas. | 2.03 | `96028868c61e480a94e6a3f2efcf6d4f9e52b311` |
| Ouve outra vez: bor-bo-le-ta. | 2.07 | `9b5c005007003362fa4fd7064dde0e65233d8c81` |
| Seis, oito… doze. Qual falta? | 2.07 | `bebfef624f84f8b1f6bb8559e55661a26560e3f4` |
| Ouve outra vez: b, como em bola. | 2.11 | `7f610ca369a431d11fb2d80149340f1bdcba8d75` |
| Estrela começa por é. Encontrámos! | 2.35 | `66d3a885ca9cd861587f67af5e5f4207f436bec9` |
| Esse é o dezanove. Procura o vinte. | 2.31 | `96419a72ce97fe7d7ee49fa016c71542037b68f6` |
| Palhaço começa por pê. Encontrámos! | 2.43 | `aa88a68d75e44894e947a80c75074dc185a41159` |
| Qual rima com pato? Flor, carro ou rato. | 2.59 | `921a1f34beaea5b121a1a03596df007ef4547526` |
| Muito bem! O oito é menor do que o vinte. | 2.59 | `ac3a92d4b74b2442b407d5d3ebc76516fb51cb66` |
| Muito bem! O dezasseis é maior do que o um. | 2.71 | `91f590df0abf39dbb07b4a7be62f0df66b7ebace` |
| Muito bem! Sete carros são menos do que dez carros. | 3.31 | `92032512e916285ce1e65fba1d105a4f8fd412b8` |
| Ouve outra vez: Sol, bicicleta ou gato. Qual rima com borboleta? | 4.15 | `91ef86888b4a43e25b6bf95b413b0a061e8578e9` |

### Quase OK (0,90 ≤ ratio < 0,98): 1355 clips

Diferenças pequenas (uma palavra, um «o» a mais, `-` vs `por`); contam como OK.

| Ratio | Frase | ASR | sha1 |
|---:|---|---|---|
| 0.90 | Robô começa por érre. Encontrámos! | Roubou começa por R. Encontramos. | `009eec8027f3f95269e57b7cf32314d46e8785e3` |
| 0.90 | Quase. Lê devagar: fa-da. | Quase, devagar, fada. | `0f9b5e2f21fb297706d1862b7d2c17eecda57af9` |
| 0.90 | Muito bem! O dois é menor do que o catorze. | Bem, o 2 é menor do que o 14. | `10d4d1c0818f9eed2d780c478f1b82f6e5f9d8e8` |
| 0.90 | Qual tem mais sílabas: pé ou pato? | Qual tem mais sílabas? P ou 4? | `1728b71be43f4ace186823ec6d43ebab393b7b43` |
| 0.90 | dé. Letra dé. | D, letra D. | `221c5953868fcd68427fa33057a39989ee99ee66` |
| 0.90 | Qual tem mais sílabas: autocarro ou carro? | Qual tem mais estilos, autocarro ou carro? | `2de00a9b925115c02a7f3aa311545e388f58c501` |
| 0.90 | Ouve outra vez: ffff, como em fogo. | Houve outra vez. Como em fogo. | `347d62d742f5d15c1b31e2880128941fdee11a6d` |
| 0.90 | Bebé começa por bê. Encontrámos! | O bebê começa por B. Encontramos. | `3c627aabb1e5dc03290781c43b87de5ce84ccd29` |
| 0.90 | Sofá começa por ésse. Tenta outra. | Se faz, começa por S. Tenta outra. | `42af53ed883d00f664563b596f448d9a0a4df73f` |
| 0.90 | oó. Letra oó. | O. Letra O. | `42f3d70d7bd6540f5ba58d14126a6cb60f1bb633` |
| 0.90 | Faltava o oito. | Faltava 8. | `46137c4c189ad3aee698ddb1f9df66261a139e6c` |
| 0.90 | Mota começa por éme. Encontrámos! | A mata começa por M, encontramos | `4677acd8948b370fa0362774dff0b26eddfb2514` |
| 0.90 | vé. Letra vé. | V, letra V. | `4f70f32585a2c0fc9e1c3b2aff6d6afd171a238c` |
| 0.90 | D. Letra D. | Dê a letra D. | `56c08afc0f14ee938ce096dea6a86fcadf646ef6` |
| 0.90 | Muito bem! O sete é maior do que o um. | Muito bem, um 7 maior do que 1 | `676010f211f22cfe44df979c90ef006a96609358` |
| 0.90 | té. Letra té. | T, letra T | `8304867dd3ba490233234123a87b7b955baa31fd` |
| 0.90 | Régua começa por érre. Encontrámos! | Regra começa por R, encontramos. | `882b9268370c6c97bc84a6154702bf49a6778f53` |
| 0.90 | Ouve outra vez: sss, como em sapato. | Ou outra vez, como em sapato. | `a02cbc43585882441a8e1ff3c53f7581bbecf3fb` |
| 0.90 | São uma maçã. | Sou uma maçã | `ae30cc117a0bc1e404dd3230806d323ee32a413e` |
| 0.90 | T. Letra T. | Tem letra T | `c7b97c8d5c3634892e0ac0b7ff0e604bb1f74691` |
| 0.90 | Morango tem três palmas: mo-ran-go! | Morango tem 3 palmas morangóis. | `cc3357e967cb55b97384808bdbea0fb40c8bb964` |
| 0.90 | o. Letra o. | Ou letra ou... | `db2da9364380ba2f8bd3222350ed099a0cc82680` |
| 0.90 | Ouve outra vez: d, como em dente. | Ouve outra vez com o meu dente. | `e183c98736d8c3111fa833c88b08e79e982d0f19` |
| 0.90 | Muito bem! O três é menor do que o dezanove. | Bem O 3 é menor do que o 19 | `f36584bea3ab5369a5732ba8a180b36a4178ae18` |
| 0.90 | Ouve outra vez: Bicicleta, gato ou sol. Qual rima com borboleta? | Houve bicicleta, gato ou sol. Qual rima com borboleta? | `3bfdab431e12905c0a157f91203eb3d27cd37e7a` |
| 0.90 | Aí estão dois morangos. Procura um morango. | Eiton, dois morangos. Procura um morango. | `15997228c67cdb0ca1362994bdea5b3fcb133e81` |
| 0.90 | Prenda. Por que letra começa prenda? | Prenda, porque a letra começa a prender. | `92ec20e21ff10d6307c0874bb3ba0916f2d5898c` |
| 0.90 | Muito bem! dê com á faz dá, como em dado. | Muito bem, D com a faz da, comendado | `c3506f3a148ccfbd7beca58c283f3f1bf4038624` |
| 0.90 | Muito bem! Escreveste vaca. | Muito bem. Escreve as vacas. | `2bcd5652991dd2010f3885a0f98c097cb8744e4e` |
| 0.90 | Muito bem! São doze joaninhas. | Muito bem, são 12 vanilhas. | `5b1917dd350bb2666605a429d9ed30aa101e2212` |
| 0.90 | Muito bem! Escreveste ovo. | Muito bem. Escreveste e ouve. | `8725c3c375a3ae88e197ba3d19cc8820631b452b` |
| 0.90 | Muito bem! Escreveste bolo. | Muito bem. Escreveste dobro. | `fa1367de3173b75644b5a55c1f5fa8a2c0c719f7` |
| 0.90 | Guitarra. Por que letra começa guitarra? | Guitarra. Por que a letra começa com a guitarra? | `6a6f917e52733750ce18f1b4f0c68fa485fac47e` |
| 0.90 | Cogumelo. Por que letra começa cogumelo? | cogumelo, porque é que a letra começa cogumelo? | `e7a8dcabe3c19159f328b83342d7044b48cee05e` |
| 0.90 | Ouve outra vez: Unicórnio, urso ou chuva. Qual rima com uva? | Houve outra vez. Um nicosme urso ou chuva. Qual rima com uva? | `ed61daead73d5d8e73298bd427a1c5b6168449fa` |
| 0.90 | São treze joaninhas. | São três joaninhos. | `01712fb0a4920993f3375360499d9b31d7af6071` |
| 0.90 | São dez joaninhas. | São 10 baninhas | `27fd71b4a4b2d3fc1e02beab203378e07b7c1c1a` |
| 0.90 | Dedo começa por d. | D. Começa por D. | `2ae243894eb3bc49de899a829f2cb476905663c4` |
| 0.90 | Aqui há duas flores. | Aqui é 2 flores. | `3c1aee63f6e792f6d488570baa805bff11bba15c` |
| 0.90 | Este é o vinte. Onde estão vinte balões? | Este é o 20. Um destão 20 balões. | `40a23daa58b9fc1cd3fed22564f2ea1e1007d426` |
| 0.90 | Cão! Muito bem! Cão começa por cê. | Então, muito bem, com começa por C. | `605360de1b5fe2ff5c551943f6ce4906462ceca4` |
| 0.90 | Aqui há cinco peixes. | Aqui é 5 peixes | `68d1203f92e96a4ce4e80fe5af975ff01eb3a29b` |
| 0.90 | Escreveste vela. | Descreveste, Bela. | `6c4aad6882118cfa2fac47f0f8ed12c63dfc10af` |
| 0.90 | Panda! Muito bem! Panda começa por pê. | Panda bem. Panda começa por P. | `7efbcbdce240589d4fc5d476b9990e875d155f33` |
| 0.90 | Sandes começa por ésse. Encontrámos! | Santos começa por S. Encontramos. | `a79bc2be62b75acffda0488af17ecc1322159e1d` |
| 0.90 | Ouve outra vez: pé. | Ou outra vez, P? | `beb48e3d1cbaba408181e2bbb92d4b9187520ec0` |
| 0.90 | Muito bem! Cogumelo começa por cê. | Muito bem. Como ele começa por C? | `c9d544a77f50642038464f5bb61d4c22b046ff20` |
| 0.90 | Morango começa por éme. Tenta outra. | Morão começa por M, tenta outro. | `d2ca9fb870d47ab66291fba731f04b53538325c8` |
| 0.90 | Sol começa por s. | Só começa por S. | `d9b0bb82a986a4accd84a11a65c5060423154679` |
| 0.90 | Este é o dezasseis. Onde estão dezasseis joaninhas? | Esta é o 16. Onde estão os 16 joaninhos? | `06a9979992006bde702aaaa3aac6f421c70626db` |
| 0.90 | Aí está o círculo. Procura o retângulo. | Este é o círculo, procura o retângulo | `0db2334856d9e8f0ba4c039d60bcd65af628063b` |
| 0.90 | Oito patos e mais dois. Quantos são ao todo? | Oito pode ser mais dois? Quantos são ao todo? | `18185021c3a881b27d8d815eaede4777b3e83365` |
| 0.90 | Uma maçã e mais sete. Quantas são ao todo? | Uma manceia e mais 7, quantas são ao todo? | `1fb2a5b36f8ad94b72b4753e38bc91562bee6f13` |
| 0.90 | Cão tem uma palma. Procura a que tem mais. | Contei uma palma, procura que tem mais. | `21c2bb11aeab53002a5e673451b19ca451b561dc` |
| 0.90 | Muito bem! O quinze é maior do que o um. | Muito bem, quem é o 15 é maior do que o 1. | `73ff585dee217f9789998d9eea6da6bcc55e7ae4` |
| 0.90 | Aí estão oito estrelas. Procura sete estrelas. | Aiton 8 estrelas, procura 7 estrelas | `794f18bd9056f00f2d4dd02b07bfa441b61d9496` |
| 0.90 | Mão tem uma palma. Procura a que tem mais. | Montei uma palma, procura que tem mais. | `eea125c608871b50d51e98a287dd2da2d1739e03` |
| 0.90 | Qual tem mais sílabas: dinossauro ou banana? | Qual tem mais sílabas de um sauro ou banana? | `5ca09fbf7190e677deec457e39be2d3a369935dc` |
| 0.90 | Quase. Lê devagar: lu-a. | Quase. Ler devagar lua. | `8269228517f5a7311fdc80e0121f3ba26be54305` |
| 0.91 | Muito bem! São dez bananas. | Muito bem, são 10 bananas anos. | `04c7d7210069dfc005a15b109452cda1f50fbc32` |
| … | +1295 | | |

## Erros reais? (para decisão do Rogério — nada foi alterado)

**Nada foi alterado, apagado ou regravado.** O que fica é uma lista de suspeitos para escuta.

- Dos **779 SUSPEITO**, 558 têm similaridade 0,80–0,90 e são sobretudo **paráfrases do ASR**
  (ex.: «Cinco peixes são mais do que quatro peixes.» → `5 peixes são mais de 4 peixes.`),
  não áudio errado. Os números por extenso são a maior fonte de ruído: em 66 clips com um só
  «treze», o ASR escreveu `13` em 40, `três`/`3` em 16 e `treze` em 5 — e os 16 de `três`
  contam como OK porque a similaridade é ≥ 0,90.
- **221 suspeitos com similaridade < 0,80**: sílabas isoladas (`C_juntar`), nomes de letras
  (`A_voz_pais`, `B_letras`) e **deriva de alinhamento** do DP dentro da janela
  (ex.: «Sino começa por ésse. Encontrámos!» → `Houve outra vez.`, ratio 0,27).
- **96 VAZIO**: 46 sílabas isoladas de `C_juntar`, 9 números soltos de `Z_numeros`
  (`Um`…`Vinte`), 7 «X. Letra X.» de `B_letras`, 4 letras de `A_voz_pais`, e 30 de frase
  completa (ex.: «Ouve outra vez: Sol, bicicleta ou gato. Qual rima com borboleta?», 4,15 s).
- **78 clips cujo ASR coincide exatamente (após normalização) com a frase de outro clip**:
  58 são OK e benignos (nomes de letras, números, «Muito bem!» comido pelo ASR). A escutar:
  `Junta as letras para escrever uva.` → «…escrever ovo.» (ratio 0,94 → **OK**),
  `Aí diz ba.` → «Aí diz vá.» (0,93, OK), `Qual tem mais sílabas: borboleta ou pé?` →
  «…ou peixe?» (0,94, OK), `São treze …`/`Treze …` → «três»/«3» (16), `São doze joaninhas.`
  → «São 2 joaninhas.» (0,97, OK), `Três estrelas…` → «6 estrelas…» (0,98, OK).
  Ou seja: erros de **palavra mínima** passam na similaridade ≥ 0,90 — o limiar não os apanha.
- **Não há evidência consistente de MP3 trocados**: os piores casos são coerentes com ASR de
  sílaba/normalização ou deriva de alinhamento. As categorias com pior taxa OK são as de fala
  clonada/silábica: `A_voz_pais` 50,0 %, `C_juntar` 59,4 %, `K_comeca` 58,6 %, `L_rimar` 69,1 %,
  `M_ler` 69,7 % — a normalização ainda não cobre bem nomes de letras e sílabas.
- **Proposta:** escuta amostral dos piores suspeitos de frase completa + os casos de palavra
  mínima acima (sobretudo `uva`/`ovo`) antes de decidir se algum MP3 precisa de regravação.
  Por agora, nada a regravar.

## Como reproduzir

```bash
# 1) transcrições (retomável; salta sha1 já presentes no jsonl)
env -u PYTHONPATH <venv-com-faster-whisper>/bin/python3 tools/audio/asr_qa.py run \
    --out docs/audit/audio-asr-2026-12-17.jsonl
# 2) relatório
python3 tools/audio/asr_qa.py report \
    --jsonl docs/audit/audio-asr-2026-12-17.jsonl --out docs/audit/audio-asr-qa-2026-12-17.md
```

Venv desta execução: `~/.hermes/installs/1915ff20d996bfef/environments/ce8f57bfeb0743afbb4eb5c7bb329558/venv`
(`faster-whisper 1.2.1`; modelo `large-v3` em cache local `~/.cache/huggingface/hub/models--Systran--
faster-whisper-large-v3`, ~3 GB).
