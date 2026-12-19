import { stat, writeFile } from "node:fs/promises";

import { decodeRecording } from "./audio.js";
import { UserError } from "./errors.js";
import { openExport, readChatText } from "./export.js";
import { openNotes } from "./notes.js";
import { HELP, readOptions } from "./options.js";
import { downloadProgress } from "./progress.js";
import { isRecording, recordingsInOrder } from "./recordings.js";
import { transcribeAll } from "./transcribe.js";
import { chatWithTranscripts, clock } from "./write.js";

/** Runs one command and returns its exit code. Tests pass their own `loadSpeech`. */
export async function run(args, { loadSpeech = loadWhisper } = {}) {
  const options = readOptions(args);
  if (!options) {
    console.log(HELP);
    return 0;
  }
  const chat = await openExport(options.source);
  try {
    return await transcribeChat(chat, options, loadSpeech);
  } finally {
    chat.close();
  }
}

async function transcribeChat(chat, { source, out, force, model, language, modelsFolder }, loadSpeech) {
  await checkOutput(out, source, force);
  const text = await readChatText(chat);
  const names = voiceMessages(chat, text);
  const notes = await openNotes(notesFileFor(out), `${model} ${language ?? "auto"}`);
  const done = notes.done(names, chat.size);
  const doneCount = Object.keys(done).length;
  console.log(`Voice messages: ${names.length}${doneCount > 0 ? ` (${doneCount} already transcribed)` : ""}`);

  const started = Date.now();
  const speech = doneCount < names.length ? await loadWithProgress(loadSpeech, model, modelsFolder) : null;
  const results = await transcribeAll({
    names,
    size: chat.size,
    read: chat.read,
    decode: decodeRecording,
    speech,
    language,
    done,
    keep: async (name, result, count) => {
      await notes.keep(name, result, chat.size(name));
      console.log(`${count}/${names.length}  ${printable(name)}  ${result.problem ?? clock(result.seconds)}`);
    },
  });
  await writeFile(out, chatWithTranscripts(text, results), { flag: force ? "w" : "wx" });
  return summarize([...results.values()], (Date.now() - started) / 1000, out);
}

async function loadWithProgress(loadSpeech, model, folder) {
  const progress = downloadProgress();
  try {
    return await loadSpeech({ model, folder, onDownload: progress.update });
  } finally {
    progress.end();
  }
}

/** The voice messages in the order they were sent, then the ones the chat does not name. */
function voiceMessages(chat, text) {
  const recordings = chat.names.filter(isRecording);
  if (recordings.length === 0) {
    throw new UserError(
      'This export holds no voice messages. Export the chat again and choose "Attach media", not "Without media".',
    );
  }
  return [...new Set([...recordingsInOrder(text, recordings), ...recordings])];
}

/** Looked at before the work starts: a run can take an hour. */
async function checkOutput(out, source, force) {
  const [existing, original] = await Promise.all([
    stat(out, { bigint: true }).catch(() => null),
    stat(source, { bigint: true }),
  ]);
  if (!existing) return;
  if (existing.ino === original.ino && existing.dev === original.dev) {
    throw new UserError("--out is the export itself. Choose another name, so the chat is not lost.");
  }
  if (existing.isDirectory()) throw new UserError(`--out is a folder: ${out}. Add a file name to it.`);
  if (!force) {
    throw new UserError(`${out} is already there. Use --force to write over it, or --out for another name.`);
  }
}

const notesFileFor = (out) => `${out.replace(/\.txt$/i, "")}.transcripts.json`;

function summarize(results, elapsed, out) {
  const failed = results.filter((result) => result.problem).length;
  const spoken = results.reduce((sum, result) => sum + result.seconds, 0);
  console.log(`\n${clock(spoken)} of voice messages, done in ${clock(elapsed)}.`);
  if (failed > 0) console.log(`Not transcribed: ${failed}. The file says which and why.`);
  console.log(out);
  return failed === results.length ? 1 : 0;
}

/** A file name comes from the .zip: without control characters it cannot drive the terminal. */
const printable = (name) => name.replace(/\p{Cc}/gu, "?");

/** Loaded only when there is work for it: the speech library is slow to start. */
async function loadWhisper(options) {
  const { loadSpeech } = await import("./speech.js");
  return loadSpeech(options);
}
