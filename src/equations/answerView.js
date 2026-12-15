import { formatAnswer } from './formatAnswer.js'
import { layoutAnswers } from './answerLayout.js'

/**
 * Shows the answers inside `layer`, an element that covers the canvas.
 * Each equation owns at most one answer element.
 */
export function createAnswerView(layer) {
  const elements = new Map()
  const { fontFamily, fontWeight } = getComputedStyle(layer)
  const measurer = document.createElement('canvas').getContext('2d')

  function measureText(text, fontSize) {
    measurer.font = `${fontWeight} ${fontSize}px ${fontFamily}`
    return measurer.measureText(text).width
  }

  function render({ equations, strokes, blocked }) {
    const placements = layoutAnswers({
      equations: equations
        .filter((equation) => equation.status === 'answered')
        .map((equation) => ({
          ...equation,
          text: formatAnswer(equation.answer)
        })),
      strokes,
      page: { width: layer.clientWidth, height: layer.clientHeight },
      blocked,
      measureText
    })

    const visibleIds = new Set(placements.map(({ id }) => id))

    for (const [id, element] of elements) {
      if (visibleIds.has(id)) continue

      element.remove()
      elements.delete(id)
    }

    for (const { id, text, x, y, fontSize } of placements) {
      let element = elements.get(id)

      if (!element) {
        element = document.createElement('span')
        element.className = 'equation-answer'
        element.dataset.equationId = id

        elements.set(id, element)
        layer.appendChild(element)
      }

      element.textContent = text
      element.style.left = `${x}px`
      element.style.top = `${y}px`
      element.style.fontSize = `${fontSize}px`
    }
  }

  return { render }
}
