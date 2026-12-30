import { expect } from '@playwright/experimental-ct-react'
import type { Page } from '@playwright/test'
import { latexToSvg } from '../server/mathSvg'

const UNITS_PER_EM = 1000

/**
 * Draws a formula with one letter and one accent, and measures the drawn shapes in em
 */
export async function measure(page: Page, latex: string) {
  const svg = await latexToSvg(latex)
  expect(svg, latex).not.toContain('Virhe')
  const { width, shapes } = await page.evaluate((svg) => {
    document.body.innerHTML = svg
    const root = document.querySelector('svg')!
    const { x, width } = root.getBoundingClientRect()
    const scale = root.viewBox.baseVal.width / width
    const shapes = [...root.querySelectorAll('use')].map((use) => {
      const box = use.getBoundingClientRect()
      return { left: (box.x - x) * scale, center: (box.x + box.width / 2 - x) * scale, bottom: box.bottom }
    })
    return { width: root.viewBox.baseVal.width, shapes }
  }, svg)
  expect(shapes, latex).toHaveLength(2)
  const [accent, letter] = shapes.sort((a, b) => a.bottom - b.bottom)
  return {
    width: width / UNITS_PER_EM,
    spaceBefore: letter.left / UNITS_PER_EM,
    accentOffset: (accent.center - letter.center) / UNITS_PER_EM,
  }
}

export async function widthOf(latex: string) {
  const svg = await latexToSvg(latex)
  expect(svg, latex).not.toContain('Virhe')
  return parseFloat(svg.match(/viewBox="\S+ \S+ (\S+)/)![1]) / UNITS_PER_EM
}

export const accents = [
  'bar',
  'hat',
  'tilde',
  'dot',
  'ddot',
  'mathring',
  'acute',
  'grave',
  'breve',
  'check',
  'widehat',
  'vec',
]
// These slant, so the centre of their ink is beside the point that is put above the letter. The arrow of \vec is also
// 0.077 em to the right in LaTeX, but MathJax has always centred it.
export const offsetsOfAccents: Record<string, number> = { acute: 0.031, grave: -0.031 }

// How far the centre of \bar is to the right of the centre of the letter in LaTeX (Latin Modern), in em
export const offsetsInLatex = {
  a: -0.005,
  d: 0.149,
  h: -0.04,
  m: 0.001,
  x: 0.036,
  A: 0.136,
  B: 0.088,
  E: 0.08,
  '\\imath': 0.028,
  '\\jmath': 0.101,
  '\\nu': 0.018,
  '\\beta': 0.091,
  '\\phi': 0.07,
  '\\Omega': 0.001,
  '\\mathbf{a}': 0.001,
  '\\mathrm{D}': 0.011,
  // these are in files that are loaded on demand
  '\\mathcal{H}': 0.128,
  '\\mathbb{R}': 0.002,
  '\\mathsf{v}': 0.007,
}

export async function expectAccentsAsInLatex(page: Page, accent: string, tolerance: number) {
  for (const [letter, offsetOfBar] of Object.entries(offsetsInLatex)) {
    const offset = offsetOfBar + (offsetsOfAccents[accent] ?? 0)
    const latex = `\\${accent}{${letter}}`
    const { accentOffset } = await measure(page, latex)
    expect(Math.abs(accentOffset - offset), `${latex} is at ${accentOffset}`).toBeLessThan(tolerance)
  }
}
