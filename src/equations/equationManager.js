import { groupEquations } from '../recognition/equationGrouper.js'

const MAX_CACHED_RESULTS = 500
const BUSY_RETRY_DELAY = 50

/**
 * Keeps one independent record per handwritten equation:
 *
 *   id            stable identity, also stored on its strokes
 *   strokes       the expression's strokes
 *   equalsStrokes the two bars of the equals sign
 *   equals        position, angle and size of the equals sign
 *   key           the expression's stroke IDs, identifying its exact content
 *   status        'pending' | 'answered' | 'invalid' | 'failed'
 *   latex, answer, error
 *
 * Finished strokes never change (an edit creates new stroke IDs), so a result
 * is always valid for its key. Results are cached by key, which lets Undo/Redo
 * restore answers instantly and makes late worker results harmless.
 */
export function createEquationManager({
  recognize,
  evaluate,
  showAnswer,
  hideAnswer,
  isBusy = () => false,
  editDelay = 350
}) {
  const records = new Map()
  const results = new Map()

  let nextEquationId = 1
  let running = false
  let timer = null

  // Call after every change to the strokes, before saving history.
  function sync(strokes) {
    const currentIds = new Set()

    for (const group of groupEquations(strokes)) {
      const id = group.id ?? `eq-${nextEquationId++}`
      currentIds.add(id)

      // Saved on the strokes so that history snapshots keep ownership too.
      for (const stroke of [...group.strokes, ...group.equalsStrokes]) {
        stroke.equationId = id
      }

      updateRecord(id, group)
    }

    for (const id of records.keys()) {
      if (currentIds.has(id)) continue

      records.delete(id)
      hideAnswer(id)
    }

    processNext()
  }

  function updateRecord(id, { strokes, equalsStrokes, equals }) {
    const key = strokes
      .map((stroke) => stroke.id)
      .sort((a, b) => a - b)
      .join(',')

    const previous = records.get(id)

    if (previous?.key === key) {
      // Same expression; the equals sign itself may have been trimmed.
      Object.assign(previous, { strokes, equalsStrokes, equals })
      if (previous.status === 'answered') showAnswer(previous)
      return
    }

    const record = {
      id,
      key,
      strokes,
      equalsStrokes,
      equals,
      status: 'pending',
      latex: null,
      answer: null,
      error: null,
      // Wait briefly after an edit, as a digit may need several strokes.
      readyAt: Date.now() + (previous ? editDelay : 0)
    }

    records.set(id, record)
    hideAnswer(id)

    if (results.has(key)) applyResult(record, results.get(key))
  }

  function applyResult(record, result) {
    Object.assign(record, result)

    if (record.status === 'answered') showAnswer(record)
  }

  function saveResult(key, result) {
    results.set(key, result)

    if (results.size > MAX_CACHED_RESULTS) {
      results.delete(results.keys().next().value)
    }
  }

  // Recognize pending equations one at a time.
  function processNext() {
    clearTimeout(timer)

    if (running) return

    const pending = [...records.values()]
      .filter((record) => record.status === 'pending')
      .sort((a, b) => a.readyAt - b.readyAt)

    if (pending.length === 0) return

    const wait = isBusy()
      ? BUSY_RETRY_DELAY
      : pending[0].readyAt - Date.now()

    if (wait > 0) {
      timer = setTimeout(processNext, wait)
      return
    }

    running = true

    void solve(pending[0]).finally(() => {
      running = false
      processNext()
    })
  }

  async function solve({ key, strokes }) {
    let result

    try {
      const latex = await recognize(strokes)
      result = calculate(latex)
      saveResult(key, result)
    } catch (error) {
      // The recognizer itself failed, so do not remember this result.
      console.error('Recognition failed:', error)
      result = { status: 'failed', error: error.message }
    }

    // The page may have changed while waiting: update only the equations
    // that still contain exactly the strokes that were recognized.
    for (const record of records.values()) {
      if (record.key === key && record.status === 'pending') {
        applyResult(record, result)
      }
    }
  }

  function calculate(latex) {
    if (latex === null) {
      return { status: 'invalid', error: 'No meaningful handwriting' }
    }

    try {
      return { status: 'answered', latex, answer: evaluate(latex) }
    } catch (error) {
      return { status: 'invalid', latex, error: error.message }
    }
  }

  return {
    sync,
    getEquations: () => [...records.values()]
  }
}
