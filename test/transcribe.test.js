import assert from "node:assert/strict";
import { test } from "node:test";

import { transcribeAll } from "../src/transcribe.js";

const second = new Float32Array(16_000);
const run = (over) => transcribeAll({
  names: ["a", "b", "c"], read: async (name) => Buffer.alloc(name === "b" ? 900 : 10), decode: async () => second, done: {}, keep: async () => {},
  speech: { language: async (_samples, choices) => (choices ?? ["pt"])[0], text: async (_samples, language) => `in ${language}` }, ...over,
});

test("keeps the order of the chat and writes each result as it comes", async () => {
  const kept = [];
  const results = await run({ keep: async (name) => { kept.push(name); } });
  assert.deepEqual([...results.keys()], ["a", "b", "c"]);
  assert.deepEqual(kept, ["a", "b", "c"]);
  assert.equal(results.get("a").text, "in pt");
});

test("a second run transcribes only what is missing", async () => {
  const heard = [];
  const results = await run({ done: { a: { text: "kept", seconds: 1 }, c: { text: "kept", seconds: 1 } }, decode: async (name) => { heard.push(name); return second; }, language: "en" });
  assert.deepEqual(heard, ["b"]);
  assert.deepEqual([...results].map(([name, each]) => `${name} ${each.text}`), ["a kept", "b in en", "c kept"]);
});

test("one broken recording does not stop the others", async () => {
  const results = await run({ language: "en", decode: async (name) => { if (name === "b") throw new Error("the recording is empty or damaged"); return second; } });
  assert.equal(results.get("b").problem, "the recording is empty or damaged");
  assert.equal(results.get("c").text, "in en");
});
