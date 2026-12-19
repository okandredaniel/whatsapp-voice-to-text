import { SAMPLE_RATE } from "./audio.js";

/** How many of the longest recordings name the languages a chat is spoken in. */
const HEARD_FIRST = 5;
/** Under this length a recording is easily heard as the wrong language. */
const CLEAR_SECONDS = 6;

/**
 * Every recording in `names`, one at a time. Each result goes to `keep` as soon
 * as it exists, so a run that is stopped goes on where it was; `done` holds the
 * ones an earlier run wrote. One recording that fails never stops the others.
 *
 * People mix languages in one chat. A recording long enough names its own; a
 * short one is heard as one of the languages the chat has shown so far, which
 * the longest recordings start.
 */
export async function transcribeAll({ names, size, read, decode, speech, language, done, keep }) {
  const results = new Map(names.filter((name) => done[name]).map((name) => [name, done[name]]));
  const left = names.filter((name) => !results.has(name));
  const spoken = new Set();
  const load = async (name) => decode(name, await read(name));
  if (!language) {
    for (const name of [...left].sort((a, b) => size(b) - size(a)).slice(0, HEARD_FIRST)) {
      const samples = await load(name).catch(() => null);
      if (samples) spoken.add(await speech.language(samples));
    }
  }
  for (const name of left) {
    const result = await one(name).catch((error) => ({ seconds: 0, text: "", problem: error.message }));
    results.set(name, result);
    await keep(name, result, results.size);
  }
  return new Map(names.map((name) => [name, results.get(name)]));

  async function one(name) {
    const samples = await load(name);
    const seconds = samples.length / SAMPLE_RATE;
    return { seconds, text: await speech.text(samples, language ?? await heard(samples, seconds)) };
  }

  async function heard(samples, seconds) {
    if (seconds < CLEAR_SECONDS && spoken.size === 1) return [...spoken][0];
    const own = await speech.language(samples, seconds < CLEAR_SECONDS && spoken.size > 0 ? [...spoken] : undefined);
    spoken.add(own);
    return own;
  }
}
