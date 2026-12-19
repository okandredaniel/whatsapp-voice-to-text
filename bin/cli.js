#!/usr/bin/env node
import { readFile, rename, writeFile } from "node:fs/promises";
import path from "node:path";
import { parseArgs } from "node:util";

import { decodeRecording } from "../src/audio.js";
import { isRecording, openExport, readChatText, UserError } from "../src/export.js";
import { transcribeAll } from "../src/transcribe.js";
import { chatWithTranscripts, clock, recordingsInOrder } from "../src/write.js";

const HELP = `Transcribe every voice message of an exported WhatsApp chat, on this computer.

  whatsapp-voice-to-text "WhatsApp Chat with Ana.zip"

  --model base|small|turbo   turbo makes the fewest mistakes, base is the fastest (default: turbo)
  --language pt              the language spoken, as two letters (default: heard from the recordings)
  --out chat.txt             where to write (default: next to the export)
  --models-folder <folder>   where the speech model is kept
`;

async function main() {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: { model: { type: "string", default: "turbo" }, language: { type: "string" }, out: { type: "string" }, "models-folder": { type: "string" }, help: { type: "boolean", short: "h" } },
  });
  if (values.help || positionals.length !== 1) { console.log(HELP); process.exitCode = values.help ? 0 : 1; return; }

  const source = path.resolve(positionals[0]);
  const base = source.replace(/\.zip$/i, "");
  const out = path.resolve(values.out ?? `${base} - with voice messages.txt`);
  const notes = `${base}.transcripts.json`;

  const chat = await openExport(source);
  const { text } = await readChatText(chat);
  const recordings = chat.names.filter(isRecording);
  if (recordings.length === 0) throw new UserError("This export holds no voice messages. Export the chat again and choose \"Attach media\", not \"Without media\".");
  const named = recordingsInOrder(text, recordings);
  const names = [...named, ...recordings.filter((name) => !named.includes(name))];

  const saved = JSON.parse(await readFile(notes, "utf8").catch(() => "{}"));
  const key = `${values.model} ${values.language ?? "auto"}`;
  const done = Object.fromEntries(Object.entries(saved[key] ?? {}).filter(([, result]) => !result.problem));
  console.log(`${names.length} voice message${names.length === 1 ? "" : "s"} found${Object.keys(done).length > 0 ? `, ${Object.keys(done).length} already written` : ""}.`);

  const { loadSpeech, MODELS } = await import("../src/speech.js");
  if (!(values.model in MODELS)) throw new UserError(`--model is one of: ${Object.keys(MODELS).join(", ")}`);
  const started = Date.now();
  let speech = null;
  if (names.some((name) => !done[name])) {
    speech = await loadSpeech({ model: values.model, folder: values["models-folder"], onDownload: downloadLine() });
    if (values.language && !speech.knows(values.language)) throw new UserError(`The speech model does not know the language "${values.language}". Use two letters, such as en, pt, es, de.`);
  }

  const results = await transcribeAll({
    names, size: chat.size, read: chat.read, decode: decodeRecording, speech, language: values.language, done,
    keep: async (name, result, count) => {
      done[name] = result;
      await writeFile(`${notes}.part`, JSON.stringify({ ...saved, [key]: done }));
      await rename(`${notes}.part`, notes);
      console.log(`${count}/${names.length}  ${name}  ${result.problem ?? clock(result.seconds)}`);
    },
  });
  await writeFile(out, chatWithTranscripts(text, results));
  chat.close();

  const all = [...results.values()];
  const failed = all.filter((result) => result.problem).length;
  console.log(`\n${clock(all.reduce((sum, result) => sum + result.seconds, 0))} of voice messages, done in ${clock((Date.now() - started) / 1000)}.${failed > 0 ? ` ${failed} could not be transcribed; the file says which and why.` : ""}`);
  console.log(out);
}

/** The speech model comes down once. One line, rewritten in place; silent when the model is already here. */
function downloadLine() {
  const files = new Map();
  const started = Date.now();
  let drawn = started + 1000;
  return (event) => {
    if (event.status !== "progress" || !event.total) return;
    files.set(event.file, event);
    const sum = (field) => [...files.values()].reduce((total, each) => total + each[field], 0) / 1e6;
    const whole = [...files.values()].every((each) => each.loaded >= each.total);
    if (Date.now() - drawn < 250 && !(whole && drawn > started + 1000)) return;
    drawn = Date.now();
    process.stderr.write(`\rGetting the speech model, once: ${sum("loaded").toFixed(0)} of ${sum("total").toFixed(0)} MB   ${whole ? "\n" : ""}`);
  };
}

main().catch((error) => {
  console.error(error instanceof UserError ? error.message : error);
  process.exitCode = 1;
});
