// The model is sensitive to size and line thickness: a large 9 drawn with a
// thin line was often read as 0. Handwriting is therefore always resized to
// the same height and thickness. Heights from 40 to 50 gave the best results.
const MODEL_HEIGHT = 45
const MODEL_LINE_WIDTH = 4
const MAX_ENLARGEMENT = 4

/**
 * Convert notebook strokes to the format and size the model expects.
 * lineHeight is the height of the tallest symbol in the whole expression, so
 * that small symbols such as "-" keep their size relative to the digits.
 */
export function toModelStrokes(strokes, lineHeight) {
  const scale = Math.min(MODEL_HEIGHT / lineHeight, MAX_ENLARGEMENT)

  return strokes.map((stroke) => {
    const points = stroke.points.map(({ x, y }) => ({
      x: x * scale,
      y: y * scale
    }))

    // A quick tap has one point, but a line needs two different points.
    if (points.length === 1) {
      points.push({ x: points[0].x + 0.01, y: points[0].y })
    }

    return { points, lineWidth: MODEL_LINE_WIDTH }
  })
}
