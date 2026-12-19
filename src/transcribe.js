import { SAMPLE_RATE } from "./audio.js";

/** How many of the longest recordings name the languages a chat is spoken in. */
const HEARD_FIRST = 5;
/** Under this length a recording is easily heard as the wrong language. */
const CLEAR_SECONDS = 6;

/**
 * Transcribes every recording in `names`, one at a time, and returns the results
 * in that order. Each one goes to `keep` as soon as it exists, so a run that is
 * stopped goes on where it was; `done` holds what an earlier run kept. One
 * recording that fails never stops the others.
 *
 * People mix languages in one chat. A recording long enough names its own; a
 * short one is heard as one of the languages the chat has shown so far, which
 * the longest recordings start.
 */
export async function transcribeAll({ names, size, read, decode, speech, language, done, keep }) {
  const results = new Map(names.filter((name) => done[name]).map((name) => [name, done[name]]));
  const pending = names.filter((name) => !results.has(name));
  const spoken = new Set([...results.values()].map((result) => result.language));

  const load = async (name) => decode(name, await read(name));

  async function languageOf(samples, seconds) {
    const short = seconds < CLEAR_SECONDS;
    if (short && spoken.size === 1) return [...spoken][0];
    const heard = await speech.language(samples, short && spoken.size > 0 ? [...spoken] : undefined);
    spoken.add(heard);
    return heard;
  }

  async function transcribeOne(name) {
    const { samples, damaged } = await load(name);
    const seconds = samples.length / SAMPLE_RATE;
    const own = language ?? (await languageOf(samples, seconds));
    return { seconds, language: own, text: await speech.text(samples, own), ...(damaged && { damaged }) };
  }

  if (!language) {
    const longest = [...pending].sort((a, b) => size(b) - size(a)).slice(0, HEARD_FIRST);
    for (const name of longest) {
      try {
        spoken.add(await speech.language((await load(name)).samples));
      } catch {
        // The same recording fails again below, where its problem is kept.
      }
    }
  }

  for (const name of pending) {
    const result = await transcribeOne(name).catch((error) => ({
      seconds: 0,
      text: "",
      problem: error.message,
    }));
    results.set(name, result);
    await keep(name, result, results.size);
  }
  return new Map(names.map((name) => [name, results.get(name)]));
}
