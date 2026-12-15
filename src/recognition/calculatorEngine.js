import { InferenceEngine } from 'ink-on/core'

// The only symbols a calculator expression can contain. "/" is left out on
// purpose: a slanted 1 looks the same, and division is written as "÷".
const ALLOWED_SYMBOLS = [
  ...'0123456789.+-()', '\\times', '\\cdot', '\\div'
]

/**
 * The CoMER model knows 113 symbols and may read a looped 9 as "q". ink-on's
 * own decoder also stops after three identical symbols, so 99999 became 999.
 *
 * This decoder only chooses between calculator symbols and has no repeat
 * limit. Decoding always ends, because maxDecodeSteps limits its length.
 */
export class CalculatorEngine extends InferenceEngine {
  constructor(options, vocab) {
    super({ ...options, beamWidth: 1 })

    this.allowedIds = [
      vocab.special_tokens.eos,
      ...ALLOWED_SYMBOLS.map((symbol) => vocab.word2idx[symbol])
    ]
  }

  // Called by InferenceEngine.recognize() when beamWidth is 1.
  async greedyDecode(features, mask, sos, eos, vocabSize) {
    const ids = [sos]

    for (let step = 0; step < this.options.maxDecodeSteps; step++) {
      const logits = await this.runDecoder(features, mask, ids)
      const offset = (ids.length - 1) * vocabSize

      const best = this.allowedIds.reduce((a, b) =>
        logits[offset + b] > logits[offset + a] ? b : a
      )

      if (best === eos) break

      ids.push(best)
    }

    return ids.slice(1)
  }
}
