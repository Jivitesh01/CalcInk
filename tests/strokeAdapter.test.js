import test from 'node:test'
import assert from 'node:assert/strict'
import { toModelStrokes } from '../src/recognition/strokeAdapter.js'

const stroke = (height, width) => ({
  id: 1,
  width,
  points: [{ x: 0, y: 0 }, { x: height / 2, y: height }]
})

test('gives the model the same input for any writing size and pen width', () => {
  assert.deepEqual(
    toModelStrokes([stroke(200, 20)], 200),
    toModelStrokes([stroke(30, 1)], 30)
  )
})

test('keeps a small symbol small, and handles a perfectly flat line', () => {
  const [half] = toModelStrokes([stroke(50, 4)], 100)
  const [full] = toModelStrokes([stroke(100, 4)], 100)
  assert.equal(full.points[1].y, half.points[1].y * 2)

  const [flat] = toModelStrokes([stroke(0, 4)], 0)
  assert.ok(flat.points.every(({ x, y }) => x === 0 && y === 0))
})

test('turns a tap into a visible dot', () => {
  const [dot] = toModelStrokes([{ width: 4, points: [{ x: 3, y: 5 }] }], 45)

  assert.equal(dot.points.length, 2)
})
