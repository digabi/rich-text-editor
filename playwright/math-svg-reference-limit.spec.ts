import { expect, test } from '@playwright/experimental-ct-react'
import { latexToSvg } from '../server/mathSvg'

const errorText = 'Virhe LaTeX-koodissa'
const withReferences = (count: number) =>
  `\\begin{align}x\\tag{1}\\label{a}\\end{align}${'\\eqref{a}\\ref{a}'.repeat(count / 2)}`

test('a formula can have a few references', async () => {
  expect(await latexToSvg(withReferences(4))).not.toContain(errorText)
  expect(await latexToSvg(`${withReferences(4)}\\ref{a}`)).not.toContain(errorText)
})

test('a formula with too many references is an error', async () => {
  expect(await latexToSvg(withReferences(6))).toContain(errorText)
})
