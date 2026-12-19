import assert from "node:assert/strict";
import { test } from "node:test";

import { chatWithTranscripts, clock, recordingsInOrder } from "../src/write.js";

const said = (text, seconds = 5) => ({ text, seconds });

// The same voice message as phones in other languages and systems write it.
const LINES = {
  "Android, English": "2/16/26, 9:05 AM - Daniel: PTT-20260216-WA0001.opus (file attached)",
  "Android, Portuguese, with the hidden mark": "16/02/2026 09:05 - Daniel: \u200ePTT-20260216-WA0001.opus (arquivo anexado)",
  "Android, German": "16.02.26, 09:05 - Daniel: PTT-20260216-WA0001.opus (Datei angehängt)",
  "Android, Arabic digits": "١٦‏/٢‏/٢٠٢٦، ٩:٠٥ ص - دانيال: ‎PTT-20260216-WA0001.opus (الملف مرفق)",
  "iPhone, English": "\u200e[16/02/26, 09:05:12] Daniel: \u200e<attached: PTT-20260216-WA0001.opus>",
  "iPhone, Japanese": "\u200e[2026/02/16 9:05:12] Daniel: \u200e<添付ファイル: PTT-20260216-WA0001.opus>",
};
for (const [phone, line] of Object.entries(LINES)) {
  test(`finds the voice message: ${phone}`, () => {
    assert.deepEqual(recordingsInOrder(line, ["PTT-20260216-WA0001.opus"]), ["PTT-20260216-WA0001.opus"]);
  });
}

test("puts each transcript under its own message and changes nothing else", () => {
  const chat = ["a - Ana: hi", "b - Dan: one.opus (file attached)", "c - Ana: one.opus is a funny name", "d - Dan: two.opus (file attached)"].join("\r\n");
  const out = chatWithTranscripts(chat, new Map([["one.opus", said("First.")], ["two.opus", said("", 3)]]));
  assert.deepEqual(out.split("\n"), [
    "a - Ana: hi", "b - Dan: one.opus (file attached)", "    [voice message, 0:05] First.",
    "c - Ana: one.opus is a funny name", "d - Dan: two.opus (file attached)", "    [voice message, 0:03] (no speech heard)",
  ]);
});

test("never drops a recording: the ones the text does not name go at the end, a failed one says why", () => {
  const out = chatWithTranscripts("a - Ana: hi", new Map([["lost.opus", said("Here.")], ["bad.m4a", { text: "", seconds: 0, problem: "the recording could not be opened" }]]));
  assert.match(out, /does not name:\nlost\.opus\n {4}\[voice message, 0:05\] Here\.\nbad\.m4a\n {4}\[voice message\] \(the recording could not be opened\)$/);
});

test("finds a file sent as a document, with spaces in its name", () => {
  assert.deepEqual(recordingsInOrder("x - Ana: my long talk.m4a (file attached)", ["my long talk.m4a"]), ["my long talk.m4a"]);
});

test("writes lengths the way a clock does", () => {
  assert.deepEqual([4, 75, 3671].map(clock), ["0:04", "1:15", "1:01:11"]);
});
