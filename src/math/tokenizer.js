
export function tokenize(expression) {
  const tokens = []
  let i = 0

  while (i < expression.length) {
    const char = expression[i]

    // Ignore whitespace
    if (/\s/.test(char)) {
      i++
      continue
    }

    // Read a complete number
    if (/[0-9.]/.test(char)) {
      let number = ''

      while (
        i < expression.length &&
        /[0-9.]/.test(expression[i])
      ) {
        number += expression[i]
        i++
      }

      // Reject invalid numbers such as 1.2.3
      if (!/^(?:\d+\.?\d*|\.\d+)$/.test(number)) {
        throw new Error(`Invalid number: ${number}`)
      }

      tokens.push({
        type: 'NUMBER',
        value: Number(number)
      })

      continue
    }

    // Recognize arithmetic operators
    if ('+-*/'.includes(char)) {
      tokens.push({
        type: 'OPERATOR',
        value: char
      })

      i++
      continue
    }

    // Recognize parentheses
    if (char === '(' || char === ')') {
      tokens.push({
        type: 'PAREN',
        value: char
      })

      i++
      continue
    }

    throw new Error(`Unexpected character: ${char}`)
  }

  return tokens
}
