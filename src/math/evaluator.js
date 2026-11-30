import { normalizeLatex } from './normalizer.js'
import { tokenize } from './tokenizer.js'
import { parse } from './parser.js'

export function evaluateMath(latex) {
  const normalized = normalizeLatex(latex)
  const tokens = tokenize(normalized)
  const result = parse(tokens)

  return result
}
