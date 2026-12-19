import { SAMPLE_RATE } from "./audio.js";

/** How many of the longest recordings decide which languages the chat is spoken in. */
const HEARD_FIRST = 5;

/**
 * Every recording in `names`, one at a time. Each result goes to `keep` as soon
 * as it exists, so a run that is stopped goes on where it was; `done` holds the
 * ones an earlier run wrote. One recording that fails never stops the others.
 */
export async function transcribeAll({ names, read, decode, speech, language, done, keep }) {
  const results = new Map(names.filter((name) => done[name]).map((name) => [name, done[name]]));
  const left = names.filter((name) => !results.has(name));
  if (left.length === 0) return results;
  const spoken = language ? [language] : await languagesSpoken(left, { read, decode, speech });
  for (const name of left) {
    const result = await one(name, spoken);
    results.set(name, result);
    await keep(name, result, results.size);
  }
  return new Map(names.map((name) => [name, results.get(name)]));

  async function one(name, spoken) {
    try {
      const samples = await decode(name, await read(name));
      const heard = spoken.length === 1 ? spoken[0] : await speech.language(samples, spoken);
      return { seconds: samples.length / SAMPLE_RATE, text: await speech.text(samples, heard) };
    } catch (error) {
      return { seconds: 0, text: "", problem: error.message };
    }
  }
}

/**
 * A short recording is easily heard as the wrong language, so the longest ones
 * name the chat's languages and each recording is then heard as one of those.
 */
async function languagesSpoken(names, { read, decode, speech }) {
  const sized = await Promise.all(names.slice(0, 200).map(async (name) => ({ name, bytes: (await read(name)).length })));
  const longest = sized.sort((a, b) => b.bytes - a.bytes).slice(0, HEARD_FIRST);
  const heard = new Set();
  for (const { name } of longest) {
    const samples = await decode(name, await read(name)).catch(() => null);
    if (samples) heard.add(await speech.language(samples));
  }
  return heard.size > 0 ? [...heard] : ["en"];
}
