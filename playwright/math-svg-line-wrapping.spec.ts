import { expect, test } from '@playwright/experimental-ct-react'
import { latexToSvg } from '../server/mathSvg'

const sum = (terms: number) => `${'a+'.repeat(terms)}a`

async function render(latex: string) {
  const svg = await latexToSvg(latex)
  const root = svg.match(/^<svg[^>]*>/)![0]
  const attribute = (name: string) => root.match(new RegExp(` ${name}="([^"]*)"`))?.[1]
  return { svg, width: attribute('width')!, height: parseFloat(attribute('height')!), viewBox: attribute('viewBox') }
}

const longFormulas = {
  sum: sum(150),
  fraction: `\\frac{${sum(80)}}{2}`,
  'left and right': `\\left(${sum(100)}\\right)`,
  matrix: `\\begin{pmatrix}${sum(80)} & 1\\\\ 2 & 3\\end{pmatrix}`,
  'explicit break': `${sum(100)}\\\\ b`,
  text: `\\text{${'pitkä teksti '.repeat(30)}}`,
  mhchem: `\\ce{${'H2O + CO2 -> H2CO3 + '.repeat(12)}H2O}`,
  tag: `${sum(100)} \\tag{1}`,
}

for (const [name, latex] of Object.entries(longFormulas)) {
  test(`wraps long ${name} at about 100ex`, async () => {
    const { svg, width, height } = await render(latex)

    expect(svg).not.toContain('Virhe')
    expect(width).toMatch(/ex$/)
    expect(parseFloat(width)).toBeGreaterThan(80)
    expect(parseFloat(width)).toBeLessThan(101)
    expect(height).toBeGreaterThan(5)
  })
}

test('does not wrap a formula that fits', async () => {
  const { width, height } = await render('x^2+\\frac{1}{2}')

  expect(parseFloat(width)).toBeLessThan(10)
  expect(height).toBeLessThan(6)
})

test('gives multline a size that works in an image', async () => {
  const { width, height, viewBox } = await render('\\begin{multline}a+b\\\\c+d\\end{multline}')

  expect(width).toBe('100ex')
  expect(viewBox).toBe(`0 0 800 ${height * 8}`)
})

test('leaves the LaTeX source attributes out so that nested formulas stay small', async () => {
  const { svg, height } = await render(`${'{'.repeat(19)}${sum(2400)}${'}'.repeat(19)}`)

  expect(height).toBeGreaterThan(5)
  expect(svg).not.toContain('data-latex')
  expect(svg.length).toBeLessThan(1_000_000)
})

test('renders a formula of maximum length in reasonable time', async () => {
  const start = Date.now()
  const { svg, width } = await render(sum(2499))

  expect(svg).not.toContain('Virhe')
  expect(parseFloat(width)).toBeLessThan(101)
  expect(Date.now() - start).toBeLessThan(5000)
})
