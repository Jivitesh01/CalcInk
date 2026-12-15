import './style.css'
import { toModelStrokes } from './recognition/strokeAdapter.js'
import {
  preprocessStrokes,
  isStrokeMeaningful
} from 'ink-on/core'
import { evaluateMath } from './math/evaluator.js'
import { getBoundingBox } from './recognition/boundingBox.js'
import { createEquationManager } from './equations/equationManager.js'

// import { tokenize } from './math/tokenizer.js'
// import { normalizeLatex } from './math/normalizer.js'
// import { parse } from './math/parser.js'

const app = document.querySelector('#app')

app.innerHTML = `
  <div id="controls">
    <button id="undoButton">Undo</button>
    <button id="redoButton">Redo</button>
    <button id="clearButton">Clear</button>
    <button id="penButton">Pen</button>
    <button id="eraserButton">Stroke Eraser</button>
    <button id="pixelEraserButton">Pixel Eraser</button>
    <button id="selectMathButton">Select Math</button>
    <button id="recognizeButton">Recognize Math</button>

    <label>
      Stroke width:
      <input
        id="strokeWidth"
        type="range"
        min="1"
        max="20"
        value="4"
      >
    </label>
  </div>

  <div id="mathResult" hidden>
    <div id="recognizedExpression"></div>
    <div id="calculatedAnswer"></div>
  </div>

  <canvas id="canvas"></canvas>
`

const canvas = document.querySelector('#canvas')
const ctx = canvas.getContext('2d')
const undoButton = document.querySelector('#undoButton')
const redoButton = document.querySelector('#redoButton')
const clearButton = document.querySelector('#clearButton')
const penButton = document.querySelector('#penButton')
const eraserButton = document.querySelector('#eraserButton')
const pixelEraserButton = document.querySelector('#pixelEraserButton')
const strokeWidthInput = document.querySelector('#strokeWidth')
const recognizeButton = document.querySelector('#recognizeButton')
const selectMathButton = document.querySelector('#selectMathButton')
const mathResult = document.querySelector('#mathResult')
const recognizedExpression = document.querySelector('#recognizedExpression')
const calculatedAnswer = document.querySelector('#calculatedAnswer')

undoButton.addEventListener('click', undo)
redoButton.addEventListener('click', redo)
clearButton.addEventListener('click', clearCanvas)
strokeWidthInput.addEventListener('input', (event) => {
  strokeWidth = Number(event.target.value)
})

function clearCanvas() {
  selectionRect = null
  selectionStart = null

  if (strokes.length === 0) {
    redrawCanvas()
    return
  }

  strokes.length = 0
  currentStroke = null

  commitChange()
}

function resizeCanvas() {
  const rect = canvas.getBoundingClientRect()
  const dpr = window.devicePixelRatio || 1

  const width = Math.round(rect.width * dpr)
  const height = Math.round(rect.height * dpr)

  const sizeChanged =
    canvas.width !== width ||
    canvas.height !== height

  if (sizeChanged) {
    canvas.width = width
    canvas.height = height
  }

  ctx.setTransform(dpr, 0, 0, dpr, 0, 0)

  if (sizeChanged) {
    ctx.lineCap = 'round'
    ctx.lineJoin = 'round'
    redrawCanvas()
  }
}


let isDrawing = false
let isPixelErasing = false
let pixelEraserChanged = false
let activePointerId = null
let activeTool = 'pen'
let currentStroke = null
let strokeWidth = 4
let selectionStart = null
let selectionRect = null

const strokes = []
let nextStrokeId = 1

// Increases on every edit, so that late manual results can be ignored.
let notebookRevision = 0

const answerElements = new Map()

const equationManager = createEquationManager({
  recognize: async (equationStrokes) => {
    const result = await recognizeInWorker(
      toModelStrokes(equationStrokes)
    )

    return result === null ? null : result.latex
  },
  evaluate: evaluateMath,
  showAnswer,
  hideAnswer,
  // Never start recognition while the pen is on the page.
  isBusy: () => activePointerId !== null
})

const history = []
let historyIndex = -1
saveHistory()
resizeCanvas()

window.addEventListener('resize', resizeCanvas)

function saveHistory() {
  const snapshot = structuredClone(strokes)

  history.splice(historyIndex + 1)

  history.push(snapshot)

  historyIndex++
}

function restoreHistory() {
  strokes.length = 0

  strokes.push(
    ...structuredClone(history[historyIndex])
  )

  refreshPage()
}

// Redraw the page and bring every equation's answer up to date.
function refreshPage() {
  notebookRevision++
  mathResult.hidden = true

  equationManager.sync(strokes)
  redrawCanvas()
}

// Equations are updated before saving, because the saved strokes
// remember which equation they belong to.
function commitChange() {
  refreshPage()
  saveHistory()
}

function redrawCanvas() {
  ctx.clearRect(
    0,
    0,
    canvas.width,
    canvas.height
  )

  for (const stroke of strokes) {
    if (stroke.points.length === 0) continue

    ctx.lineWidth = stroke.width

    ctx.beginPath()

    const firstPoint = stroke.points[0]

    ctx.moveTo(firstPoint.x, firstPoint.y)

    for (let i = 1; i < stroke.points.length; i++) {
      const point = stroke.points[i]

      ctx.lineTo(point.x, point.y)
    }

    ctx.stroke()
  }

  if (selectionRect !== null) {
  ctx.save()

  ctx.strokeStyle = '#0d9488'
  ctx.lineWidth = 2
  ctx.setLineDash([6, 4])

  ctx.strokeRect(
    selectionRect.x,
    selectionRect.y,
    selectionRect.width,
    selectionRect.height
  )

  ctx.restore()
}

}

function undo() {
  if (historyIndex <= 0) return

  historyIndex--

  restoreHistory()
}

function redo() {
  if (historyIndex >= history.length - 1) return

  historyIndex++

  restoreHistory()
}

function getCanvasPoint(event) {
  const rect = canvas.getBoundingClientRect()

  return {
    x: event.clientX - rect.left,
    y: event.clientY - rect.top
  }
}

function getSelectedStrokes() {
  if (!selectionRect) return []

  return strokes.filter((stroke) => {
    const box = getBoundingBox(stroke)

    if (!box) return false

    return (
      box.x >= selectionRect.x &&
      box.y >= selectionRect.y &&
      box.x + box.width <= selectionRect.x + selectionRect.width &&
      box.y + box.height <= selectionRect.y + selectionRect.height
    )
  })
}

function eraseStroke(event) {
  const point = getCanvasPoint(event)

  const eraserRadius = 15

  for (let i = strokes.length - 1; i >= 0; i--) {
    const stroke = strokes[i]

    for (const strokePoint of stroke.points) {
      const dx = strokePoint.x - point.x
      const dy = strokePoint.y - point.y

      const distance = Math.sqrt(
        dx * dx + dy * dy
      )

      if (distance <= eraserRadius) {

        strokes.splice(i, 1)
        commitChange()

        return
      }
    }
  }
}

function finishPixelErasing(event) {
  if (!isPixelErasing) return

  isPixelErasing = false

  if (pixelEraserChanged) {
    pixelEraserChanged = false
    saveHistory()
  }

  if (canvas.hasPointerCapture(event.pointerId)) {
    canvas.releasePointerCapture(event.pointerId)
  }
}


function erasePixels(point) {
  const eraserRadius = 15
  const updatedStrokes = []
  let changed = false

  for (const stroke of strokes) {
    const survivingSegments = []
    let remainingPoints = []
    let wasErased = false

    for (const strokePoint of stroke.points) {
      const dx = strokePoint.x - point.x
      const dy = strokePoint.y - point.y

      const distance = Math.sqrt(dx * dx + dy * dy)

      if (distance <= eraserRadius + stroke.width / 2) {
        wasErased = true

        if (remainingPoints.length >= 2) {
          survivingSegments.push(remainingPoints)
        }

        remainingPoints = []
      } else {
        remainingPoints.push(strokePoint)
      }
    }

    if (remainingPoints.length >= 2) {
      survivingSegments.push(remainingPoints)
    }

    // The eraser did not affect this stroke.
    // Preserve its original ID and geometry.
    if (!wasErased) {
      updatedStrokes.push(stroke)
      continue
    }

    changed = true

    // The original stroke was modified.
    // Every surviving fragment gets a fresh ID.
    for (const points of survivingSegments) {
      updatedStrokes.push({
        id: nextStrokeId++,
        points,
        width: stroke.width,
        equationId: stroke.equationId
      })
    }
  }

  if (!changed) return

  pixelEraserChanged = true

  strokes.length = 0
  strokes.push(...updatedStrokes)

  refreshPage()
}


function selectTool(tool) {
  activeTool = tool

  penButton.disabled = tool === 'pen'
  eraserButton.disabled = tool === 'strokeEraser'
  pixelEraserButton.disabled = tool === 'pixelEraser'
  selectMathButton.disabled = tool === 'selectMath'
}

penButton.addEventListener('click', () => {
  selectTool('pen')
})

eraserButton.addEventListener('click', () => {
  selectTool('strokeEraser')
})

pixelEraserButton.addEventListener('click', () => {
  selectTool('pixelEraser')
})

selectMathButton.addEventListener('click', () => {
  selectTool('selectMath')
})

selectTool('pen')

canvas.addEventListener('pointerdown', (event) => {
  if (activePointerId !== null) return

  activePointerId = event.pointerId
  canvas.setPointerCapture(event.pointerId)

  if (activeTool === 'selectMath') {
  selectionStart = getCanvasPoint(event)

  selectionRect = {
    x: selectionStart.x,
    y: selectionStart.y,
    width: 0,
    height: 0
  }

  redrawCanvas()
  return
}

  if (activeTool === 'strokeEraser') {
    eraseStroke(event)
    return
  }

if (activeTool === 'pixelEraser') {
  isPixelErasing = true

  canvas.setPointerCapture(event.pointerId)

  erasePixels(getCanvasPoint(event))
  return
}

  isDrawing = true

  canvas.setPointerCapture(event.pointerId)

  const point = getCanvasPoint(event)

  currentStroke = {
    id: nextStrokeId++,
    points: [point],
    width: strokeWidth
  }

  ctx.lineWidth = strokeWidth
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'

  ctx.beginPath()
  ctx.moveTo(point.x, point.y)
})


canvas.addEventListener('pointermove', (event) => {
  if (event.pointerId !== activePointerId) return

  if (activeTool === 'selectMath' && selectionStart !== null) {
  const point = getCanvasPoint(event)

  selectionRect = {
    x: Math.min(selectionStart.x, point.x),
    y: Math.min(selectionStart.y, point.y),
    width: Math.abs(point.x - selectionStart.x),
    height: Math.abs(point.y - selectionStart.y)
  }

  redrawCanvas()
  return
}

  if (isPixelErasing) {
    erasePixels(getCanvasPoint(event))
    return
  }

  if (!isDrawing) return

  const point = getCanvasPoint(event)

  currentStroke.points.push(point)

  ctx.lineTo(point.x, point.y)
  ctx.stroke()
})

function endPointerInteraction(event) {
  if (event.pointerId !== activePointerId) return

  if (activeTool === 'selectMath') {
  selectionStart = null

  const selectedStrokes = getSelectedStrokes()

  console.log('Selected strokes:', selectedStrokes.length)

  redrawCanvas()
}

  if (isPixelErasing) {
    finishPixelErasing(event)
  } else if (isDrawing) {
    finishStroke(event)
  }

  if (canvas.hasPointerCapture(event.pointerId)) {
    canvas.releasePointerCapture(event.pointerId)
  }

  activePointerId = null
}

canvas.addEventListener('pointerup', endPointerInteraction)

canvas.addEventListener('pointercancel', endPointerInteraction)

canvas.addEventListener('lostpointercapture', (event) => {
  if (event.pointerId !== activePointerId) return

  if (activeTool === 'selectMath') {
  selectionStart = null
}

  if (isPixelErasing) {
    finishPixelErasing(event)
  } else if (isDrawing) {
    finishStroke(event)
  }

  activePointerId = null
})

recognizeButton.addEventListener('click', async () => {
  if (strokes.length === 0) {
    console.log('Nothing to recognize')
    return
  }

  recognizeButton.disabled = true
  recognizeButton.textContent = 'Recognizing...'

  try {
const start = performance.now()
const requestRevision = notebookRevision

const selectedStrokes = getSelectedStrokes()

if (selectedStrokes.length === 0) {
  console.log('Please select an equation first')
  return
}

const modelStrokes = toModelStrokes(selectedStrokes)

const afterAdapter = performance.now()

const result = await recognizeInWorker(modelStrokes)

const end = performance.now()

console.log(
  'Stroke adapter:',
  (afterAdapter - start).toFixed(2),
  'ms'
)

console.log(
  'Recognition including preprocessing:',
  (end - afterAdapter).toFixed(2),
  'ms'
)

console.log(
  'Total time:',
  (end - start).toFixed(2),
  'ms'
)

    if (requestRevision !== notebookRevision) {
      console.log('Ignoring result: the page has changed')
      return
    }

    if (result === null) {
      console.log('Not enough handwriting to recognize')
      return
    }

    console.log('Recognized LaTeX:', result.latex)
    console.log('Inference time:', result.totalMs, 'ms')
    try {
  const answer = evaluateMath(result.latex)

  console.log('Calculated Answer:', answer)

  recognizedExpression.textContent = `Recognized: ${result.latex}`
  calculatedAnswer.textContent = `Answer: ${answer}`

  mathResult.hidden = false
} catch (error) {
  console.log(
    'Could not calculate expression:',
    error.message
  )

  mathResult.hidden = true
}

  } catch (error) {
    console.error('Recognition failed:', error)

  } finally {
    recognizeButton.disabled = false
    recognizeButton.textContent = 'Recognize Math'
  }
})

function finishStroke(event) {
  if (!isDrawing) return

  isDrawing = false

  if (currentStroke && currentStroke.points.length > 0) {
    strokes.push(currentStroke)
    commitChange()
  }

  currentStroke = null

  if (canvas.hasPointerCapture(event.pointerId)) {
    canvas.releasePointerCapture(event.pointerId)
  }
}
  
  
const recognitionWorker = new Worker(
  new URL('./recognition/recognitionWorker.js', import.meta.url),
  { type: 'module' }
)

let workerFailed = false
let nextRecognitionId = 0

const pendingRecognitions = new Map()

recognitionWorker.onmessage = (event) => {
  const { type, id, result, message } = event.data

  if (type === 'MODEL_READY') {
    console.log('CalcInk worker model loaded successfully!')
    return
  }

  if (type === 'MODEL_ERROR') {
    console.error('Worker model loading failed:', message)
    return
  }

  if (
    type === 'RECOGNITION_RESULT' ||
    type === 'RECOGNITION_ERROR'
  ) {
    const pending = pendingRecognitions.get(id)

    if (!pending) return

    pendingRecognitions.delete(id)

    if (type === 'RECOGNITION_ERROR') {
      pending.reject(new Error(message))
    } else {
      pending.resolve(result)
    }
  }
}

recognitionWorker.onerror = (error) => {
  workerFailed = true
  console.error('Worker error:', error.message)

  for (const pending of pendingRecognitions.values()) {
    pending.reject(new Error('Recognition worker failed'))
  }

  pendingRecognitions.clear()
}



function recognizeInWorker(modelStrokes) {
  // Requests sent while the model is loading wait inside the worker.
  if (workerFailed) {
    return Promise.reject(
      new Error('Recognition worker failed')
    )
  }

  if (!isStrokeMeaningful(modelStrokes)) {
    return Promise.resolve(null)
  }

  let input

  try {
    input = preprocessStrokes(modelStrokes)
  } catch (error) {
    return Promise.reject(error)
  }

  const id = ++nextRecognitionId

  return new Promise((resolve, reject) => {
    pendingRecognitions.set(id, { resolve, reject })

    try {
      recognitionWorker.postMessage({
        type: 'RECOGNIZE',
        id,
        input
      })
    } catch (error) {
      pendingRecognitions.delete(id)
      reject(error)
    }
  })
}

function hideAnswer(equationId) {
  answerElements.get(equationId)?.remove()
  answerElements.delete(equationId)
}

// Each equation owns at most one answer element.
function showAnswer({ id, answer, equals: equalsInfo }) {
  const canvasRect = canvas.getBoundingClientRect()

  // Determine the writing direction.
  const ux = Math.cos(equalsInfo.angle)
  const uy = Math.sin(equalsInfo.angle)

  // Position the answer beyond the right edge of =.
  const gap = 12
  const distance = equalsInfo.width / 2 + gap

  const x = equalsInfo.center.x + ux * distance
  const y = equalsInfo.center.y + uy * distance

  let answerElement = answerElements.get(id)

  if (!answerElement) {
    answerElement = document.createElement('span')
    answerElement.className = 'equation-answer'
    answerElement.dataset.equationId = id

    answerElements.set(id, answerElement)
    document.body.appendChild(answerElement)
  }

  answerElement.textContent = String(answer)

  answerElement.style.left =
    `${canvasRect.left + window.scrollX + x}px`

  answerElement.style.top =
    `${canvasRect.top + window.scrollY + y}px`

  answerElement.style.transform =
    `translateY(-50%) rotate(${equalsInfo.angle}rad)`
}
