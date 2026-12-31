import { expect, test } from '@playwright/experimental-ct-react'
import { latexToSvg } from '../server/mathSvg'

const table = (columns: string, rows: string) => `\\begin{array}{${columns}}${rows}\\end{array}`

async function tableLines(latex: string) {
  const svg = await latexToSvg(latex)
  expect(svg).not.toContain('Virhe')
  // the SVG must not depend on, or affect, the stylesheets of a page
  expect(svg).not.toContain('<style')
  return svg.match(/<(line|rect) [^>]*data-(line|frame)[^>]*>/g) ?? []
}

const tables = {
  'horizontal and vertical lines': { latex: table('c|c', 'a&b\\\\\\hline 1&2'), count: 2 },
  'a frame': { latex: table('|c|c|', '\\hline a&b\\\\\\hline 1&2\\\\\\hline'), count: 3 },
  'lines of a tagged table': { latex: `${table('c|c', 'a&b\\\\\\hline 1&2')}\\tag{1}`, count: 2 },
}

for (const [name, { latex, count }] of Object.entries(tables)) {
  test(`draws ${name}`, async () => {
    const lines = await tableLines(latex)

    expect(lines).toHaveLength(count)
    for (const line of lines) {
      expect(line).toContain(' stroke-width="70"')
      expect(line).toContain(' fill="none"')
      expect(line).not.toContain('stroke-dasharray')
    }
  })
}

test('draws dashed lines and frames as dashed', async () => {
  const lines = await tableLines(table(':c:c:', '\\hdashline a&b\\\\\\hdashline 1&2\\\\\\hdashline'))

  expect(lines).toHaveLength(3)
  for (const line of lines) {
    expect(line).toContain(' stroke-width="70"')
    expect(line).toContain(' stroke-dasharray="140"')
  }
})

test('does not change the stroke of a formula without lines', async () => {
  const svg = await latexToSvg(table('cc', 'a&b\\\\1&2'))

  expect(svg).not.toContain('stroke-width="70"')
})
