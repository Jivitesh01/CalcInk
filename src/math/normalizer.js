export function normalizeLatex(latex) {
  if (typeof latex !== 'string') {
    throw new Error('Expression must be a string')
  }

  return latex
    .replace(/\\times/g, '*')
    .replace(/\\cdot/g, '*')
    .replace(/\\div/g, '/')
    .replace(/×/g, '*')
    .replace(/÷/g, '/')
    .replace(/\s+/g, '')
}
