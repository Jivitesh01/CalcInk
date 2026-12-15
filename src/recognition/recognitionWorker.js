import {
  loadRecognitionModel,
  recognizePreparedMath
} from './modelLoader.js'

let modelReady = false

async function initializeModel() {
  try {
    await loadRecognitionModel()
    modelReady = true

    self.postMessage({ type: 'MODEL_READY' })
  } catch (error) {
    self.postMessage({
      type: 'MODEL_ERROR',
      message: error.message
    })
  }
}

async function handleRequest({ type, id, input }) {
  if (type !== 'RECOGNIZE') return

  try {
    if (!modelReady) {
      throw new Error('Worker model is not ready')
    }

    const result = await recognizePreparedMath(input)

    self.postMessage({
      type: 'RECOGNITION_RESULT',
      id,
      result: result === null
        ? null
        : {
            latex: result.latex,
            totalMs: result.totalMs
          }
    })
  } catch (error) {
    self.postMessage({
      type: 'RECOGNITION_ERROR',
      id,
      message: error.message
    })
  }
}

// Load the model first, then handle requests strictly one at a time.
let queue = initializeModel()

self.onmessage = (event) => {
  queue = queue.then(() => handleRequest(event.data))
}
