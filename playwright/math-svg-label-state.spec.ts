import { execFileSync } from 'child_process'
import { test, expect } from '@playwright/experimental-ct-react'
import { latexToSvg } from '../server/mathSvg'

/**
 * glyph ids contain a counter that changes between renders
 */
const render = async (latex: string) => (await latexToSvg(latex)).replace(/MJX-\d+-/g, 'MJX-')
const errorText = 'Virhe LaTeX-koodissa'
/**
 * how many times a character is drawn
 */
const count = (svg: string, char: string) =>
  svg.split(`data-c="${char.codePointAt(0)!.toString(16).toUpperCase()}"`).length - 1

test('the same label renders on every request', async () => {
  for (const latex of ['x\\label{same}', '\\begin{equation}x\\label{env}\\end{equation}', 'x\\tag{1}\\label{tagged}']) {
    const first = await render(latex)
    expect(first).not.toContain(errorText)
    expect(await render(latex)).toBe(first)
  }
})

test('different formulas can use the same label', async () => {
  expect(await render('x\\label{shared}')).not.toContain(errorText)
  expect(await render('y\\label{shared}')).not.toContain(errorText)
  expect(await render('\\begin{equation}z\\label{shared}\\end{equation}')).not.toContain(errorText)
})

test('a duplicate label within one formula is an error only for that formula', async () => {
  expect(await render('x\\label{twice}')).not.toContain(errorText)
  expect(await render('x\\label{twice}\\label{twice}')).toContain(errorText)
  // the control shows that the rows fail because the label is the same, not because there are two labels
  expect(await render('\\begin{align}x\\label{twice}\\\\y\\label{other}\\end{align}')).not.toContain(errorText)
  expect(await render('\\begin{align}x\\label{twice}\\\\y\\label{twice}\\end{align}')).toContain(errorText)
  expect(await render('\\begin{align}x\\tag{1}\\label{twice}\\\\y\\tag{2}\\label{twice}\\end{align}')).toContain(
    errorText,
  )
  expect(await render('x\\label{twice}\\foo')).toContain(errorText)
  expect(await render('x\\label{twice}')).not.toContain(errorText)
})

test('several rows of one formula can have labels, tagged or not', async () => {
  for (const latex of [
    '\\begin{align}x\\label{p}\\\\y\\label{q}\\end{align}',
    '\\begin{align*}x\\label{p}\\\\y\\label{q}\\end{align*}',
    '\\begin{gather}x\\label{p}\\\\y\\label{q}\\end{gather}',
    '\\begin{align}x\\label{p}\\\\y\\tag{1}\\label{q}\\end{align}',
    '\\begin{align}x\\tag{1}\\label{p}\\\\y\\label{q}\\\\z\\label{r}\\end{align}',
  ]) {
    expect(await render(latex), latex).not.toContain(errorText)
  }
})

test('\\ref and \\eqref find a label later in the same formula', async () => {
  for (const latex of [
    '\\begin{align}x&=\\eqref{later}\\\\y\\tag{7}\\label{later}\\end{align}',
    '\\eqref{later}x\\tag{7}\\label{later}',
    '\\ref{later}x\\tag{7}\\label{later}',
  ]) {
    const svg = await render(latex)
    expect(count(svg, '7'), latex).toBe(2)
    expect(count(svg, '?'), latex).toBe(0)
    expect(await render(latex)).toBe(svg)
  }
  const unknown = await render('\\ref{nowhere}\\eqref{later}x\\tag{7}\\label{later}')
  expect(count(unknown, '?')).toBe(3)
  expect(count(unknown, '7')).toBe(2)
})

test('a failure in the second compilation leaves nothing behind', async () => {
  const unknown = await render('\\ref{broken}')
  // the \label inside the tag is only reached when the \eqref is resolved
  expect(await render('\\eqref{broken}\\tag{$\\label{inner}$}\\label{broken}')).toContain(errorText)
  expect(await render('\\ref{broken}')).toBe(unknown)
  expect(await render('x\\label{inner}\\label{broken}')).toContain(errorText)
  expect(await render('x\\label{inner}')).not.toContain(errorText)
  expect(count(await render('\\eqref{broken}x\\tag{7}\\label{broken}'), '7')).toBe(2)
})

test('\\ref and \\eqref do not see labels of earlier requests', async () => {
  const ref = await render('\\ref{secret}')
  const eqref = await render('\\eqref{secret}')
  expect(await render('x\\tag{7}\\label{secret}')).not.toContain(errorText)
  expect(await render('\\ref{secret}')).toBe(ref)
  expect(await render('\\eqref{secret}')).toBe(eqref)
})

test('concurrent requests with the same labels all render', async () => {
  const formulas = [
    'x\\label{concurrent}',
    'y\\tag{2}\\label{concurrent}',
    '\\begin{equation}z\\label{concurrent}\\end{equation}',
    '\\mathfrak{g}\\label{concurrent}',
    '\\eqref{concurrent}w\\tag{3}\\label{concurrent}',
    '\\eqref{concurrent}w\\tag{4}\\label{concurrent}',
    '\\ref{concurrent}',
  ]
  const expected: string[] = []
  for (const latex of formulas) expected.push(await render(latex))
  const requests = Array.from({ length: 100 }, (_, i) => i % formulas.length)

  const results = await Promise.all(requests.map((i) => render(formulas[i])))

  expected.forEach((svg) => expect(svg).not.toContain(errorText))
  results.forEach((svg, i) => expect(svg).toBe(expected[requests[i]]))
})

// MathJax compiles a formula again after loading font data, which only happens in a fresh process
test('a label renders when the formula makes MathJax load more font data', () => {
  const script = `
    const { latexToSvg } = require('./server/mathSvg')
    const formulas = ['\\\\mathfrak{a}', '\\\\mathbb{R}', '\\\\mathcal{A}', '\\\\text{ä}']
    const render = (f, i) => latexToSvg('\\\\eqref{cold' + i + '}' + f + '\\\\tag{7}\\\\label{cold' + i + '}')
    Promise.all(formulas.map(render)).then((svgs) =>
      // an error, or an unresolved reference (data-c="3F" is a question mark)
      process.stdout.write(JSON.stringify(svgs.map((svg) => /${errorText}|data-c="3F"/.test(svg))), () => process.exit()),
    )`

  const output = execFileSync(process.execPath, ['-e', script], { cwd: `${__dirname}/..`, encoding: 'utf8' })

  expect(JSON.parse(output)).toEqual([false, false, false, false])
})
