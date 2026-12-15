const SUPERSCRIPTS = {
  '-': '⁻', 0: '⁰', 1: '¹', 2: '²', 3: '³', 4: '⁴',
  5: '⁵', 6: '⁶', 7: '⁷', 8: '⁸', 9: '⁹'
}

/**
 * Turn a calculated number into short, readable text.
 *
 * Whole numbers are shown exactly. Decimals are limited to 10 significant
 * digits, which also hides rounding noise such as 0.1 + 0.2 = 0.30000000000000004.
 */
export function formatAnswer(answer) {
  const rounded = Number.isSafeInteger(answer)
    ? answer
    : Number(answer.toPrecision(10))

  const [digits, exponent] = String(rounded).split('e')
  const text = digits.replace('-', '−')

  if (exponent === undefined) return text

  const power = [...exponent.replace('+', '')]
    .map((char) => SUPERSCRIPTS[char])
    .join('')

  return `${text}×10${power}`
}
