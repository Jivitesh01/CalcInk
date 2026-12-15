// Build simple fake handwriting. Every glyph fits in a 40 x 70 box.
const GLYPHS = {
  digit: [[[0, 0], [40, 35], [0, 70]]],
  '+': [[[2, 38], [38, 38]], [[20, 20], [20, 56]]],
  '-': [[[2, 38], [38, 38]]],
  '.': [[[6, 66], [10, 70]]],
  '=': [[[2, 30], [40, 30]], [[2, 46], [40, 46]]]
}

let nextId = 1

export function write(text, x, y, { scale = 1, slope = 0 } = {}) {
  const strokes = []
  let offset = 0

  for (const char of text) {
    for (const points of GLYPHS[char] ?? GLYPHS.digit) {
      strokes.push({
        id: nextId++,
        width: 4,
        char,
        points: points.map(([px, py]) => ({
          x: x + (offset + px) * scale,
          y: y + (py + (offset + px) * slope) * scale
        }))
      })
    }

    offset += char === '.' ? 22 : 54
  }

  return strokes
}

// Text of an equation as written, with one character per stroke.
export function read(strokes) {
  return [...strokes]
    .sort((a, b) => a.points[0].x - b.points[0].x)
    .map((stroke) => stroke.char)
    .join('')
    .replaceAll('++', '+')
}
