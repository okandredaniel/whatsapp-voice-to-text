import assert from "node:assert/strict";
import { test } from "node:test";

import { isRecording, recordingsInOrder } from "../src/recordings.js";

const NAME = "PTT-20260216-WA0001.opus";

// WhatsApp writes the same message in the phone's own language. The foreign
// words here are the point of the test: the tool must not depend on them.
const LINES = {
  "Android, English": `2/16/26, 9:05 AM - Daniel: ${NAME} (file attached)`,
  "Android, Portuguese, with the hidden mark": `16/02/2026 09:05 - Daniel: \u200e${NAME} (arquivo anexado)`,
  "Android, German": `16.02.26, 09:05 - Daniel: ${NAME} (Datei angehängt)`,
  "Android, Arabic digits": `١٦\u200f/٢\u200f/٢٠٢٦، ٩:٠٥ ص - دانيال: \u200e${NAME} (الملف مرفق)`,
  "iPhone, English": `\u200e[16/02/26, 09:05:12] Daniel: \u200e<attached: ${NAME}>`,
  "iPhone, Japanese": `\u200e[2026/02/16 9:05:12] Daniel: \u200e<添付ファイル: ${NAME}>`,
};

for (const [phone, line] of Object.entries(LINES)) {
  test(`finds the voice message: ${phone}`, () => {
    assert.deepEqual(recordingsInOrder(line, [NAME]), [NAME]);
  });
}

test("finds a file sent as a document, with spaces in its name", () => {
  const line = "x - Ana: my long talk.m4a (file attached)";
  assert.deepEqual(recordingsInOrder(line, ["talk.m4a", "my long talk.m4a"]), ["my long talk.m4a"]);
});

test("follows the chat's order and names each recording once", () => {
  const chat = "Ana: two.opus\r\nDan: one.opus\r\nAna: did you hear two.opus?";
  assert.deepEqual(recordingsInOrder(chat, ["one.opus", "two.opus"]), ["two.opus", "one.opus"]);
});

test("knows a recording by its extension, in any case", () => {
  assert.deepEqual(["a.opus", "a.M4A", "a.jpg", "opus", "a.opus.txt"].filter(isRecording), [
    "a.opus",
    "a.M4A",
  ]);
});
