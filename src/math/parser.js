
export function parse(tokens) {
  let position = 0

  function peek() {
    return tokens[position]
  }

  function match(value) {
    if (peek()?.value === value) {
      position++
      return true
    }

    return false
  }

  function parseExpression() {
    let result = parseTerm()

    while (true) {
      if (match('+')) {
        result += parseTerm()
      } else if (match('-')) {
        result -= parseTerm()
      } else {
        break
      }
    }

    return result
  }

  function parseTerm() {
    let result = parseUnary()

    while (true) {
      if (match('*')) {
        result *= parseUnary()
      } else if (match('/')) {
        const divisor = parseUnary()

        if (divisor === 0) {
          throw new Error('Division by zero')
        }

        result /= divisor
      } else {
        break
      }
    }

    return result
  }

  function parseUnary() {
    if (match('+')) {
      return parseUnary()
    }

    if (match('-')) {
      return -parseUnary()
    }

    return parsePrimary()
  }

  function parsePrimary() {
    const token = peek()

    if (token?.type === 'NUMBER') {
      position++
      return token.value
    }

    if (match('(')) {
      const result = parseExpression()

      if (!match(')')) {
        throw new Error('Missing closing parenthesis')
      }

      return result
    }

    throw new Error('Expected a number or opening parenthesis')
  }

  const result = parseExpression()

  if (position !== tokens.length) {
    throw new Error('Unexpected token after expression')
  }

  if (!Number.isFinite(result)) {
    throw new Error('Result is not finite')
  }

  return result
}
