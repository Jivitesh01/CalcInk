import test from 'node:test'
import assert from 'node:assert/strict'
import { FONT_SIZES, layoutAnswers } from '../src/equations/answerLayout.js'
import { groupEquations } from '../src/recognition/equationGrouper.js'
import { write } from './helpers.js'

const page = { width: 1200, height: 700 }
const measureText = (text, fontSize) => text.length * fontSize * 0.56

// Lay out every equation in `strokes`, using the same answer text for each.
function layout(strokes, text = '42', options = {}) {
  return layoutAnswers({
    equations: groupEquations(strokes).map((equation, i) => ({
      ...equation,
      id: i,
      text
    })),
    strokes,
    page,
    measureText,
    ...options
  }).sort((a, b) => a.id - b.id)
}

const touches = (a, b) =>
  a.x < b.x + b.width && a.x + a.width > b.x &&
  a.y < b.y + b.height && a.y + a.height > b.y

function assertClear(answers, strokes, area = page) {
  for (const answer of answers) {
    assert.ok(
      answer.x >= 0 && answer.x + answer.width <= area.width &&
      answer.y >= 0 && answer.y + answer.height <= area.height,
      'answer is inside the page'
    )
    assert.ok(
      !strokes.some((stroke) => stroke.points.some((point) =>
        touches(answer, { ...point, width: 0.1, height: 0.1 }))),
      'answer does not cover handwriting'
    )
    assert.ok(
      !answers.some((other) => other !== answer && touches(answer, other)),
      'answers do not overlap'
    )
  }
}

// In these tests '=' spans 2-40 px across and 30-46 px down its glyph box.
test('places the answer just right of the equals sign, centred on it', () => {
  for (const [expression, signX] of [['2+3=', 162], ['12+34+5=', 378]]) {
    const [answer] = layout(write(expression, 100, 200))

    assert.equal(answer.x, 100 + signX + 40 + 12)
    assert.equal(answer.y + answer.height / 2, 238)
    assert.equal(answer.fontSize, FONT_SIZES[0])
  }
})

test('moves with the handwriting', () => {
  const [a] = layout(write('2+3=', 100, 200))
  const [b] = layout(write('2+3=', 150, 290))

  assert.deepEqual([b.x - a.x, Math.round(b.y - a.y)], [50, 90])
})

test('shrinks slightly when only a little space is missing', () => {
  const strokes = [...write('2+3=', 50, 200), ...write('4+5=', 314, 200)]
  const [first, second] = layout(strokes, '12345')

  assert.ok(first.fontSize < FONT_SIZES[0])
  assert.equal(first.y + first.height / 2, 238, 'still beside the sign')
  assert.equal(second.fontSize, FONT_SIZES[0])
  assertClear([first, second], strokes)
})

test('moves below when a neighbour leaves no space', () => {
  const strokes = [...write('2+3=', 50, 200), ...write('4+5=', 300, 200)]
  const answers = layout(strokes, '0.3333333333')

  assert.ok(answers[0].y > 270)
  assertClear(answers, strokes)
})

test('stays inside every edge of the page', () => {
  const area = { width: 420, height: 300 }

  for (const [x, y] of [[190, 100], [190, 225], [190, 0], [0, 225]]) {
    const strokes = write('2+3=', x, y)
    assertClear(layout(strokes, '0.3333333333', { page: area }), strokes, area)
  }
})

test('keeps answers apart on a crowded page', () => {
  const strokes = [50, 150, 250, 350].flatMap((y) => [
    ...write('2+3=', 50, y), ...write('4+5=', 330, y)
  ])

  assertClear(layout(strokes, '−123.456'), strokes)
})

test('avoids the toolbar', () => {
  const toolbar = { x: 0, y: 0, width: 1200, height: 60 }
  const [answer] = layout(write('2+3=', 50, 15), '42', { blocked: [toolbar] })

  assert.ok(!touches(answer, toolbar))
})

test('is not disturbed by a circle drawn around the equation', () => {
  const circle = {
    id: -1,
    width: 4,
    points: Array.from({ length: 41 }, (_, i) => ({
      x: 230 + 260 * Math.cos(i * Math.PI / 20),
      y: 235 + 120 * Math.sin(i * Math.PI / 20)
    }))
  }
  const strokes = write('2+3=', 100, 200)
  const plain = layout(strokes)

  assert.deepEqual(layout([...strokes, circle]), plain)
})

test('always returns a position, even without any free space', () => {
  const strokes = write('2+3=', 5, 5)
  const [answer] = layout(strokes, '0.3333333333', {
    page: { width: 210, height: 80 }
  })

  assert.ok(Number.isFinite(answer.x) && Number.isFinite(answer.y))
})
