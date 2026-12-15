import test from 'node:test'
import assert from 'node:assert/strict'
import { createEquationManager } from '../src/equations/equationManager.js'
import { evaluateMath } from '../src/math/evaluator.js'
import { read, write } from './helpers.js'

const flush = async () => {
  for (let i = 0; i < 5; i++) {
    await new Promise((resolve) => setTimeout(resolve, 2))
  }
}

function setup(options = {}) {
  let shown = []
  const calls = []

  const manager = createEquationManager({
    recognize: async (strokes) => {
      calls.push(read(strokes))
      return read(strokes)
    },
    evaluate: evaluateMath,
    onChange: () => {
      shown = manager.getEquations()
        .filter((equation) => equation.status === 'answered')
        .map((equation) => equation.answer)
    },
    editDelay: 0,
    ...options
  })

  return { manager, calls, answers: () => [...shown].sort() }
}

test('creates a complete record for each equation', async () => {
  const { manager } = setup()
  const strokes = write('2+3=', 50, 100)

  manager.sync(strokes)
  await flush()

  const [record] = manager.getEquations()
  assert.equal(manager.getEquations().length, 1)
  assert.equal(record.status, 'answered')
  assert.equal(record.latex, '2+3')
  assert.equal(record.answer, 5)
  assert.equal(record.strokes.length, 4)
  assert.equal(record.equalsStrokes.length, 2)
  assert.ok(strokes.every((stroke) => stroke.equationId === record.id))
})

test('editing one equation leaves the other alone', async () => {
  const { manager, calls, answers } = setup()
  const first = write('2+3=', 50, 100)
  const second = write('4+5=', 340, 100)

  manager.sync([...first, ...second])
  await flush()
  assert.deepEqual(answers(), [5, 9])

  const erased = first.slice(1)
  manager.sync([...erased, ...second])
  assert.deepEqual(answers(), [9], 'old answer is removed at once')

  calls.length = 0
  manager.sync([...erased, ...second, ...write('7', 50, 100)])
  await flush()
  assert.deepEqual(answers(), [10, 9])
  assert.ok(!calls.includes('4+5'), 'neighbour is not recognized again')
})

test('undo and redo restore answers without recognizing again', async () => {
  const { manager, calls, answers } = setup()
  const strokes = [...write('2+3=', 50, 100), ...write('4+5=', 50, 300)]

  manager.sync(strokes)
  await flush()

  const before = structuredClone(strokes)
  manager.sync(strokes.slice(0, -1))
  const after = structuredClone(strokes.slice(0, -1))
  assert.deepEqual(answers(), [5])

  calls.length = 0
  manager.sync(structuredClone(before))
  assert.deepEqual(answers(), [5, 9])
  manager.sync(structuredClone(after))
  assert.deepEqual(answers(), [5])
  manager.sync([])
  assert.deepEqual(answers(), [])
  manager.sync(structuredClone(before))
  assert.deepEqual(answers(), [5, 9])

  await flush()
  assert.deepEqual(calls, [])
})

test('a late result never appears on a changed or cleared page', async () => {
  let finish
  const { manager, answers } = setup({
    recognize: () => new Promise((resolve) => { finish = resolve })
  })
  const strokes = write('2+3=', 50, 100)

  manager.sync(strokes)
  manager.sync([])
  finish('2+3')
  await flush()
  assert.deepEqual(answers(), [])

  // The finished result is still correct if Undo brings the strokes back.
  manager.sync(structuredClone(strokes))
  assert.deepEqual(answers(), [5])
})

test('erasing an equals sign does not merge neighbouring equations', async () => {
  const { manager, answers } = setup()
  const first = write('2+3=', 50, 100)
  const second = write('4+5=', 290, 100)

  manager.sync([...first, ...second])
  await flush()

  // One bar of the first sign is left, right beside the second equation.
  manager.sync([...first.slice(0, -1), ...second])
  await flush()
  assert.deepEqual(answers(), [9])

  manager.sync([...first.slice(0, -2), ...second])
  await flush()
  assert.deepEqual(answers(), [9])
})

test('an answered expression can be extended with a new equals sign', async () => {
  const { manager, answers } = setup()
  const first = write('2+3=', 50, 100)

  manager.sync(first)
  await flush()
  manager.sync([...first.slice(0, -2), ...write('+4=', 212, 100)])
  await flush()
  assert.deepEqual(answers(), [9])
})

test('bad expressions and recognizer failures do not stop other equations', async () => {
  const { manager, answers } = setup({
    recognize: async (strokes) => {
      if (read(strokes) === '9') throw new Error('boom')
      return read(strokes)
    }
  })
  const error = console.error
  console.error = () => {}

  manager.sync([
    ...write('9=', 50, 100), ...write('2+=', 50, 300), ...write('1+1=', 50, 500)
  ])
  await flush()
  console.error = error

  assert.deepEqual(answers(), [2])
  assert.deepEqual(
    manager.getEquations().map((equation) => equation.status),
    ['failed', 'invalid', 'answered']
  )
})

test('waits while the pen is on the page', async () => {
  let busy = true
  const { manager, calls, answers } = setup({ isBusy: () => busy })

  manager.sync(write('2+3=', 50, 100))
  await flush()
  assert.deepEqual(calls, [])

  busy = false
  await new Promise((resolve) => setTimeout(resolve, 70))
  assert.deepEqual(answers(), [5])
})
