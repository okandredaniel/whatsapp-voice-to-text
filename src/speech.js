// Whisper, the open speech model, running on this computer.
import { LogitsProcessor, LogitsProcessorList, env, pipeline } from "@huggingface/transformers";

import { SAMPLE_RATE } from "./audio.js";

/** Smaller is faster, larger makes fewer mistakes. */
export const MODELS = {
  base: "onnx-community/whisper-base",
  small: "onnx-community/whisper-small",
  turbo: "onnx-community/whisper-large-v3-turbo",
};

class OnlyThese extends LogitsProcessor {
  constructor(tokens) { super(); this.tokens = tokens; }
  _call(_ids, logits) {
    for (const row of logits) {
      const kept = this.tokens.map((token) => row.data[token]);
      row.data.fill(-Infinity);
      this.tokens.forEach((token, i) => { row.data[token] = kept[i]; });
    }
    return logits;
  }
}

export async function loadSpeech({ model, folder, onDownload }) {
  if (folder) env.cacheDir = folder;
  const recognizer = await pipeline("automatic-speech-recognition", MODELS[model], { dtype: "q8", progress_callback: onDownload });
  const { lang_to_id: languages, decoder_start_token_id: start } = recognizer.model.generation_config;

  return {
    /** The language heard in the first 30 seconds, among `choices` when given. */
    async language(samples, choices) {
      const tokens = choices ? choices.map((code) => languages[`<|${code}|>`]) : Object.values(languages);
      const inputs = await recognizer.processor(samples.subarray(0, 30 * SAMPLE_RATE));
      const only = new LogitsProcessorList();
      only.push(new OnlyThese(tokens));
      const out = await recognizer.model.generate({ ...inputs, decoder_input_ids: [start], max_new_tokens: 1, logits_processor: only });
      const picked = Number(out.tolist()[0].at(-1));
      return Object.keys(languages).find((key) => languages[key] === picked).slice(2, -2);
    },
    async text(samples, language) {
      const long = samples.length > 30 * SAMPLE_RATE;
      const { text } = await recognizer(samples, { language, task: "transcribe", ...(long ? { chunk_length_s: 30, stride_length_s: 5 } : {}) });
      return text.trim();
    },
    knows: (code) => `<|${code}|>` in languages,
  };
}
