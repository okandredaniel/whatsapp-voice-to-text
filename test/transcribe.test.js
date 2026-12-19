import assert from "node:assert/strict";
import { test } from "node:test";

import { transcribeAll } from "../src/transcribe.js";

const SAMPLE_RATE = 16_000;
const audio = (seconds) => ({ samples: new Float32Array(seconds * SAMPLE_RATE), damaged: false });
const finished = { text: "kept", seconds: 1, language: "es" };

const speech = {
  language: async (_samples, choices) => (choices ?? ["es"])[0],
  text: async (_samples, language) => `in ${language}`,
};

const transcribe = (changes) =>
  transcribeAll({
    names: ["a", "b", "c"],
    size: () => 1,
    read: async () => Buffer.alloc(1),
    decode: async () => audio(1),
    speech,
    done: {},
    keep: async () => {},
    ...changes,
  });

test("keeps the order of the chat and hands over each result as it comes", async () => {
  const kept = [];
  const results = await transcribe({ keep: async (name) => kept.push(name) });
  assert.deepEqual([...results.keys()], ["a", "b", "c"]);
  assert.deepEqual(kept, ["a", "b", "c"]);
  assert.equal(results.get("a").text, "in es");
});

test("a second run transcribes only what is missing", async () => {
  const decoded = [];
  const results = await transcribe({
    done: { a: finished, c: finished },
    language: "en",
    decode: async (name) => {
      decoded.push(name);
      return audio(1);
    },
  });
  assert.deepEqual(decoded, ["b"]);
  assert.deepEqual(
    [...results.values()].map((result) => result.text),
    ["kept", "in en", "kept"],
  );
});

test("a second run still knows the languages the first one heard", async () => {
  const results = await transcribe({
    names: ["long", "short"],
    size: (name) => (name === "long" ? 100 : 1),
    done: { long: finished },
    speech: { ...speech, language: async (_samples, choices) => (choices?.includes("es") ? "es" : "ja") },
  });
  assert.equal(results.get("short").language, "es");
});

test("one broken recording does not stop the others, whichever step it breaks", async () => {
  const broken = async () => {
    throw new Error("broken");
  };
  const steps = {
    read: { read: (name) => (name === "b" ? broken() : Buffer.alloc(1)) },
    decode: { decode: (name) => (name === "b" ? broken() : audio(1)) },
    language: {
      decode: async (name) => audio(name === "b" ? 8 : 1),
      speech: {
        ...speech,
        language: (samples) => (samples.length === 8 * SAMPLE_RATE ? broken() : "es"),
      },
    },
  };
  for (const [step, changes] of Object.entries(steps)) {
    const results = await transcribe(changes);
    assert.equal(results.get("b").problem, "broken", step);
    assert.equal(results.get("c").text, "in es", step);
  }
});

test("in a mixed chat a long recording names its own language and a short one takes the chat's", async () => {
  // "english" is shorter than five Spanish ones, so the first listen never reaches it.
  const seconds = { s1: 20, s2: 20, s3: 20, s4: 20, s5: 20, english: 8, short: 2 };
  const asked = [];
  const results = await transcribe({
    names: Object.keys(seconds),
    size: (name) => seconds[name],
    decode: async (name) => audio(seconds[name]),
    speech: {
      ...speech,
      language: async (samples, choices) => {
        if (choices) asked.push(choices);
        return samples.length === 8 * SAMPLE_RATE ? "en" : "es";
      },
    },
  });
  assert.equal(results.get("english").text, "in en");
  assert.deepEqual(asked, [["es", "en"]]);
});
