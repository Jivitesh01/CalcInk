import { getBoundingBox, strokeTouchesBox } from '../recognition/boundingBox.js'

// Preferred size first. Smaller sizes are used only when space is tight.
export const FONT_SIZES = [26, 22, 18]
export const LINE_HEIGHT = 1.2

const GAP = 12 // between the equals sign and its answer
const CLEARANCE = 4 // empty space kept around every answer
const MARGIN = 8 // between an answer and the edge of the page

const clamp = (value, min, max) => Math.max(min, Math.min(value, max))

const overlaps = (a, b) =>
  a.x < b.x + b.width && a.x + a.width > b.x &&
  a.y < b.y + b.height && a.y + a.height > b.y

const grow = (box, amount) => ({
  x: box.x - amount,
  y: box.y - amount,
  width: box.width + amount * 2,
  height: box.height + amount * 2
})

// Checks the ink itself, so an answer may sit inside a large drawn circle.
function inkTouchesBox({ stroke, box: inkBox }, box) {
  const area = grow(box, stroke.width / 2)

  return overlaps(grow(inkBox, 1), area) && strokeTouchesBox(stroke, area)
}

function boxAround(strokes) {
  const boxes = strokes.map(getBoundingBox).filter(Boolean)
  const x = Math.min(...boxes.map((box) => box.x))
  const y = Math.min(...boxes.map((box) => box.y))

  return {
    x,
    y,
    width: Math.max(...boxes.map((box) => box.x + box.width)) - x,
    height: Math.max(...boxes.map((box) => box.y + box.height)) - y
  }
}

// Every position an answer may use, from most to least preferred.
function findCandidates(equation, page, measureText) {
  const sign = boxAround(equation.equalsStrokes)
  const whole = boxAround([...equation.strokes, ...equation.equalsStrokes])
  const right = sign.x + sign.width + GAP

  const sizes = FONT_SIZES.map((fontSize) => ({
    fontSize,
    width: measureText(equation.text, fontSize),
    height: fontSize * LINE_HEIGHT
  }))

  const beside = sizes.map((size) => ({
    ...size,
    x: right,
    y: sign.y + sign.height / 2 - size.height / 2
  }))

  // The equation itself is off the page, so its answer stays with it.
  if (!overlaps(sign, page)) return { beside, others: [] }

  const maxX = page.width - MARGIN
  const maxY = page.height - MARGIN
  const keepInside = (box) => ({
    ...box,
    x: clamp(box.x, MARGIN, Math.max(MARGIN, maxX - box.width)),
    y: clamp(box.y, MARGIN, Math.max(MARGIN, maxY - box.height))
  })

  const below = sizes.map((size) => ({
    ...size,
    x: sign.x,
    y: whole.y + whole.height + GAP
  }))

  const above = sizes.map((size) => ({
    ...size,
    x: sign.x,
    y: whole.y - GAP - size.height
  }))

  return {
    beside: beside
      .filter((box) => box.x + box.width <= maxX)
      .map(keepInside),
    others: [
      ...below.filter((box) => box.y + box.height <= maxY),
      ...above.filter((box) => box.y >= MARGIN),
      // Last resort on a crowded page: beside the sign, pushed inwards.
      beside.at(-1)
    ].map(keepInside)
  }
}

/**
 * Decide where every answer goes.
 *
 * equations:   [{ id, text, equals, strokes, equalsStrokes }]
 * strokes:     all strokes on the page, which answers must not cover
 * page:        { width, height } of the visible page
 * blocked:     other areas to avoid, such as the toolbar
 * measureText: (text, fontSize) => width
 *
 * Returns [{ id, text, x, y, width, height, fontSize }], where x and y are
 * the top-left corner. All answers are placed together, because each one
 * must also avoid the others.
 */
export function layoutAnswers({
  equations,
  strokes,
  page,
  blocked = [],
  measureText
}) {
  const pageBox = { x: 0, y: 0, ...page }
  const ink = strokes
    .map((stroke) => ({ stroke, box: getBoundingBox(stroke) }))
    .filter(({ box }) => box !== null)

  const placed = []

  const countHits = (candidate) => {
    const area = grow(candidate, CLEARANCE)

    return (
      ink.filter((item) => inkTouchesBox(item, area)).length +
      [...blocked, ...placed].filter((box) => overlaps(box, area)).length
    )
  }

  const place = ({ id, text }, box) => placed.push({ id, text, ...box })

  // Always work from top to bottom, so that the result does not depend on
  // the order in which the equations were written.
  const waiting = equations
    .map((equation) => ({
      equation,
      ...findCandidates(equation, pageBox, measureText)
    }))
    .sort((a, b) =>
      a.equation.equals.center.y - b.equation.equals.center.y ||
      a.equation.equals.center.x - b.equation.equals.center.x
    )
    // First serve every answer that fits beside its own equals sign...
    .filter(({ equation, beside }) => {
      const free = beside.find((box) => countHits(box) === 0)

      if (free) place(equation, free)
      return !free
    })

  // ...then find the best remaining spot for the others.
  for (const { equation, beside, others } of waiting) {
    let best = null
    let fewestHits = Infinity

    for (const box of [...beside, ...others]) {
      const hits = countHits(box)

      if (hits < fewestHits) {
        best = box
        fewestHits = hits
      }
    }

    place(equation, best)
  }

  return placed
}
