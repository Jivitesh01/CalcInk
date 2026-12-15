
const MIN_LENGTH = 8
const MAX_LENGTH = 200

// Limits for a pair of bars, chosen from measurements of real handwriting.
// Distances are relative to the average length of the two bars.
const MIN_LENGTH_RATIO = 0.5
const MAX_SHIFT = 0.4
const MIN_SEPARATION = 0.08
const MAX_SEPARATION = 1

// Describe a stroke as a straight line, or return null if it is not one.
// Its overall shape is measured rather than the path of the pen, so a line
// that doubles back on itself still counts.
function getLineInfo(stroke) {
  const points = stroke.points

  if (points.length < 2) return null

  const meanX = points.reduce((sum, p) => sum + p.x, 0) / points.length
  const meanY = points.reduce((sum, p) => sum + p.y, 0) / points.length

  let xx = 0
  let yy = 0
  let xy = 0

  for (const { x, y } of points) {
    xx += (x - meanX) ** 2
    yy += (y - meanY) ** 2
    xy += (x - meanX) * (y - meanY)
  }

  // Direction in which the points are spread out the most.
  const angle = Math.atan2(2 * xy, xx - yy) / 2
  const ux = Math.cos(angle)
  const uy = Math.sin(angle)

  const along = points.map(({ x, y }) => x * ux + y * uy)
  const across = points.map(({ x, y }) => y * ux - x * uy)

  const start = Math.min(...along)
  const top = Math.min(...across)
  const length = Math.max(...along) - start
  const thickness = Math.max(...across) - top

  if (length < MIN_LENGTH || length > MAX_LENGTH) return null
  if (thickness > length * 0.25) return null

  const middleAlong = start + length / 2
  const middleAcross = top + thickness / 2

  return {
    center: {
      x: middleAlong * ux - middleAcross * uy,
      y: middleAlong * uy + middleAcross * ux
    },
    length,
    ux,
    uy
  }
}

export function detectEqualsSign(strokeA, strokeB) {
  const a = getLineInfo(strokeA)
  const b = getLineInfo(strokeB)

  if (!a || !b) return null

  // Parallel strokes may be drawn in opposite directions.
  const dot = Math.abs(a.ux * b.ux + a.uy * b.uy)

  if (dot < 0.94) return null

  // Both lines should have approximately similar lengths.
  const lengthRatio =
    Math.min(a.length, b.length) /
    Math.max(a.length, b.length)

  if (lengthRatio < MIN_LENGTH_RATIO) return null

  // Use one consistent direction for both strokes.
  let ux = a.ux
  let uy = a.uy

  // Prefer a direction pointing generally to the right.
  if (ux < 0 || (ux === 0 && uy < 0)) {
    ux = -ux
    uy = -uy
  }

  const dx = b.center.x - a.center.x
  const dy = b.center.y - a.center.y

  // Distance between centers along the line direction.
  const along = Math.abs(dx * ux + dy * uy)

  // Perpendicular separation between the parallel lines.
  const separation = Math.abs(-dx * uy + dy * ux)

  const averageLength = (a.length + b.length) / 2

  if (along > averageLength * MAX_SHIFT) return null

  if (
    separation < averageLength * MIN_SEPARATION ||
    separation > averageLength * MAX_SEPARATION
  ) {
    return null
  }

  // The center of the detected equals sign.
  const center = {
    x: (a.center.x + b.center.x) / 2,
    y: (a.center.y + b.center.y) / 2
  }

  return {
    center,
    angle: Math.atan2(uy, ux),
    width: averageLength,
    separation,
    // How far the bars are shifted sideways; 0 is perfectly aligned.
    offset: along / averageLength
  }
}
