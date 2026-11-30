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

self.onmessage = async (event) => {
  const { type, id, input } = event.data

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

initializeModel()
