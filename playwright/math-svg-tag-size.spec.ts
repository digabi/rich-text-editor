import { expect, test } from '@playwright/experimental-ct-react'
import { latexToSvg } from '../server/mathSvg'

async function render(latex: string) {
  const svg = await latexToSvg(latex)
  expect(svg, latex).not.toContain('Virhe')
  const root = svg.match(/^<svg[^>]*>/)![0]
  const attribute = (name: string) => root.match(new RegExp(` ${name}="([^"]*)"`))?.[1]
  return { svg, width: attribute('width')!, height: parseFloat(attribute('height')!), viewBox: attribute('viewBox') }
}

for (const latex of [
  'a=b \\tag{1}',
  'a=b \\tag*{(1)}',
  '\\begin{align} a&=b \\tag{1}\\\\ c&=d \\tag{2}\\end{align}',
  '\\begin{multline}a+b\\\\c+d \\tag{1}\\end{multline}',
]) {
  test(`gives ${latex} a size that works in an image`, async () => {
    const { width, height, viewBox } = await render(latex)

    expect(width).toBe('100ex')
    expect(viewBox).toBe(`0 0 800 ${height * 8}`)
  })
}

test('widens a tagged formula that does not fit', async () => {
  const { width, height, viewBox } = await render(`\\text{${'x'.repeat(130)}} \\tag{1}`)

  expect(parseFloat(width)).toBeGreaterThan(130)
  expect(viewBox).toBe(`0 0 ${parseFloat(width) * 8} ${height * 8}`)
})

test('the tag is at the right edge of an image and does not cover the formula', async ({ page }) => {
  const { svg } = await render(`${'a+'.repeat(20)}a \\tag{1}`)
  await page.setContent(`<img src="data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}">`)

  const inkColumns = await page.locator('img').evaluate(async (img: HTMLImageElement) => {
    await img.decode()
    const canvas = document.createElement('canvas')
    canvas.width = img.width
    canvas.height = img.height
    const context = canvas.getContext('2d')!
    context.drawImage(img, 0, 0, img.width, img.height)
    const { data } = context.getImageData(0, 0, img.width, img.height)
    const hasInk = (x: number) =>
      Array.from({ length: img.height }).some((_, y) => data[(y * img.width + x) * 4 + 3] > 100)
    return Array.from({ length: img.width }, (_, x) => hasInk(x))
  })
  const first = inkColumns.indexOf(true)
  const last = inkColumns.lastIndexOf(true)
  const widestGap = Math.max(...inkColumns.map((_, x) => inkColumns.indexOf(true, x) - x))

  expect(first).toBeGreaterThan(20)
  expect(inkColumns.length - last).toBeLessThan(10)
  // the space between the formula and the tag
  expect(widestGap).toBeGreaterThan(40)
})
