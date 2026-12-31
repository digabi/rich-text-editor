const MathJax = require('mathjax')
const { patchMathJaxAccents } = require('./mathJaxAccentPatch')

const MAX_NESTING_LEVEL = 20
const MAX_LENGTH = 5000
const MAX_REFERENCES = 5
const EX = 8
const LINE_WIDTH_EX = 100
const nestedContextStartedRegexes = ['\\left', '{', '\\begin']
const nestedContextEndingRegexes = ['\\right', '}', '\\end']

const errorResponse = `<?xml version="1.0" encoding="UTF-8" standalone="no"?>
<svg width="305px" height="20px" viewBox="0 0 305 20" version="1.1" xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink">
    <title>Group 2</title>
    <defs></defs>
    <g stroke="none" stroke-width="1" fill="none" fill-rule="evenodd">
        <g transform="translate(-241.000000, -219.000000)">
            <g transform="translate(209.000000, 207.000000)">
                <rect x="-1.58632797e-14" y="0" width="80" height="40"></rect>
                <g transform="translate(32.000000, 12.000000)">
                    <polygon id="Combined-Shape" fill="#9B0000" fill-rule="nonzero" points="0 18 8.04006 2 16.08012 18"></polygon>
                    <polygon id="Combined-Shape-path" fill="#FFFFFF" points="7 14 9 14 9 16 7 16"></polygon>
                    <polygon id="Combined-Shape-path" fill="#FFFFFF" points="7 7 9 7 9 12 7 12"></polygon>
                </g>
            </g>
        </g>
    </g>
    <text x="25" y="16" fill="red">Virhe LaTeX-koodissa / Fel i LaTeX-koden</text>
</svg>`

const mathJaxInit = MathJax.init({
  loader: {
    load: ['input/tex-base', 'output/svg', '[tex]/ams', '[tex]/boldsymbol', '[tex]/mhchem', '[tex]/verb', 'ui/safe'],
  },
  startup: {
    input: ['tex'],
    output: 'svg',
    typeset: false,
    ready() {
      // This relies on MathJax 4.1.3 internals and needs to be doublechecked on upgrades.
      const { NoTags, TagsFactory } = global.MathJax._.input.tex.Tags
      class Tags extends NoTags {
        /**
         * MathJax 4 keeps the \label of an untagged row pending, which makes the \label on a later row an error
         */
        clearTag() {
          super.clearTag()
          this.label = ''
        }
      }
      TagsFactory.add('clear-row-labels', Tags)
      defineMissingArrows(global.MathJax)
      patchMathJaxAccents(global.MathJax) // temporary, see mathJaxAccentPatch.js
      global.MathJax.startup.defaultReady()
    },
  },
  output: {
    font: 'mathjax-modern',
    displayOverflow: 'linebreak',
  },
  svg: {
    // By default glyph ids contain a counter which is incremented for every render. Leave it out so that a formula
    // always produces the same SVG. Glyph ids are then shared between SVGs, but equal ids have equal paths.
    localID: '',
  },
  tex: {
    packages: ['base', 'ams', 'boldsymbol', 'mhchem', 'verb', 'missing-arrows'],
    identifierPattern: /^[a-zA-Z]/, // one letter at a time, so that _ and ^ in \mathrm etc. only take one
    tags: 'clear-row-labels',
    // Labels, tags and equation numbers are stored in the shared input jax. Clear them before every compilation,
    // including the retries MathJax makes after loading font data, so that renders don't affect each other.
    // The second compilation of a formula (see renderActions) needs the labels of the first one.
    preFilters: [({ math, data }) => math.inputData.recompile || data.tags.reset()],
    formatError(_jax, err) {
      throw err
    },
  },
  options: {
    renderActions: {
      // A \ref to a label later in the same formula is resolved by compiling the formula again. MathJax only does
      // that when rendering a whole document, not in tex2svg. 21 runs this right after the first compilation.
      //
      // This relies on MathJax 4.1.3 internals and needs to be doublechecked on upgrades.
      recompile: [
        21,
        () => false,
        (math, document) => {
          const { recompile } = math.inputData
          if (recompile) {
            math.state(recompile.state)
            math.inputData.recompile = recompile
            math.compile(document)
          }
          return false
        },
      ],
    },
    compileError(_doc, _math, err) {
      throw err
    },
    typesetError(_doc, _math, err) {
      throw err
    },
    safeOptions: {
      allow: { URLs: 'none', classes: 'safe', cssIDs: 'safe', styles: 'safe' },
    },
  },
})

module.exports = { mathSvgResponse, latexToSvg }

/**
 * MathJax 2 had these arrows in its mhchem extension, but MathJax 4 doesn't have them.
 *
 * This relies on MathJax 4.1.3 internals and needs to be doublechecked on upgrades.
 */
function defineMissingArrows(MathJax) {
  const { Configuration } = MathJax._.input.tex.Configuration
  const { CommandMap } = MathJax._.input.tex.TokenMap
  const { xArrow } = MathJax._.input.tex.ams.AmsMethods.AmsMethods
  // the numbers are the character and the space on its left and right
  new CommandMap('missing-arrows', {
    xleftrightarrow: [xArrow, 0x2194, 6, 6],
    xrightleftharpoons: [xArrow, 0x21cc, 5, 7],
  })
  Configuration.create('missing-arrows', { handler: { macro: ['missing-arrows'] } })
}

function mathSvgResponse(req, res) {
  res.type('svg')
  const latex = req.query.latex
  if (latex === undefined) {
    res.sendStatus(400)
    return
  }
  // non-breaking spaces are replaced server side as well to render existing formulas correctly
  const normalizedLatex = latex.replaceAll('\u00A0', '\\ ')
  latexToSvg(normalizedLatex, (svg) => res.send(svg))
}

function latexIsTooLong(latex) {
  return latex && latex.length > MAX_LENGTH
}

function nestingIsTooDeep(latex) {
  let nestingLevel = 0
  const matches = latex.match(/\\right|\\left|\\begin|\\end|\{|\}/g)
  if (!matches) {
    return false
  }
  for (var matchedString of matches) {
    if (nestedContextStartedRegexes.some((startingRegex) => startingRegex === matchedString)) nestingLevel++
    else if (nestedContextEndingRegexes.some((endingRegex) => endingRegex === matchedString)) nestingLevel--
    if (nestingLevel > MAX_NESTING_LEVEL) return true
  }
  return false
}

/**
 * A \tag can contain references to other tags, so the text can multiply with every reference
 */
function hasTooManyReferences(latex) {
  const references = latex.match(/\\(eq)?ref(?![a-zA-Z])/g)
  return references !== null && references.length > MAX_REFERENCES
}

function latexToSvg(latex, cb) {
  const svg = latexToSvgAsync(latex)
  return cb ? void svg.then(cb).catch(console.error) : svg
}

/**
 * MathJax styles table lines and frames with its stylesheet, which an SVG shown in an <img> doesn't have. They would
 * inherit stroke-width="0" and be invisible. Attributes are used because a <style> would leak into an inlining page.
 *
 * This relies on MathJax 4.1.3 internals and needs to be doublechecked on upgrades. The values are from its stylesheet.
 */
function styleTableLines(adaptor, svg) {
  for (const element of [...adaptor.tags(svg, 'line'), ...adaptor.tags(svg, 'rect')]) {
    if (!adaptor.hasAttribute(element, 'data-line') && !adaptor.hasAttribute(element, 'data-frame')) continue
    adaptor.setAttribute(element, 'stroke-width', '70')
    adaptor.setAttribute(element, 'fill', 'none')
    if (adaptor.hasClass(element, 'mjx-dashed')) {
      adaptor.setAttribute(element, 'stroke-dasharray', '140')
    } else if (adaptor.hasClass(element, 'mjx-dotted')) {
      adaptor.setAttribute(element, 'stroke-linecap', 'round')
      adaptor.setAttribute(element, 'stroke-dasharray', '0,140')
    }
  }
}

/**
 * MathJax gives tagged equations and multline (sic, LaTeX environment name) a width of 100% and no viewBox, which an
 * <img> can't size or scale.
 *
 * This relies on MathJax 4.1.3 internals and needs to be doublechecked on upgrades.
 */
function setAbsoluteSize(adaptor, svg) {
  if (adaptor.getAttribute(svg, 'width') !== '100%') return
  const width = Math.max(LINE_WIDTH_EX, parseFloat(adaptor.getStyle(svg, 'min-width')) || 0)
  const height = parseFloat(adaptor.getAttribute(svg, 'height'))
  adaptor.setAttribute(svg, 'width', `${width}ex`)
  adaptor.setAttribute(svg, 'viewBox', `0 0 ${width * EX} ${height * EX}`)
}

/**
 * MathJax copies the LaTeX source to data-latex attributes on every line and nesting level, which can make a wrapped
 * formula megabytes large. It has no option to leave them out.
 *
 * This relies on MathJax 4.1.3 internals and needs to be doublechecked on upgrades.
 */
function removeSourceAttributes(adaptor, node) {
  if (adaptor.kind(node) === '#text') return
  adaptor.removeAttribute(node, 'data-latex')
  adaptor.removeAttribute(node, 'data-latex-item')
  adaptor.childNodes(node).forEach((child) => removeSourceAttributes(adaptor, child))
}

async function latexToSvgAsync(latex) {
  if (latexIsTooLong(latex) || nestingIsTooDeep(latex) || hasTooManyReferences(latex)) {
    return errorResponse
  }

  try {
    await mathJaxInit
    const adaptor = MathJax.startup.adaptor

    const containerWidth = EX * LINE_WIDTH_EX
    const node = await MathJax.tex2svgPromise(latex, { display: true, em: 16, ex: EX, containerWidth })
    const svg = adaptor.tags(node, 'svg')[0]
    setAbsoluteSize(adaptor, svg)
    removeSourceAttributes(adaptor, svg)
    styleTableLines(adaptor, svg)
    return adaptor.serializeXML(svg)
  } catch {
    return errorResponse
  }
}
