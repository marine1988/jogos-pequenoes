import { expect, test } from '@playwright/test'
import {
  ONB_KEY,
  STATE_KEY,
  completarOnb,
  gotoFirstRun,
  gotoHome,
  openParents,
  startGame,
} from './helpers'

test.describe('Onboarding (primeira utilização)', () => {
  test('três passos: quantas crianças, nomes e idade; depois a página inicial', async ({ page }) => {
    await gotoFirstRun(page)

    await expect(page.locator('#onbTitulo')).toHaveText('Vamos começar?')
    await expect(page.locator('#onbPasso')).toHaveText('Passo 1 de 3')
    // o passo é anunciado na região aria-live
    await expect(page.locator('#vivo')).toContainText('Quantas crianças vão jogar?')
    // duas crianças é a escolha por omissão
    await expect(page.getByRole('radio', { name: 'Duas crianças' })).toBeChecked()
    await expect(page.locator('#onbVoltar')).toBeHidden()

    await page.getByRole('radio', { name: 'Duas crianças' }).check()
    await page.locator('#onbSeguir').click()

    // passo 2: dois nomes, pré-preenchidos com "Criança 1"/"Criança 2"
    await expect(page.locator('#onbPasso')).toHaveText('Passo 2 de 3')
    await expect(page.locator('#onbCorpo input[type=text]')).toHaveCount(2)
    await expect(page.locator('#onbNome0')).toHaveAttribute('placeholder', 'Criança 1')
    await expect(page.locator('#onbNome1')).toHaveAttribute('placeholder', 'Criança 2')
    await expect(page.locator('#onbNome0')).toHaveValue('')
    await page.locator('#onbNome0').fill('Xavier')
    await page.locator('#onbNome1').fill('Maria')
    await page.locator('.onbPessoa').nth(1).locator('button[data-sexo="f"]').click()

    await page.locator('#onbSeguir').click()
    await expect(page.locator('#onbPasso')).toHaveText('Passo 3 de 3')
    // uma idade por criança: 3 opções para cada uma
    await expect(page.locator('.onbIdade')).toHaveCount(2)
    await expect(page.locator('#onbCorpo input[type=radio]')).toHaveCount(6)
    await expect(page.locator('.onbIdade').nth(0)).toContainText('Xavier')
    await expect(page.locator('.onbIdade').nth(1)).toContainText('Maria')
    await expect(
      page.locator('.onbIdade').nth(0).getByRole('radio', { name: '5 a 6 anos' }),
    ).toBeChecked()
    await expect(page.locator('#onbSeguir')).toHaveText('Começar a jogar')

    // Xavier tem 7 anos, a Maria tem 4: cada um fica na sua faixa
    await page
      .locator('.onbIdade')
      .nth(0)
      .getByRole('radio', { name: '7 anos ou mais' })
      .check()
    await page.locator('.onbIdade').nth(1).getByRole('radio', { name: '3 a 4 anos' }).check()
    await page.locator('#onbSeguir').click()

    // página inicial
    await expect(page.locator('#inicio')).toBeVisible()
    await expect(page.locator('#onboarding')).toBeHidden()
    await expect(page.locator('#entrada a[data-jogo]')).toHaveCount(14)
    await expect(page.locator('#entrada a[data-duelo]')).toHaveCount(0)

    // ficou tudo guardado no aparelho
    const estado = await page.evaluate(
      (k) => JSON.parse(localStorage.getItem(k) ?? 'null'),
      STATE_KEY,
    )
    expect(estado.players).toHaveLength(2)
    expect(estado.players[0].name).toBe('Xavier')
    expect(estado.players[1].name).toBe('Maria')
    expect(estado.players[1].sexo).toBe('f')
    expect(estado.players[0].faixa).toBe('7+')
    expect(estado.players[1].faixa).toBe('3-4')
    // a idade de cada criança é o ponto de partida da dificuldade dela
    expect(estado.players[0].g.letras.level).toBe(3)
    expect(estado.players[0].ge.letras.level).toBe(3)
    expect(estado.players[1].g.letras.level).toBe(1)
    expect(estado.players[1].ge.letras.level).toBe(1)
    expect(await page.evaluate((k) => localStorage.getItem(k), ONB_KEY)).toBe('1')

    // e sobrevive a um recarregamento, sem voltar a perguntar nada
    await page.reload({ waitUntil: 'load' })
    await expect(page.locator('#inicio')).toBeVisible()
    await expect(page.locator('#onboarding')).toBeHidden()
    await openParents(page)
    await expect(page.locator('#nome0')).toHaveValue('Xavier')
    await expect(page.locator('#nome1')).toHaveValue('Maria')
  })

  test('uma criança: um só nome e sem cartão de Duelo', async ({ page }) => {
    await gotoFirstRun(page)
    await page.getByRole('radio', { name: 'Uma criança' }).check()
    await page.locator('#onbSeguir').click()

    // com uma criança há um só campo de nome
    await expect(page.locator('#onbCorpo input[type=text]')).toHaveCount(1)
    await page.locator('#onbNome0').fill('Rita')
    await page.locator('#onbSeguir').click()
    await page.getByRole('radio', { name: '3 a 4 anos' }).check()
    await page.locator('#onbSeguir').click()

    await expect(page.locator('#inicio')).toBeVisible()
    await expect(page.locator('#entrada a[data-jogo]')).toHaveCount(14)
    // o Duelo precisa de dois jogadores
    await expect(page.locator('#entrada a[data-duelo]')).toHaveCount(0)

    const estado = await page.evaluate(
      (k) => JSON.parse(localStorage.getItem(k) ?? 'null'),
      STATE_KEY,
    )
    expect(estado.players).toHaveLength(1)
    expect(estado.players[0].name).toBe('Rita')
    expect(estado.players[0].faixa).toBe('3-4')
    expect(estado.players[0].g.letras.level).toBe(1)

    // com um jogador a app entra no jogo sem perguntar quem joga
    await startGame(page, 'letras')
    await expect(page.locator('#escolha')).toBeHidden()
    await expect(page.locator('#quem')).toContainText('Rita')
  })

  test('quatro crianças: quatro opções no passo 1, quatro nomes e quatro idades', async ({ page }) => {
    await gotoFirstRun(page)

    // passo 1: uma, duas, três ou quatro crianças (setas do teclado incluídas)
    const opcoes = page.locator('.onbOpcoes input[type=radio]')
    await expect(opcoes).toHaveCount(4)
    await expect(page.getByRole('radio', { name: 'Três crianças' })).toBeVisible()
    await expect(page.getByRole('radio', { name: 'Quatro crianças' })).toBeVisible()
    await page.keyboard.press('ArrowRight')
    await expect(page.getByRole('radio', { name: 'Três crianças' })).toBeChecked()
    await page.keyboard.press('ArrowRight')
    await expect(page.getByRole('radio', { name: 'Quatro crianças' })).toBeChecked()
    await page.locator('#onbSeguir').click()

    // passo 2: quatro campos de nome (o 4.º com «Criança 4» por omissão)
    await expect(page.locator('.onbPessoa')).toHaveCount(4)
    await expect(page.locator('#onbCorpo input[type=text]')).toHaveCount(4)
    await expect(page.locator('#onbNome3')).toHaveAttribute('placeholder', 'Criança 4')
    await page.locator('#onbNome0').fill('Xavier')
    await page.locator('#onbNome1').fill('Maria')
    await page.locator('#onbNome2').fill('Rita')
    await page.locator('.onbPessoa').nth(1).locator('button[data-sexo="f"]').click()
    await page.locator('.onbPessoa').nth(2).locator('button[data-sexo="f"]').click()
    await page.locator('#onbSeguir').click()

    // passo 3: quatro blocos de idade (3 opções cada)
    await expect(page.locator('#onbPasso')).toHaveText('Passo 3 de 3')
    await expect(page.locator('.onbIdade')).toHaveCount(4)
    await expect(page.locator('#onbCorpo input[type=radio]')).toHaveCount(12)
    await expect(page.locator('.onbIdade').nth(3)).toContainText('Criança 4')
    await page.locator('.onbIdade').nth(0).getByRole('radio', { name: '7 anos ou mais' }).check()
    await page.locator('.onbIdade').nth(3).getByRole('radio', { name: '3 a 4 anos' }).check()
    await page.locator('#onbSeguir').click()

    await expect(page.locator('#inicio')).toBeVisible()
    const estado = await page.evaluate(
      (k) => JSON.parse(localStorage.getItem(k) ?? 'null'),
      STATE_KEY,
    )
    expect(estado.players).toHaveLength(4)
    expect(estado.players.map((p: { name: string }) => p.name)).toEqual([
      'Xavier',
      'Maria',
      'Rita',
      '',
    ])
    expect(estado.players.map((p: { faixa: string }) => p.faixa)).toEqual([
      '7+',
      '5-6',
      '5-6',
      '3-4',
    ])
    // o nome por omissão continua «Criança 4»
    await openParents(page)
    await expect(page.locator('#nome3')).toHaveAttribute('placeholder', 'Criança 4')
    await expect(page.locator('#pj input')).toHaveCount(4)
    await expect(page.locator('#addJog')).toBeHidden()
  })

  test('três crianças: voltar atrás mantém os nomes e reduz o número de campos', async ({
    page,
  }) => {
    await gotoFirstRun(page)
    await page.getByRole('radio', { name: 'Quatro crianças' }).check()
    await page.locator('#onbSeguir').click()
    await page.locator('#onbNome0').fill('Xavier')
    await page.locator('#onbNome1').fill('Maria')
    await page.locator('#onbNome2').fill('Rita')

    await page.locator('#onbVoltar').click()
    await page.getByRole('radio', { name: 'Três crianças' }).check()
    await page.locator('#onbSeguir').click()
    await expect(page.locator('#onbCorpo input[type=text]')).toHaveCount(3)
    await expect(page.locator('#onbNome0')).toHaveValue('Xavier')
    await expect(page.locator('#onbNome1')).toHaveValue('Maria')
    await expect(page.locator('#onbNome2')).toHaveValue('Rita')
    await page.locator('#onbSeguir').click()

    await expect(page.locator('.onbIdade')).toHaveCount(3)
    await page.locator('.onbIdade').nth(2).getByRole('radio', { name: '7 anos ou mais' }).check()
    await page.locator('#onbSeguir').click()

    await expect(page.locator('#inicio')).toBeVisible()
    const estado = await page.evaluate(
      (k) => JSON.parse(localStorage.getItem(k) ?? 'null'),
      STATE_KEY,
    )
    expect(estado.players).toHaveLength(3)
    expect(estado.players.map((p: { name: string }) => p.name)).toEqual(['Xavier', 'Maria', 'Rita'])
    expect(estado.players[2].faixa).toBe('7+')
  })

  test('três crianças: «Três crianças» no passo 1 cria três nomes, três idades e três jogadores', async ({
    page,
  }) => {
    await gotoFirstRun(page)
    await page.getByRole('radio', { name: 'Três crianças' }).check()
    await page.locator('#onbSeguir').click()

    await expect(page.locator('.onbPessoa')).toHaveCount(3)
    await expect(page.locator('#onbCorpo input[type=text]')).toHaveCount(3)
    await expect(page.locator('#onbNome2')).toHaveAttribute('placeholder', 'Criança 3')
    await page.locator('#onbNome0').fill('Xavier')
    await page.locator('#onbNome1').fill('Maria')
    await page.locator('#onbNome2').fill('Rita')
    await page.locator('.onbPessoa').nth(2).locator('button[data-sexo="f"]').click()
    await page.locator('#onbSeguir').click()

    await expect(page.locator('#onbPasso')).toHaveText('Passo 3 de 3')
    await expect(page.locator('.onbIdade')).toHaveCount(3)
    await expect(page.locator('#onbCorpo input[type=radio]')).toHaveCount(9)
    await page.locator('.onbIdade').nth(0).getByRole('radio', { name: '7 anos ou mais' }).check()
    await page.locator('.onbIdade').nth(2).getByRole('radio', { name: '3 a 4 anos' }).check()
    await page.locator('#onbSeguir').click()

    await expect(page.locator('#inicio')).toBeVisible()
    const estado = await page.evaluate(
      (k) => JSON.parse(localStorage.getItem(k) ?? 'null'),
      STATE_KEY,
    )
    expect(estado.players).toHaveLength(3)
    expect(estado.players.map((p: { name: string }) => p.name)).toEqual(['Xavier', 'Maria', 'Rita'])
    expect(estado.players.map((p: { faixa: string }) => p.faixa)).toEqual(['7+', '5-6', '3-4'])
    expect(estado.players[2].sexo).toBe('f')
    await openParents(page)
    await expect(page.locator('#pj input')).toHaveCount(3)
    await expect(page.locator('#addJog')).toBeVisible()
  })

  test('completarOnb(n): 1, 2, 3 e 4 crianças criam exatamente n jogadores', async ({ page }) => {
    for (const n of [1, 2, 3, 4] as const) {
      await page.goto('/', { waitUntil: 'load' })
      await page.evaluate(() => localStorage.clear())
      await page.reload({ waitUntil: 'load' })
      await expect(page.locator('#onboarding')).toBeVisible()

      const nomes = Array.from({ length: n }, (_, i) => `Filho${i + 1}`)
      await completarOnb(page, { n, nomes, faixa: '3-4' })
      await expect(page.locator('#inicio')).toBeVisible()

      const estado = await page.evaluate(
        (k) => JSON.parse(localStorage.getItem(k) ?? 'null'),
        STATE_KEY,
      )
      expect(estado.players, `completarOnb(${n})`).toHaveLength(n)
      expect(estado.players.map((p: { name: string }) => p.name)).toEqual(nomes)
      expect(estado.players.every((p: { faixa: string }) => p.faixa === '3-4')).toBe(true)
      expect(estado.players.every((p: { g: { letras: { level: number } } }) => p.g.letras.level === 1)).toBe(
        true,
      )
    }
  })

  test('Saltar usa os valores por omissão e não volta a aparecer', async ({ page }) => {
    await gotoFirstRun(page)
    await page.locator('#onbSaltar').click()

    await expect(page.locator('#inicio')).toBeVisible()
    const estado = await page.evaluate(
      (k) => JSON.parse(localStorage.getItem(k) ?? 'null'),
      STATE_KEY,
    )
    expect(estado.players).toHaveLength(2)
    expect(estado.players.map((p: { name: string }) => p.name)).toEqual(['', ''])
    expect(estado.players.map((p: { faixa: string }) => p.faixa)).toEqual(['5-6', '5-6'])
    expect(await page.evaluate((k) => localStorage.getItem(k), ONB_KEY)).toBe('1')
    // sem nomes, os jogadores são apresentados como "Criança 1"/"Criança 2"
    await expect(page.locator('#entrada a[data-jogo]')).toHaveCount(14)
    await expect(page.locator('#entrada a[data-duelo]')).toHaveCount(0)

    await page.reload({ waitUntil: 'load' })
    await expect(page.locator('#inicio')).toBeVisible()
    await expect(page.locator('#onboarding')).toBeHidden()
  })

  test('nomes: 12 caracteres no máximo, acentos aceites e HTML escapado', async ({ page }) => {
    await gotoFirstRun(page)
    await page.locator('#onbSeguir').click()

    await expect(page.locator('#onbNome0')).toHaveAttribute('maxlength', '12')

    // um nome comprido é cortado nas 12 letras
    await page.locator('#onbNome0').fill('ABCDEFGHIJKLMNOPQRST')
    await expect(page.locator('#onbNome0')).toHaveValue('ABCDEFGHIJKL')

    // acentos ficam como estão; HTML fica como texto
    await page.locator('#onbNome0').fill('Zoé')
    await page.locator('#onbNome1').fill('<b>Ana</b>')
    await page.locator('#onbSeguir').click()
    await page.locator('#onbSeguir').click()
    await expect(page.locator('#inicio')).toBeVisible()

    const estado = await page.evaluate(
      (k) => JSON.parse(localStorage.getItem(k) ?? 'null'),
      STATE_KEY,
    )
    expect(estado.players[0].name).toBe('Zoé')
    expect(estado.players[1].name).toBe('<b>Ana</b>')

    // no ecrã de modo escolhe-se «Sozinho» e depois o ecrã de escolha de jogador
    // mostra o nome tal e qual, sem criar elementos
    await page.locator('#entrada a[href="#letras"]').click()
    await expect(page.locator('#modo')).toBeVisible()
    await page.locator('#modoSozinho').click()
    await expect(page.locator('#escolha')).toBeVisible()
    await expect(page.locator('#jogadores')).toContainText('<b>Ana</b>')
    expect(await page.locator('#jogadores b').count(), 'HTML do nome não pode ser interpretado').toBe(0)
  })

  test('teclado: o foco entra no primeiro controlo e o Enter avança de passo', async ({ page }) => {
    await gotoFirstRun(page)

    // o foco começa na opção já escolhida do primeiro passo
    await expect(page.getByRole('radio', { name: 'Duas crianças' })).toBeFocused()

    // as setas mudam a escolha dentro do grupo de rádios
    await page.keyboard.press('ArrowLeft')
    await expect(page.getByRole('radio', { name: 'Uma criança' })).toBeChecked()

    // o Enter submete o formulário e passa ao passo seguinte
    await page.keyboard.press('Enter')
    await expect(page.locator('#onbPasso')).toHaveText('Passo 2 de 3')
    await expect(page.locator('#onbNome0')).toBeFocused()

    await page.keyboard.type('Ana')
    await page.locator('#onbSeguir').click()
    await expect(page.getByRole('radio', { name: '5 a 6 anos' })).toBeFocused()
  })

  test('em inglês (?lang=en) o questionário também está traduzido', async ({ page }) => {
    await gotoFirstRun(page, '?lang=en')

    await expect(page.locator('#onbTitulo')).toHaveText('Shall we start?')
    await expect(page.locator('#onbPasso')).toHaveText('Step 1 of 3')
    await expect(page.getByRole('radio', { name: 'Two children' })).toBeChecked()
    // as quatro opções também existem em inglês
    await expect(page.locator('.onbOpcoes input[type=radio]')).toHaveCount(4)
    await expect(page.getByRole('radio', { name: 'One child' })).toBeVisible()
    await expect(page.getByRole('radio', { name: 'Three children' })).toBeVisible()
    await expect(page.getByRole('radio', { name: 'Four children' })).toBeVisible()

    await page.locator('#onbSeguir').click()
    await expect(page.locator('#onbNome0')).toHaveAttribute('placeholder', 'Child 1')
    await page.locator('#onbSeguir').click()
    await expect(page.locator('#onbSeguir')).toHaveText('Start playing')
    await page.locator('#onbSeguir').click()

    await expect(page.locator('#inicio')).toBeVisible()
    await expect(page.locator('#inicio .sub')).toContainText('Games for curious kids')
    await expect(page.locator('#entrada a[href="#letras"]')).toContainText('Letter Hunt')
    await expect(page.locator('#entrada a[data-duelo]')).toHaveCount(0)
  })

  test('em inglês: escolher «Four children» cria quatro crianças com nomes e idades', async ({
    page,
  }) => {
    await gotoFirstRun(page, '?lang=en')
    await page.getByRole('radio', { name: 'Four children' }).check()
    await page.locator('#onbSeguir').click()
    await expect(page.locator('.onbPessoa')).toHaveCount(4)
    await expect(page.locator('#onbNome3')).toHaveAttribute('placeholder', 'Child 4')
    for (let i = 0; i < 4; i++) await page.locator(`#onbNome${i}`).fill(['Xavier', 'Maria', 'Rita', 'João'][i])
    await page.locator('#onbSeguir').click()
    await expect(page.locator('#onbCorpo input[type=radio]')).toHaveCount(12)
    await page.locator('.onbIdade').nth(0).getByRole('radio', { name: '7 years or older' }).check()
    await page.locator('.onbIdade').nth(3).getByRole('radio', { name: '3 to 4 years' }).check()
    await page.locator('#onbSeguir').click()

    await expect(page.locator('#inicio')).toBeVisible()
    const estado = await page.evaluate(
      (k) => JSON.parse(localStorage.getItem(k) ?? 'null'),
      STATE_KEY,
    )
    expect(estado.players).toHaveLength(4)
    expect(estado.players.map((p: { name: string }) => p.name)).toEqual(['Xavier', 'Maria', 'Rita', 'João'])
    expect(estado.players.map((p: { faixa: string }) => p.faixa)).toEqual(['7+', '5-6', '5-6', '3-4'])
  })

  test('painel dos pais: nomes, menino/menina e idade por criança editáveis', async ({ page }) => {
    await gotoHome(page)
    await openParents(page)

    // cada criança tem o seu grupo de idade, com a escolha atual marcada
    await expect(page.locator('#faixa button')).toHaveCount(6)
    await expect(page.locator('#faixa [data-jogador="0"][data-faixa="5-6"]')).toHaveAttribute(
      'aria-pressed',
      'true',
    )
    await expect(page.locator('#faixa [data-jogador="1"][data-faixa="5-6"]')).toHaveAttribute(
      'aria-pressed',
      'true',
    )
    await expect(page.locator('#dueloHist')).toHaveText('Ainda não houve nenhum jogo com companhia.')

    await page.locator('#nome0').fill('Rita')
    await page.locator('#nome0').blur()
    await page.locator('#sexo0').selectOption('f')
    // só a Rita passa a 7+; o outro jogador fica nos 5-6
    await page.locator('#faixa [data-jogador="0"][data-faixa="7+"]').click()
    await expect(page.locator('#faixa [data-jogador="0"][data-faixa="7+"]')).toHaveAttribute(
      'aria-pressed',
      'true',
    )
    await expect(page.locator('#faixa [data-jogador="1"][data-faixa="5-6"]')).toHaveAttribute(
      'aria-pressed',
      'true',
    )

    await page.locator('#fecharPais').click()
    await expect(page.locator('#pais')).toBeHidden()

    await page.reload({ waitUntil: 'load' })
    await openParents(page)
    await expect(page.locator('#nome0')).toHaveValue('Rita')
    await expect(page.locator('#sexo0')).toHaveValue('f')
    await expect(page.locator('#faixa [data-jogador="0"][data-faixa="7+"]')).toHaveAttribute(
      'aria-pressed',
      'true',
    )

    const estado = await page.evaluate(
      (k) => JSON.parse(localStorage.getItem(k) ?? 'null'),
      STATE_KEY,
    )
    expect(estado.players[0].name).toBe('Rita')
    expect(estado.players[0].sexo).toBe('f')
    expect(estado.players[0].faixa).toBe('7+')
    expect(estado.players[1].faixa).toBe('5-6')
    // mudar a idade volta a acertar o ponto de partida daquela criança
    expect(estado.players[0].g.letras.level).toBe(3)
    // o outro jogador não foi tocado: mantém o progresso que já tinha
    expect(estado.players[1].g.letras.level).toBe(1)
  })

  test('depois de escolher, o onboarding não reaparece noutra visita', async ({ page }) => {
    await gotoFirstRun(page)
    await completarOnb(page, { nomes: ['Ana', 'Rui'] })
    await expect(page.locator('#inicio')).toBeVisible()

    await page.goto('/', { waitUntil: 'load' })
    await expect(page.locator('#onboarding')).toBeHidden()
    await expect(page.locator('#inicio')).toBeVisible()
  })
})
