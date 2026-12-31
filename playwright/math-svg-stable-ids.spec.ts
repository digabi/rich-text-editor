import { execFileSync } from 'child_process'
import { test, expect } from '@playwright/experimental-ct-react'
import { latexToSvg } from '../server/mathSvg'

// several of these make MathJax load more font data the first time they are rendered
const formulas = [
  'x+x',
  'x\\tag{1}',
  '\\sqrt{\\frac{a}{b}}',
  '\\mathfrak{g}\\mathbb{R}\\mathcal{A}\\mathsf{b}\\mathtt{c}',
  '\\text{åäö}\\sum_{i=0}^n\\left(\\begin{matrix}1\\\\2\\\\3\\\\4\\end{matrix}\\right)',
  '\\ce{2H2 + O2 <=> 2H2O}',
]

test('a formula renders to the same SVG regardless of earlier requests', async () => {
  const first: string[] = []
  for (const latex of formulas) first.push(await latexToSvg(latex))

  for (let i = formulas.length - 1; i >= 0; i--) expect(await latexToSvg(formulas[i])).toBe(first[i])
})

test('concurrent requests render the same SVG as single ones', async () => {
  const requests = Array.from({ length: 60 }, (_, i) => formulas[i % formulas.length])

  const results = await Promise.all(requests.map((latex) => latexToSvg(latex)))

  for (const [i, svg] of results.entries()) expect(svg).toBe(await latexToSvg(requests[i]))
})

test('the first render of a process is the same as later ones', async () => {
  for (const latex of formulas) {
    const script = `require('./server/mathSvg').latexToSvg(process.argv[1], (svg) => process.stdout.write(svg, () => process.exit()))`
    const cold = execFileSync(process.execPath, ['-e', script, latex], { cwd: `${__dirname}/..`, encoding: 'utf8' })

    expect(await latexToSvg(latex)).toBe(cold)
  }
})

// SVGs inlined in the same page share the id namespace
test('glyph references resolve and an id means the same glyph in every SVG', async () => {
  const glyphs = new Map<string, string>()
  for (const latex of [...formulas, ...formulas]) {
    const svg = await latexToSvg(latex)
    const paths = [...svg.matchAll(/<path id="([^"]+)" d="([^"]*)"/g)]
    const ids = paths.map(([, id]) => id)
    const references = [...svg.matchAll(/href="#([^"]+)"/g)].map(([, id]) => id)

    expect(references.length).toBeGreaterThan(0)
    expect(new Set(ids).size).toBe(ids.length)
    references.forEach((id) => expect(ids).toContain(id))
    paths.forEach(([, id, d]) => {
      expect(glyphs.get(id) ?? d).toBe(d)
      glyphs.set(id, d)
    })
    // the ids of a later render of the same formula must not be new ones
    expect(await latexToSvg(latex)).toBe(svg)
  }
})
