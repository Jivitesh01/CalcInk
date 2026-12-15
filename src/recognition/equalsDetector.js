
function getLineInfo(stroke) {
  const points = stroke.points

  if (points.length < 2) return null

  const first = points[0]
  const last = points[points.length - 1]

  const dx = last.x - first.x
  const dy = last.y - first.y
  const length = Math.hypot(dx, dy)


if (length < 8 || length > 90) {
  return null
}


  let pathLength = 0

  for (let i = 1; i < points.length; i++) {
    pathLength += Math.hypot(
      points[i].x - points[i - 1].x,
      points[i].y - points[i - 1].y
    )
  }

  if (pathLength > length * 1.25) return null

  return {
    center: {
      x: (first.x + last.x) / 2,
      y: (first.y + last.y) / 2
    },
    length,
    ux: dx / length,
    uy: dy / length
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

  if (lengthRatio < 0.65) return null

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

  if (along > averageLength * 0.3) return null

  if (
    separation < averageLength * 0.08 ||
    separation > averageLength * 0.65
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
    separation
  }
}
