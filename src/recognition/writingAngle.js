
import { getBoundingBox } from './boundingBox.js'

export function estimateWritingAngle(strokes) {
  if (strokes.length < 2) return null

  const centers = strokes
    .map((stroke) => {
      const box = getBoundingBox(stroke)

      if (!box) return null

      return {
        x: box.x + box.width / 2,
        y: box.y + box.height / 2
      }
    })
    .filter((center) => center !== null)

  if (centers.length < 2) return null

  // Find the average position of the stroke centers.
  const meanX =
    centers.reduce((sum, p) => sum + p.x, 0) /
    centers.length

  const meanY =
    centers.reduce((sum, p) => sum + p.y, 0) /
    centers.length

  let covariance = 0
  let varianceX = 0

  for (const point of centers) {
    const dx = point.x - meanX
    const dy = point.y - meanY

    covariance += dx * dy
    varianceX += dx * dx
  }

  // Insufficient horizontal spread to estimate a baseline.
  if (varianceX < 100) return null

  const slope = covariance / varianceX

  return Math.atan(slope)
}
