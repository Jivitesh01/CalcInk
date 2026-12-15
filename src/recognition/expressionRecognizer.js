import { getBoundingBox } from './boundingBox.js'

// Measured on generated handwriting: parts of 4 symbols were read more
// accurately than whole expressions, and also than shorter parts.
const PART_SIZE = 4

// Size of a decimal point relative to the tallest digit. Dots that were
// filled in with the pen are larger, but unlike a minus sign they are round.
const MAX_DOT_SIZE = 0.2
const MAX_BLOB_SIZE = 0.35

/**
 * Group strokes that sit above or across each other, such as the two lines
 * of "+" or the bar and dots of "÷". Each group is roughly one symbol.
 *
 * Returns [{ strokes, height, token }] from left to right. `token` is set for
 * symbols that are recognized by their shape alone: "." and "\\div".
 */
export function splitIntoSymbols(strokes) {
  const items = strokes
    .map((stroke) => ({ stroke, box: getBoundingBox(stroke) }))
    .filter(({ box }) => box !== null)
    .sort((a, b) => a.box.x - b.box.x)

  const symbols = []

  for (const { stroke, box } of items) {
    const last = symbols.at(-1)
    const bottom = box.y + box.height

    if (last && box.x < last.right) {
      last.strokes.push(stroke)
      last.right = Math.max(last.right, box.x + box.width)
      last.top = Math.min(last.top, box.y)
      last.bottom = Math.max(last.bottom, bottom)
    } else {
      symbols.push({
        strokes: [stroke],
        left: box.x,
        right: box.x + box.width,
        top: box.y,
        bottom
      })
    }
  }

  const lineHeight = Math.max(
    ...symbols.map((symbol) => symbol.bottom - symbol.top)
  )

  return symbols.map((symbol, i) => ({
    strokes: symbol.strokes,
    height: symbol.bottom - symbol.top,
    token: recognizeShape(
      symbol,
      [symbols[i - 1], symbols[i + 1]],
      lineHeight
    )
  }))
}

// The model easily overlooks dots, so symbols with dots are found by shape.
function recognizeShape(symbol, neighbours, lineHeight) {
  if (isDecimalPoint(symbol, neighbours, lineHeight)) return '.'
  if (isDivisionSign(symbol.strokes)) return '\\div'

  return null
}

// A flat bar with one small mark above it and one below.
function isDivisionSign(strokes) {
  if (strokes.length !== 3) return false

  const [bar, ...dots] = strokes
    .map(getBoundingBox)
    .sort((a, b) => b.width - a.width)

  if (bar.height > bar.width * 0.4) return false

  const barY = bar.y + bar.height / 2
  const offsets = dots.map((dot) => dot.y + dot.height / 2 - barY)

  return (
    dots.every((dot) => Math.max(dot.width, dot.height) < bar.width * 0.4) &&
    Math.min(...offsets) < -bar.width * 0.1 &&
    Math.max(...offsets) > bar.width * 0.1
  )
}

// Tiny, or a small round blob, below the middle of the digits beside it.
function isDecimalPoint(symbol, neighbours, lineHeight) {
  const width = symbol.right - symbol.left
  const height = symbol.bottom - symbol.top
  const size = Math.max(width, height)
  const isRound = Math.min(width, height) > size * 0.4

  if (size > lineHeight * (isRound ? MAX_BLOB_SIZE : MAX_DOT_SIZE)) {
    return false
  }

  const middles = neighbours
    .filter((other) => other && other.bottom - other.top > lineHeight * 0.4)
    .map((digit) => (digit.top + digit.bottom) / 2)

  const middle = middles.reduce((sum, y) => sum + y, 0) / middles.length

  // Without a digit beside it, middle is NaN and this is false.
  return (symbol.top + symbol.bottom) / 2 > middle
}

const countTokens = (latex) => latex.split(' ').filter(Boolean).length

/**
 * Recognize an expression in short parts and join the results.
 *
 * The model loses count in long expressions and overlooks decimal points,
 * so dots and division signs are found by their shape and the model reads only
 * what is between them, a few symbols at a time.
 *
 * recognize: async (strokes, lineHeight) => LaTeX tokens separated by spaces,
 * where lineHeight is the height of the tallest symbol in the expression
 */
export async function recognizeExpression(strokes, recognize) {
  const symbols = splitIntoSymbols(strokes)
  const lineHeight = Math.max(...symbols.map(({ height }) => height))
  const recognizePart = (part) => recognize(part, lineHeight)

  const results = []
  let run = []

  const readRun = async () => {
    const parts = Math.ceil(run.length / PART_SIZE)

    for (let i = 0; i < parts; i++) {
      results.push(await readPart(
        run.slice(
          Math.round(i * run.length / parts),
          Math.round((i + 1) * run.length / parts)
        ),
        recognizePart
      ))
    }

    run = []
  }

  for (const symbol of symbols) {
    if (symbol.token) {
      await readRun()
      results.push(symbol.token)
    } else {
      run.push(symbol)
    }
  }

  await readRun()

  return results.join(' ')
}

// If the number of symbols read differs from the number written, read the
// two halves separately and keep whichever result matches better.
async function readPart(symbols, recognize) {
  const whole = await recognize(symbols.flatMap(({ strokes }) => strokes))
  const error = (latex) => Math.abs(countTokens(latex) - symbols.length)

  if (symbols.length === 1 || error(whole) === 0) return whole

  const middle = Math.ceil(symbols.length / 2)
  const left = await readPart(symbols.slice(0, middle), recognize)
  const right = await readPart(symbols.slice(middle), recognize)
  const joined = `${left} ${right}`

  return error(joined) < error(whole) ? joined : whole
}
