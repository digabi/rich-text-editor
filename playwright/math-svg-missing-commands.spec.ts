import { expect, test } from '@playwright/experimental-ct-react'
import { latexToSvg } from '../server/mathSvg'
import latexCommands from '../src/latexCommands'
import specialCharacters from '../src/specialCharacters'

async function render(latex: string) {
  const svg = await latexToSvg(latex)
  expect(svg, latex).not.toContain('Virhe')
  return svg
}

const width = (svg: string) => parseFloat(svg.match(/ width="([\d.]+)ex"/)![1])

// The equation editor writes some of its commands as other LaTeX
const writtenByEditor: Record<string, string> = {
  '\\xrightleftharpoons': '\\xrightleftharpoons{ }',
  '\\notsubset': '\\not\\subset',
  '\\empty': '\\varnothing',
  '\\and': '\\wedge',
  '\\or': '\\vee',
}

test('renders the formula of every toolbar button', async () => {
  const groups: { characters: { character: string; latexCommand?: string }[] }[] = specialCharacters
  const characters = groups
    .flatMap((group) => group.characters)
    .map(({ character, latexCommand }) => latexCommand ?? character)
    .map((command) => writtenByEditor[command] ?? command)
  const templates = latexCommands.flatMap((command) =>
    typeof command === 'string' ? [] : [(command.label ?? command.action).replace(/X/g, 'x')],
  )

  for (const latex of [...characters, ...templates]) await render(latex)
})

for (const [arrow, code] of [
  ['\\xrightleftharpoons', '21CC'],
  ['\\xleftrightarrow', '2194'],
]) {
  test(`${arrow} is an arrow with text above and below`, async () => {
    const empty = await render(`${arrow}{ }`)
    expect(empty).toContain(`data-c="${code}"`)

    const svg = await render(`${arrow}[\\alpha]{\\beta\\beta\\beta\\beta\\beta\\beta}`)
    expect(svg).toContain('data-c="1D6FC"')
    expect(svg.match(/data-c="1D6FD"/g)).toHaveLength(6)
    expect(width(svg)).toBeGreaterThan(width(empty))
  })
}

test('\\verb shows its content as such', async () => {
  // n, / and 2 in a monospace font, and the \ of an uninterpreted command
  const svg = await render('\\verb$n/2\\alpha$')
  for (const code of ['1D697', '2F', '1D7F8', '5C']) expect(svg).toContain(`data-c="${code}"`)
})

test('\\boldsymbol makes letters and symbols bold', async () => {
  const svg = await render('\\boldsymbol{x\\alpha}')
  expect(svg).toContain('data-c="1D499"')
  expect(svg).toContain('data-c="1D736"')
})

test('undefined commands are still errors', async () => {
  expect(await latexToSvg('\\undefinedCommand')).toContain('Virhe')
})
