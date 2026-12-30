import { expect, test } from '@playwright/experimental-ct-react'
import { normal } from '@mathjax/mathjax-modern-font/cjs/svg/normal.js'
import { accents, expectAccentsAsInLatex, measure } from './math-svg-accents-utils'

// Delete this file together with server/mathJaxAccentPatch.js

test('MathJax still has the bug that server/mathJaxAccentPatch.js works around', () => {
  const characters = normal as unknown as Record<number, [number, number, number, { sk?: number }]>
  const skewOfItalicA = characters[0x1d44e][3].sk
  expect(skewOfItalicA, 'MathJax has changed its font. Remove the patch as described in it.').toBe(0.303) // correct: 0.022
})

for (const accent of accents) {
  test(`the patch puts \\${accent} where LaTeX does`, async ({ page }) => {
    await expectAccentsAsInLatex(page, accent, 0.035)
  })
}

test('wide arrows are centred on the letter', async ({ page }) => {
  for (const arrow of ['\\overrightarrow', '\\overleftarrow']) {
    for (const letter of ['a', 'd', 'A', 'E', 'J', '\\beta']) {
      const { accentOffset } = await measure(page, `${arrow}{${letter}}`)
      expect(Math.abs(accentOffset), `${arrow}{${letter}} is at ${accentOffset}`).toBeLessThan(0.07)
    }
  }
})
