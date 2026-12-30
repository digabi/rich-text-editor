import { expect, test } from '@playwright/experimental-ct-react'
import { latexToSvg } from '../server/mathSvg'
import { accents, expectAccentsAsInLatex, measure, widthOf } from './math-svg-accents-utils'

// These also pass without server/mathJaxAccentPatch.js if the font of MathJax is correct, as in version 4.0.0. Even
// then its accents are up to about 0.15 em from where LaTeX puts them.
for (const accent of accents) {
  test(`\\${accent} is above the letter`, async ({ page }) => {
    await expectAccentsAsInLatex(page, accent, 0.2)
  })
}

test('\\vec does not add space before the letter', async ({ page }) => {
  for (const letter of ['a', 'v', 'x', 'A', 'E', 'F', '\\nu', '\\mathbf{E}', '\\mathcal{E}']) {
    const { spaceBefore } = await measure(page, `\\vec{${letter}}`)
    expect(spaceBefore, letter).toBeLessThan(0.12)
  }
  for (const latex of ['qE', 'x_{E}', 'm\\mathbf{E}']) {
    const withVec = latex.replace(/E|\\mathbf\{E\}/, (letter) => `\\vec{${letter}}`)
    expect((await widthOf(withVec)) - (await widthOf(latex)), withVec).toBeLessThan(0.05)
  }
})

test('nested accents are above each other', async ({ page }) => {
  await page.setContent(await latexToSvg('\\bar{\\bar{a}}'))
  const centers = await page
    .locator('use')
    .evaluateAll((uses) => uses.map((use) => use.getBoundingClientRect()).map(({ x, width }) => x + width / 2))
  expect(centers).toHaveLength(3)
  expect(Math.max(...centers) - Math.min(...centers)).toBeLessThan(1)
})
