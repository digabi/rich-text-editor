/*
 * TEMPORARY PATCH TO THE MATHJAX LIBRARY
 *
 * Works around a bug in MathJax's own font package, @mathjax/mathjax-modern-font 4.1.0-4.1.3: the accent positions in
 * its data belong to other characters. This moves accents sideways, e.g. in \bar{a}, and adds space before \vec.
 * Version 4.0.0 is correct.
 *
 * This relies on MathJax 4.1.3 internals and needs to be doublechecked on upgrades.
 *
 * playwright/math-svg-accent-patch.spec.ts fails when MathJax has fixed the font. To remove the patch:
 *   1. delete this file and playwright/math-svg-accent-patch.spec.ts
 *   2. delete the two lines that mention patchMathJaxAccents in mathSvg.js
 *   3. check that playwright/math-svg-accents.spec.ts still passes
 */

module.exports = { patchMathJaxAccents }

function patchMathJaxAccents(MathJax) {
  correctAccentPositions(MathJax)
  centerWideArrows(MathJax)
}

// How far accents are moved to the right of the centre of a slanted letter, in 1/36 em. These are TeX's own values, from
// the fonts lmmi10 and lmsy10. Accents are centred on all other characters.
const italicSkews = {
  '-1': 'h',
  1: 'guvxLUαμντυı',
  2: 'ceorsyzDHKΠΥΨδηι',
  3: 'lpqtwBCEFGMNOPQRSTXZΓΘΞΣΦΩβεζθρςφχ∂ȷ',
  4: 'Iξ',
  5: 'A',
  6: 'dfJΔΛ',
}
const calligraphicSkews = { 1: 'ITV', 2: 'K', 3: 'DNPRUWY', 4: 'EFGHOQ', 5: 'BCLMSXZ', 6: 'J', 7: 'A' }

/**
 * Replaces the wrong skews (sk) in the font data. They are also included in the offsets (dx) of combining characters, such
 * as the arrow of \vec.
 */
function correctAccentPositions(MathJax) {
  const font = MathJax._.output.fonts['mathjax-modern'].svg_ts.MathJaxModernFont.prototype
  const { defineChars } = font
  /**
   * called for all characters: first for those that are always loaded, and later for those loaded on demand
   */
  font.defineChars = function (variant, chars) {
    for (const [code, char] of Object.entries(chars)) {
      const data = Array.isArray(char) && char[3]
      if (!data) continue
      if (data.dx && data.sk) data.dx -= data.sk
      data.sk = accentSkew(variant, String.fromCodePoint(code))
    }
    defineChars.call(this, variant, chars)
  }
}

/**
 * TeX centres arrows and braces as wide as their contents, such as \overrightarrow, also on slanted letters
 */
function centerWideArrows(MathJax) {
  const { SvgMover, SvgMunderover } = MathJax._.output.svg.Wrappers.munderover
  for (const { prototype } of [SvgMover, SvgMunderover]) {
    const { getDelta } = prototype
    prototype.getDelta = function (script, noskew) {
      const { node } = script.coreMO()
      // \vec isn't stretchy, and mathaccent is true for \widehat
      const isWide = node.getProperty('mathaccent') === false && node.attributes.get('stretchy')
      return getDelta.call(this, script, noskew || isWide)
    }
  }
}

function accentSkew(variant, char) {
  const isItalic = /[ıȷℎℓ\u{1D434}-\u{1D49B}\u{1D6A4}\u{1D6A5}\u{1D6E2}-\u{1D755}]/u.test(char)
  const skews = isItalic ? italicSkews : /calligraphic/.test(variant) ? calligraphicSkews : {}
  const letter = char.normalize('NFKC') // the plain letter of an italic one
  const skew = Object.keys(skews).find((key) => skews[key].includes(letter))
  return skew ? skew / 36 : 0
}
