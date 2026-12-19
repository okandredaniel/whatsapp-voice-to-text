// Whisper, the open speech model, running on this computer.
import { homedir } from "node:os";
import path from "node:path";

import {
  LogitsProcessor,
  LogitsProcessorList,
  ModelRegistry,
  env,
  pipeline,
} from "@huggingface/transformers";

import { SAMPLE_RATE } from "./audio.js";
import { UserError } from "./errors.js";
import { LANGUAGES, MODELS } from "./models.js";

const TASK = "automatic-speech-recognition";
/** Whisper hears 30 seconds at a time. */
const WINDOW_SECONDS = 30;
const OVERLAP_SECONDS = 5;

/** Leaves the model a choice among these tokens only. */
class AllowOnlyTokens extends LogitsProcessor {
  constructor(tokens) {
    super();
    this.tokens = tokens;
  }

  _call(_inputIds, logits) {
    for (const row of logits) {
      const scores = this.tokens.map((token) => row.data[token]);
      row.data.fill(-Infinity);
      this.tokens.forEach((token, i) => {
        row.data[token] = scores[i];
      });
    }
    return logits;
  }
}

/** Where the system keeps what a program can download again. */
export function defaultModelsFolder(platform = process.platform, variables = process.env) {
  const caches = {
    darwin: path.join(homedir(), "Library", "Caches"),
    win32: variables.LOCALAPPDATA ?? path.join(homedir(), "AppData", "Local"),
  };
  const base = caches[platform] ?? variables.XDG_CACHE_HOME ?? path.join(homedir(), ".cache");
  return path.join(base, "whatsapp-voice-to-text");
}

/** `onDownload` is called only when the model is not on this computer yet. */
export async function loadSpeech({ model, folder = defaultModelsFolder(), onDownload }) {
  env.cacheDir = folder;
  const recognizer = await loadModel(MODELS[model], onDownload);
  const { lang_to_id: tokens, decoder_start_token_id: start } = recognizer.model.generation_config;
  const codes = new Map(Object.entries(tokens).map(([tag, token]) => [token, tag.slice(2, -2)]));

  return {
    /** The language heard in the first 30 seconds, among `choices` when given. */
    async language(samples, choices) {
      const allowed = (choices ?? [...LANGUAGES]).map((code) => tokens[`<|${code}|>`]);
      const processors = new LogitsProcessorList();
      processors.push(new AllowOnlyTokens(allowed));
      const inputs = await recognizer.processor(samples.subarray(0, WINDOW_SECONDS * SAMPLE_RATE));
      const output = await recognizer.model.generate({
        ...inputs,
        decoder_input_ids: [start],
        max_new_tokens: 1,
        logits_processor: processors,
      });
      return codes.get(Number(output.tolist()[0].at(-1)));
    },

    async text(samples, language) {
      const long = samples.length > WINDOW_SECONDS * SAMPLE_RATE;
      const windows = long ? { chunk_length_s: WINDOW_SECONDS, stride_length_s: OVERLAP_SECONDS } : {};
      const { text } = await recognizer(samples, { language, task: "transcribe", ...windows });
      return text.trim();
    },
  };
}

async function loadModel(id, onDownload) {
  const options = { dtype: "q8" };
  try {
    const cached = await ModelRegistry.is_pipeline_cached(TASK, id, options).catch(() => false);
    return await pipeline(TASK, id, { ...options, progress_callback: cached ? undefined : onDownload });
  } catch (error) {
    throw new UserError(
      `The speech model could not be loaded (${error.message}). ` +
        "The first run downloads it: check the connection and run the same command again.",
      { cause: error },
    );
  }
}
