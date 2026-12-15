import test from 'node:test'
import assert from 'node:assert/strict'
import { formatAnswer } from '../src/equations/formatAnswer.js'

test('formats answers for display', () => {
  for (const [answer, text] of [
    [30, '30'],
    [-5, '−5'],
    [-0, '0'],
    [3.5, '3.5'],
    [0.1 + 0.2, '0.3'],
    [1 / 3, '0.3333333333'],
    [123456789012, '123456789012'],
    [2e21, '2×10²¹'],
    [-1 / 3e9, '−3.333333333×10⁻¹⁰']
  ]) {
    assert.equal(formatAnswer(answer), text)
  }
})
