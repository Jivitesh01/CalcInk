import {
  loadVocab,
  preprocessStrokes,
  isStrokeMeaningful
} from 'ink-on/core'
import { CalculatorEngine } from './calculatorEngine.js'

let engine = null
let vocab = null

export async function loadRecognitionModel() {
  vocab = await loadVocab('/models/comer/vocab.json')

  engine = new CalculatorEngine({
    encoderUrl: '/models/comer/encoder_int8.onnx',
    decoderUrl: '/models/comer/decoder_int8.onnx',
    executionProvider: 'wasm'
  }, vocab)

  await engine.init()

  return { engine, vocab }
}

export async function recognizeMath(modelStrokes) {
  if (!engine || !vocab) {
    throw new Error('Recognition model is not loaded yet')
  }

  if (!isStrokeMeaningful(modelStrokes)) {
    return null
  }

  const preprocessStart = performance.now()

const input = preprocessStrokes(modelStrokes)

const preprocessEnd = performance.now()

const result = await engine.recognize(
  input,
  vocab,
  'expression'
)

const inferenceEnd = performance.now()

console.log(
  'Preprocessing:',
  (preprocessEnd - preprocessStart).toFixed(2),
  'ms'
)

console.log(
  'Model inference:',
  (inferenceEnd - preprocessEnd).toFixed(2),
  'ms'
)

  return result
}

export async function recognizePreparedMath(input) {
  if (!engine || !vocab) {
    throw new Error('Recognition model is not loaded yet')
  }

  return await engine.recognize(input, vocab, 'expression')
}