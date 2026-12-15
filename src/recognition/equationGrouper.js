import { detectEqualsSign } from './equalsDetector.js'
import { getBoundingBox, strokeTouchesBox } from './boundingBox.js'

// Horizontal-only writing: allow up to 20 degrees of tilt.
const MAX_TILT = Math.PI / 9

// All distances below are multiples of the local handwriting height.
const LINE_TOLERANCE = 0.7
const MAX_GAP = 1.5

function measure(stroke) {
  const box = getBoundingBox(stroke)

  if (!box) return null

  return {
    stroke,
    left: box.x,
    right: box.x + box.width,
    top: box.y,
    bottom: box.y + box.height,
    height: box.height,
    centerY: box.y + box.height / 2
  }
}

// Nothing may run between the two bars. This tells an equals sign apart from
// a digit drawn with separate lines, such as a crossed 7.
function isCrossed({ center, width, separation }, pair, strokes) {
  const gap = {
    x: center.x - width * 0.3,
    y: center.y - separation * 0.3,
    width: width * 0.6,
    height: separation * 0.6
  }

  return strokes.some((stroke) => {
    if (pair.includes(stroke)) return false

    const box = getBoundingBox(stroke)

    return (
      box !== null &&
      box.height > separation &&
      strokeTouchesBox(stroke, gap)
    )
  })
}

// Find every equals sign on the page. A stroke can belong to only one sign,
// so when several pairs are possible the best matching pair wins.
function findEqualsSigns(strokes) {
  const candidates = []

  for (let i = 0; i < strokes.length; i++) {
    for (let j = i + 1; j < strokes.length; j++) {
      const info = detectEqualsSign(strokes[i], strokes[j])

      if (!info || Math.abs(info.angle) > MAX_TILT) continue

      const pair = [strokes[i], strokes[j]]

      if (isCrossed(info, pair, strokes)) continue

      const tag = pair[0].equationId

      candidates.push({
        info,
        pair,
        // Set when both bars already belong to the same equation.
        knownId: tag && tag === pair[1].equationId ? tag : null,
        offset: info.offset
      })
    }
  }

  // Existing signs keep their strokes; new pairs compete on alignment.
  candidates.sort((a, b) =>
    Number(Boolean(b.knownId)) - Number(Boolean(a.knownId)) ||
    a.offset - b.offset
  )

  const usedStrokes = new Set()
  const usedIds = new Set()
  const signs = []

  for (const { info, pair, knownId } of candidates) {
    if (pair.some((stroke) => usedStrokes.has(stroke))) continue

    pair.forEach((stroke) => usedStrokes.add(stroke))

    const id = knownId && !usedIds.has(knownId) ? knownId : null
    if (id) usedIds.add(id)

    signs.push({ info, pair, id })
  }

  return signs
}

// Estimate how tall the writing is, using the digits nearest to the sign.
function estimateHeight(items, info) {
  const heights = items
    .filter((item) =>
      item.right < info.center.x &&
      item.top <= info.center.y &&
      item.bottom >= info.center.y &&
      item.height > info.width * 0.4 &&
      item.height < info.width * 5
    )
    .sort((a, b) => b.right - a.right)
    .slice(0, 3)
    .map((item) => item.height)
    .sort((a, b) => a - b)

  return heights.length > 0
    ? heights[Math.floor(heights.length / 2)]
    : info.width * 1.5
}

// Walk left from the equals sign, following the line of handwriting, until
// there is a large gap or another equation begins.
function collectStrokes(sign, items, signStrokes) {
  const { info, pair, id } = sign
  const height = estimateHeight(items, info)
  const collected = []

  let lineY = info.center.y
  let leftEdge = info.center.x - info.width / 2

  for (const item of items) {
    if (pair.includes(item.stroke)) continue
    if (item.right >= info.center.x - info.width * 0.25) continue

    const distance = Math.abs(item.centerY - lineY)

    if (distance > height * LINE_TOLERANCE) continue
    if (leftEdge - item.right > height * MAX_GAP) break
    if (signStrokes.has(item.stroke)) break

    // An existing equation never absorbs strokes of its neighbour, even if
    // the neighbour's equals sign was erased. A newly written sign may.
    const owner = item.stroke.equationId
    if (id && owner && owner !== id) break

    collected.push({ stroke: item.stroke, distance })
    leftEdge = Math.min(leftEdge, item.left)

    // Follow gently rising or falling handwriting.
    if (item.height >= height * 0.5) {
      lineY = (lineY + item.centerY) / 2
    }
  }

  return collected
}

/**
 * Split all strokes on the page into separate equations.
 *
 * Returns [{ id, equals, equalsStrokes, strokes }]. `id` is null when the
 * equals sign is new and has not been given an equation ID yet.
 */
export function groupEquations(strokes) {
  const signs = findEqualsSigns(strokes)

  if (signs.length === 0) return []

  const signStrokes = new Set(signs.flatMap((sign) => sign.pair))

  const items = strokes
    .map(measure)
    .filter((item) => item !== null)
    .sort((a, b) => b.right - a.right)

  // If two equations claim one stroke, the closest line gets it.
  const claims = new Map()

  for (const sign of signs) {
    for (const { stroke, distance } of collectStrokes(
      sign,
      items,
      signStrokes
    )) {
      const claim = claims.get(stroke)

      if (!claim || distance < claim.distance) {
        claims.set(stroke, { sign, distance })
      }
    }
  }

  return signs
    .map((sign) => ({
      id: sign.id,
      equals: sign.info,
      equalsStrokes: sign.pair,
      strokes: strokes.filter(
        (stroke) => claims.get(stroke)?.sign === sign
      )
    }))
    .filter((equation) => equation.strokes.length > 0)
}
