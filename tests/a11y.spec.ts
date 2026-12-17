import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import {
  abrirConfig,
  completarOnb,
  gotoFirstRun,
  gotoHome,
  longPress,
  mockApi,
  openParents,
  responderCompanhia,
  startGame,
  stubVoz,
} from './helpers'

const GRAVES = new Set(['critical', 'serious'])
const OUT = join(process.cwd(), 'docs', 'audit')

async function auditar(page: Page, nome: string, projecto: string) {
  const resultados = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
    .analyze()

  mkdirSync(OUT, { recursive: true })
  writeFileSync(
    join(OUT, `axe-playwright-${nome}-${projecto}.json`),
    JSON.stringify(resultados, null, 2) + '\n',
  )

  // 0 violações em todos os níveis, não só nas graves
  const todas = resultados.violations
    .map(
      (v) =>
        `[${v.impact}] ${v.id}: ${v.help}\n` +
        v.nodes.map((n) => `  ${n.target.join(' ')} — ${n.failureSummary}`).join('\n'),
    )
    .join('\n\n')
  expect(resultados.violations, `${nome}: violações axe\n${todas}`).toEqual([])

  const graves = resultados.violations.filter((v) => GRAVES.has(v.impact ?? ''))
  expect(graves, `${nome}: violações critical/serious`).toEqual([])
}

test.describe('Acessibilidade (axe)', () => {
  test('página inicial sem violações', async ({ page }, testInfo) => {
    await gotoHome(page)
    await auditar(page, 'home', testInfo.project.name)
  })

  test('roda dentada e conta de adulto sem violações', async ({ page }, testInfo) => {
    await gotoHome(page)
    await abrirConfig(page)
    await auditar(page, 'conta', testInfo.project.name)
  })

  test('painel dos pais sem violações', async ({ page }, testInfo) => {
    await gotoHome(page)
    await openParents(page)
    await auditar(page, 'pais', testInfo.project.name)
  })

  test('questionário: os três passos sem violações', async ({ page }, testInfo) => {
    const p = testInfo.project.name
    await gotoFirstRun(page)
    // passo 1 tem as quatro opções (uma, duas, três, quatro crianças)
    await expect(page.locator('.onbOpcoes input[type=radio]')).toHaveCount(4)
    await auditar(page, 'onb-1', p)

    await page.locator('#onbSeguir').click()
    await auditar(page, 'onb-2', p)

    await page.locator('#onbSeguir').click()
    await auditar(page, 'onb-3', p)
  })

  test('modo, escolha de jogadores, ronda de companhia e ecrã final sem violações', async ({ page }, testInfo) => {
    const p = testInfo.project.name
    await stubVoz(page)
    await gotoFirstRun(page)
    await completarOnb(page, { nomes: ['Xavier', 'Maria'], sexos: ['m', 'f'] })

    // ecrã de modo (jogo → quem vai jogar?)
    await page.locator('#entrada a[href="#letras"]').click()
    await expect(page.locator('#modo')).toBeVisible()
    await auditar(page, 'companhia-modo', p)

    // escolha de quem joga no modo companhia
    await page.locator('#modoCompanhia').click()
    await expect(page.locator('#companhia')).toBeVisible()
    await auditar(page, 'companhia-escolha', p)

    // ronda de companhia (5 rondas cada, por turnos)
    await page.locator('#quemComecar').click()
    await expect(page.locator('#jogo')).toBeVisible()
    await auditar(page, 'companhia', p)

    for (let r = 0; r < 10; r++) await responderCompanhia(page, 'letras', r % 4 === 0 || r % 4 === 3)
    await expect(page.locator('#dueloFim')).toBeVisible()
    await expect(page.locator('#dueloFimTitulo')).toHaveText('O Xavier ganhou!')
    await auditar(page, 'companhia-fim', p)
  })

  test('memória e formas sem violações', async ({ page }, testInfo) => {
    const p = testInfo.project.name
    await stubVoz(page)
    await gotoHome(page)

    // Memória: tabuleiro fechado e o estado de duas cartas abertas
    await startGame(page, 'memoria')
    await auditar(page, 'memoria', p)
    const cartas = page.locator('#opcoes .memCarta')
    const itens = await cartas.evaluateAll((els) =>
      els.map((e) => e.getAttribute('data-item') ?? ''),
    )
    const outro = itens.findIndex((x) => x !== itens[0])
    await cartas.nth(0).click()
    await cartas.nth(outro).click()
    await auditar(page, 'memoria-abertas', p)

    // Formas: ronda normal e depois uma resposta errada
    await page.locator('#casa').click()
    await expect(page.locator('#menu')).toBeVisible()
    await page.locator('#jogos button[data-jogo="formas"]').click()
    await expect(page.locator('#jogo')).toBeVisible()
    await auditar(page, 'formas', p)

    const pergunta = (await page.locator('#legenda').textContent()) ?? ''
    await page.locator('#opcoes .formaCarta').evaluateAll((els, q) => {
      const alvo = els.findIndex((e) => q.includes(e.getAttribute('aria-label') ?? '\u0000'))
      const errado = els[alvo === 0 ? 1 : 0] as HTMLElement | undefined
      errado?.click()
    }, pergunta)
    await auditar(page, 'formas-erro', p)
  })

  test('Bater Palmas: ronda normal e resposta errada sem violações', async ({ page }, testInfo) => {
    const p = testInfo.project.name
    await stubVoz(page)
    await gotoHome(page)
    await startGame(page, 'palmas')
    await auditar(page, 'palmas', p)

    // uma resposta errada: a opção fica desativada e a dica aparece
    const silabas = await page.locator('#cena .palmasPalavra').getAttribute('data-silabas')
    await page
      .locator(`#opcoes .palmaNum:not([data-palmas="${silabas}"])`)
      .first()
      .click()
    await auditar(page, 'palmas-erro', p)
  })

  test('Começa Por…: ronda normal e resposta errada sem violações', async ({ page }, testInfo) => {
    const p = testInfo.project.name
    await stubVoz(page)
    await gotoHome(page)
    await startGame(page, 'comeca')
    await auditar(page, 'comeca', p)

    // uma resposta errada: a opção fica desativada, a palavra aparece e a dica é dita
    const som = await page.locator('#opcoes').getAttribute('data-som')
    await page
      .locator(`#opcoes .somCarta:not([data-som="${som}"])`)
      .first()
      .click()
    await auditar(page, 'comeca-erro', p)
  })

  test('Rimar: ronda normal e resposta errada sem violações', async ({ page }, testInfo) => {
    const p = testInfo.project.name
    await stubVoz(page)
    await gotoHome(page)
    await startGame(page, 'rimar')
    await auditar(page, 'rimar', p)

    // uma resposta errada: a opção fica desativada e a dica é dita
    await page.locator('#opcoes .rimaOpt[data-rima="0"]').first().click()
    await auditar(page, 'rimar-erro', p)
  })

  test('Lê e Escolhe: ronda normal e resposta errada sem violações', async ({ page }, testInfo) => {
    const p = testInfo.project.name
    await stubVoz(page)
    await gotoHome(page)
    await startGame(page, 'ler')
    await auditar(page, 'ler', p)

    // uma resposta errada: a opção fica desativada, a leitura devagar aparece e a dica é dita
    await page.locator('#opcoes .lerOpt[data-certo="0"]').first().click()
    await auditar(page, 'ler-erro', p)
  })

  test('Pontinhos: ronda normal e resposta errada sem violações', async ({ page }, testInfo) => {
    const p = testInfo.project.name
    // gerador determinístico: no nível 4 sai 8 = cinco e três (dois grupos, com dica à vista)
    await page.addInitScript((seed) => {
      let a = seed >>> 0
      Math.random = () => {
        a = (a + 0x6d2b79f5) | 0
        let t = Math.imul(a ^ (a >>> 15), 1 | a)
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296
      }
    }, 8)
    await stubVoz(page)
    await gotoHome(page)
    await startGame(page, 'pontinhos')
    await auditar(page, 'pontinhos', p)

    // nível 4 (ten-frame): uma resposta errada deixa à vista a dica dos grupos (5 + 3)
    await longPress(page, page.locator('#nivel'))
    await expect(page.locator('#nivelPainel')).toBeVisible()
    await expect(page.locator('#nivelLista button')).toHaveCount(4)
    await page.locator('#nivelLista button').nth(3).click()
    await expect(page.locator('#nivelPainel')).toBeHidden()
    await expect(page.locator('#cena .pontosCartao')).toHaveAttribute('data-padrao', 'tenframe')
    await page.locator('#opcoes .pontosOpt[data-certo="0"]').first().click()
    await expect(page.locator('#cena .pontosDica')).toHaveCount(1)
    await auditar(page, 'pontinhos-erro', p)
  })

  test('Qual Falta?: ronda normal e resposta errada sem violações', async ({ page }, testInfo) => {
    const p = testInfo.project.name
    await stubVoz(page)
    await gotoHome(page)
    await startGame(page, 'falta')
    await auditar(page, 'falta', p)

    // uma resposta errada: a opção fica desativada e a dica entre os vizinhos aparece
    await page.locator('#opcoes .faltaOpt[data-certo="0"]').first().click()
    await expect(page.locator('#cena .faltaDica')).toHaveCount(1)
    await auditar(page, 'falta-erro', p)
  })

  test('quatro crianças: questionário, «Quem joga?» a 4 e ronda de companhia sem violações', async ({
    page,
  }, testInfo) => {
    const p = testInfo.project.name
    await stubVoz(page)
    await gotoFirstRun(page)

    // passo 1 com «Quatro crianças» escolhida (as quatro opções à vista)
    await expect(page.locator('.onbOpcoes input[type=radio]')).toHaveCount(4)
    await page.getByRole('radio', { name: 'Quatro crianças' }).check()
    await auditar(page, 'onb-quatro-1', p)

    await page.locator('#onbSeguir').click()
    for (const [i, nome] of ['Xavier', 'Maria', 'Rita', 'João'].entries()) {
      await page.locator(`#onbNome${i}`).fill(nome)
    }
    await auditar(page, 'onb-quatro-2', p)

    await page.locator('#onbSeguir').click()
    await expect(page.locator('.onbIdade')).toHaveCount(4)
    await auditar(page, 'onb-quatro-3', p)

    await page.locator('#onbSeguir').click()
    await expect(page.locator('#inicio')).toBeVisible()

    // «Quem joga?» com as quatro crianças selecionadas
    await page.locator('#entrada a[href="#letras"]').click()
    await expect(page.locator('#modo')).toBeVisible()
    await page.locator('#modoCompanhia').click()
    await expect(page.locator('#companhia')).toBeVisible()
    await expect(page.locator('#quemLista .quemJogador')).toHaveCount(4)
    await auditar(page, 'companhia-4', p)

    // ronda de companhia com 4 jogadores no placar
    await page.locator('#quemComecar').click()
    await expect(page.locator('#jogo')).toBeVisible()
    await expect(page.locator('#placarJogo .placarItem')).toHaveCount(4)
    await auditar(page, 'companhia-4-ronda', p)
  })

  test('ranking, conta online e diálogos sem violações', async ({ page }, testInfo) => {
    const p = testInfo.project.name
    const api = await mockApi(page, {
      ranking: {
        geral: [
          { posicao: 1, nome: 'Lia', avatar: '🦉', total: 7 },
          { posicao: 2, nome: 'Rui', total: 4 },
        ],
        letras: [],
      },
    })
    await gotoHome(page)
    await page.locator('#rankBtn').click()
    await expect(page.locator('#ranking')).toBeVisible()
    await expect(page.locator('#rankLista .rankItem')).toHaveCount(2)
    await auditar(page, 'ranking-dados', p)

    // estado vazio
    await page.locator('#rankJogo').selectOption('letras')
    await expect(page.locator('#rankEstado')).toHaveText('Ainda não há pontuações.')
    await auditar(page, 'ranking-vazio', p)

    // estado de erro + botão «Tentar outra vez»
    api.estado.rankingErro = true
    await page.locator('#rankJogo').selectOption('geral')
    await expect(page.locator('#rankEstado')).toHaveText('Sem ligação. Tenta outra vez.')
    await expect(page.locator('#rankRetry')).toBeVisible()
    await auditar(page, 'ranking-erro', p)
    api.estado.rankingErro = false
    await page.locator('#rankVoltar').click()
    await expect(page.locator('#inicio')).toBeVisible()

    // painel dos pais: secção «Conta online» e diálogos criar/entrar
    await openParents(page)
    await expect(page.locator('#contaOnline .contaRow')).toHaveCount(2)
    await auditar(page, 'pais-conta', p)
    const linha0 = page.locator('#contaOnline .contaRow').first()
    await linha0.locator('button[data-conta="criar"]').click()
    await expect(page.locator('#dlgCriar')).toBeVisible()
    await auditar(page, 'conta-criar', p)
    await page.locator('#criarCancelar').click()
    await linha0.locator('button[data-conta="entrar"]').click()
    await expect(page.locator('#dlgEntrar')).toBeVisible()
    await auditar(page, 'conta-entrar', p)
    await page.locator('#entrarCancelar').click()

    // conta ligada: botões Sair e Apagar conta
    await linha0.locator('button[data-conta="criar"]').click()
    await page.locator('#criarNome').fill('Lia')
    await page.locator('#criarPin').fill('4821')
    await page.locator('#criarPin2').fill('4821')
    await page.locator('#criarOk').click()
    await expect(page.locator('#dlgCriar')).toBeHidden()
    await expect(linha0.locator('.contaEstado')).toHaveText('conta: Lia')
    await auditar(page, 'pais-conta-ligada', p)
  })
})
