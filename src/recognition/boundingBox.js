
export function getBoundingBox(stroke) {
  if (stroke.points.length === 0) {
    return null
  }

  let minX = Infinity
  let minY = Infinity
  let maxX = -Infinity
  let maxY = -Infinity

  for (const point of stroke.points) {
    minX = Math.min(minX, point.x)
    minY = Math.min(minY, point.y)

    maxX = Math.max(maxX, point.x)
    maxY = Math.max(maxY, point.y)
  }

  return {
    x: minX,
    y: minY,
    width: maxX - minX,
    height: maxY - minY
  }
}

// Does the straight line from a to b pass through the box?
function lineTouchesBox(a, b, box) {
  let start = 0
  let end = 1

  for (const [from, to, min, max] of [
    [a.x, b.x, box.x, box.x + box.width],
    [a.y, b.y, box.y, box.y + box.height]
  ]) {
    const change = to - from

    if (change === 0) {
      if (from < min || from > max) return false
      continue
    }

    const t1 = (min - from) / change
    const t2 = (max - from) / change

    start = Math.max(start, Math.min(t1, t2))
    end = Math.min(end, Math.max(t1, t2))

    if (start > end) return false
  }

  return true
}

// Checks the lines between points too, as a fast stroke has few points.
export function strokeTouchesBox({ points }, box) {
  return points.some((point, i) =>
    lineTouchesBox(points[Math.max(0, i - 1)], point, box)
  )
}
