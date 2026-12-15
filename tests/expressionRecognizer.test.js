import test from 'node:test'
import assert from 'node:assert/strict'
import {
  recognizeExpression,
  splitIntoSymbols
} from '../src/recognition/expressionRecognizer.js'
import { read, write } from './helpers.js'

// A perfect reader: returns what was written, as separate tokens.
const perfect = async (strokes) => [...read(strokes)].join(' ')
const join = (latex) => latex.replaceAll(' ', '')

test('groups strokes into symbols and finds decimal points', () => {
  const symbols = splitIntoSymbols(write('12.5+3-4', 0, 0))

  assert.equal(symbols.length, 8)
  assert.deepEqual(
    symbols.map((symbol) => symbol.token),
    [null, null, '.', null, null, null, null, null]
  )
})

test('recognizes a division sign by its shape', () => {
  const dot = (y) => ({ char: 'd', points: [{ x: 70, y }, { x: 73, y: y + 3 }] })
  const bar = { char: 'd', points: [{ x: 54, y: 35 }, { x: 90, y: 35 }] }
  const strokes = [
    ...write('8', 0, 0), dot(20), bar, dot(50), ...write('4', 108, 0)
  ]

  const symbols = splitIntoSymbols(strokes)
  assert.deepEqual(symbols.map(({ strokes }) => strokes.length), [1, 3, 1])
  assert.deepEqual(symbols.map(({ token }) => token), [null, '\\div', null])
})

test('reads long expressions in short parts, in the right order', async () => {
  const lengths = []
  const latex = await recognizeExpression(
    write('123456+78.95-1111111', 0, 0),
    async (strokes) => {
      const result = await perfect(strokes)
      lengths.push(result.split(' ').length)
      return result
    }
  )

  assert.equal(join(latex), '123456+78.95-1111111')
  assert.ok(Math.max(...lengths) <= 4)
})

test('reads a part again when symbols are missing', async () => {
  // Like a real model, this reader loses a symbol in groups of 3 or more.
  const latex = await recognizeExpression(
    write('1111', 0, 0),
    async (strokes) => {
      const tokens = (await perfect(strokes)).split(' ')
      return tokens.slice(0, tokens.length > 2 ? -1 : undefined).join(' ')
    }
  )

  assert.equal(join(latex), '1111')
})

test('recognizes taps and filled-in blobs as dots, but not short minus signs', () => {
  const between = (...points) => [
    ...write('1', 0, 0),
    { char: 'd', points: points.map(([x, y]) => ({ x, y })) },
    ...write('5', 80, 0)
  ]
  const isDot = (...points) => splitIntoSymbols(between(...points))[1].token === '.'

  assert.ok(isDot([60, 60]))
  assert.ok(isDot([52, 38], [66, 36], [70, 52], [54, 50]))
  assert.ok(!isDot([50, 38], [72, 39]))
})
