import assert from "node:assert/strict";
import { test } from "node:test";

import { chatWithTranscripts, clock } from "../src/write.js";

const said = (text, seconds = 5) => ({ text, seconds });

test("puts each transcript under its own message and changes nothing else", () => {
  const chat = [
    "a - Ana: hi",
    "b - Dan: one.opus (file attached)",
    "c - Ana: one.opus is a funny name",
    "d - Dan: two.opus (file attached)",
  ].join("\r\n");
  const transcripts = new Map([
    ["one.opus", said("First.")],
    ["two.opus", said("", 3)],
  ]);
  assert.deepEqual(chatWithTranscripts(chat, transcripts).split("\n"), [
    "a - Ana: hi",
    "b - Dan: one.opus (file attached)",
    "    [voice message, 0:05] First.",
    "c - Ana: one.opus is a funny name",
    "d - Dan: two.opus (file attached)",
    "    [voice message, 0:03] (no speech heard)",
  ]);
});

test("never drops a recording: the unnamed go at the end, and a failed or damaged one says so", () => {
  const transcripts = new Map([
    ["lost.opus", { ...said("Here."), damaged: true }],
    ["bad.m4a", { text: "", seconds: 0, problem: "the recording could not be opened" }],
  ]);
  assert.deepEqual(chatWithTranscripts("a - Ana: hi", transcripts).split("\n"), [
    "a - Ana: hi",
    "",
    "Recordings the chat text does not name:",
    "lost.opus",
    "    [voice message, 0:05] Here. (part of this recording is damaged, so words may be missing)",
    "bad.m4a",
    "    [voice message] (the recording could not be opened)",
  ]);
});

test("writes lengths the way a clock does", () => {
  assert.deepEqual([4, 75, 3671].map(clock), ["0:04", "1:15", "1:01:11"]);
});
