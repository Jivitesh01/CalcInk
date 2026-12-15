import test from 'node:test'
import assert from 'node:assert/strict'
import { detectEqualsSign } from '../src/recognition/equalsDetector.js'

const stroke = (...points) => ({ points: points.map(([x, y]) => ({ x, y })) })

const top = stroke([0, 0], [20, 1], [40, 0])

test('detects a normal equals sign', () => {
  const sign = detectEqualsSign(top, stroke([0, 16], [40, 16]))

  assert.ok(Math.abs(sign.center.x - 20) < 1)
  assert.ok(Math.abs(sign.center.y - 8) < 1)
})

test('accepts bars drawn in opposite directions or doubled back', () => {
  assert.ok(detectEqualsSign(top, stroke([40, 16], [0, 16])))
  assert.ok(detectEqualsSign(
    top,
    stroke([0, 16], [42, 15], [10, 19], [2, 21])
  ))
})

test('accepts uneven and widely spaced bars, as in real handwriting', () => {
  assert.ok(detectEqualsSign(top, stroke([0, 16], [24, 16])))
  assert.ok(detectEqualsSign(
    stroke([0, 0], [16, 2]),
    stroke([-2, 11], [14, 11])
  ))
})

test('rejects strokes that are not two short parallel lines', () => {
  for (const other of [
    stroke([20, -15], [20, 15]), // the upright of a plus sign
    stroke([60, 16], [100, 16]), // beside, not below
    stroke([0, 90], [40, 90]), // too far below
    stroke([0, 16], [20, 40], [40, 16]), // not straight
    stroke([5, 5])
  ]) {
    assert.equal(detectEqualsSign(top, other), null)
  }
})
