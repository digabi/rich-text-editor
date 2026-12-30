import { expect, test } from '@playwright/experimental-ct-react'
import { latexToSvg } from '../server/mathSvg'

const errorText = 'Virhe LaTeX-koodissa'

const nested = (start: string, end: string, levels: number) => `${start.repeat(levels)}x${end.repeat(levels)}`

test('a formula can have 5000 characters', async () => {
  expect(await latexToSvg('x'.padEnd(5000))).not.toContain(errorText)
  expect(await latexToSvg('x'.padEnd(5001))).toContain(errorText)
})

for (const [start, end, maxLevels] of [
  ['{', '}', 20],
  ['\\left(', '\\right)', 20],
  // the braces around the name are one more level
  ['\\begin{matrix}', '\\end{matrix}', 19],
] as const) {
  test(`a formula can have ${maxLevels} nested levels of ${start}`, async () => {
    expect(await latexToSvg(nested(start, end, maxLevels))).not.toContain(errorText)
    expect(await latexToSvg(nested(start, end, maxLevels + 1))).toContain(errorText)
  })
}

test('different kinds of nesting are counted together', async () => {
  const mixed = (levels: number) => nested('{', '}', 10).replace('x', nested('\\left(', '\\right)', levels))

  expect(await latexToSvg(mixed(10))).not.toContain(errorText)
  expect(await latexToSvg(mixed(11))).toContain(errorText)
})

test('groups next to each other are not nested', async () => {
  expect(await latexToSvg('{x}'.repeat(100))).not.toContain(errorText)
})
