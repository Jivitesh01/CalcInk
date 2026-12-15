import test from 'node:test'
import assert from 'node:assert/strict'
import { groupEquations } from '../src/recognition/equationGrouper.js'
import { read, write } from './helpers.js'

const texts = (strokes) =>
  groupEquations(strokes).map((group) => read(group.strokes)).sort()

test('ignores handwriting without an equals sign, and a lone equals sign', () => {
  assert.deepEqual(texts([]), [])
  assert.deepEqual(texts(write('2+3', 0, 0)), [])
  assert.deepEqual(texts(write('=', 0, 0)), [])
})

test('separates equations on the same horizontal line', () => {
  assert.deepEqual(
    texts([
      ...write('2+3=', 50, 100),
      ...write('4+5=', 340, 100),
      ...write('6-1=', 630, 100)
    ]),
    ['2+3', '4+5', '6-1']
  )
})

test('separates equations on closely spaced lines', () => {
  assert.deepEqual(
    texts([
      ...write('2+3=', 50, 100),
      ...write('4.5+6=', 50, 190),
      ...write('7-8=', 50, 280)
    ]),
    ['2+3', '4.5+6', '7-8']
  )
})

test('ignores an unfinished line below an equation', () => {
  assert.deepEqual(
    texts([...write('2+3=', 50, 100), ...write('4+5', 50, 190)]),
    ['2+3']
  )
})

test('keeps long expressions whole', () => {
  assert.deepEqual(
    texts(write('123+456-789+12=', 50, 100)),
    ['123+456-789+12']
  )
})

test('supports different writing sizes and slopes', () => {
  for (const options of [
    { scale: 0.5 }, { scale: 2 }, { slope: 0.15 }, { slope: -0.15 }
  ]) {
    assert.deepEqual(texts(write('12+3.4=', 50, 200, options)), ['12+3.4'])
  }
})

test('does not depend on the order in which strokes were drawn', () => {
  assert.deepEqual(
    texts([
      ...write('2+3=', 50, 100),
      ...write('4+5=', 340, 100)
    ].reverse()),
    ['2+3', '4+5']
  )
})

test('does not mistake a digit drawn with three lines for an equals sign', () => {
  const line = (id, ...points) => ({
    id, width: 4, char: '7', points: points.map(([x, y]) => ({ x, y }))
  })

  assert.deepEqual(texts([
    ...write('2+', 0, 0),
    line(-1, [108, 0], [140, 0]),
    line(-2, [140, 0], [125, 35], [118, 70]),
    line(-3, [110, 28], [138, 28])
  ]), [])
})
