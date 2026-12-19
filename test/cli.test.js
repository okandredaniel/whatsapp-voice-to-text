import assert from "node:assert/strict";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { test } from "node:test";

import { run } from "../src/cli.js";
import { recording, temporaryFolder, writeZip } from "./helpers.js";

const TEXT = "Ana: one.opus (file attached)\nDan: two.opus (file attached)";

/** Everything is real but the speech model. `heard` counts what it was asked to transcribe. */
function fakeSpeech() {
  const state = { heard: 0 };
  state.loadSpeech = async () => ({
    language: async () => "en",
    text: async () => `words ${++state.heard}`,
  });
  return state;
}

async function exportedChat(contents = { "chat.txt": TEXT, "one.opus": recording, "two.opus": recording }) {
  const folder = await temporaryFolder();
  const source = await writeZip(path.join(folder, "Ana.zip"), contents);
  return { folder, source, out: path.join(folder, "Ana - with voice messages.txt") };
}

test("writes the chat with every transcript in place", async (t) => {
  t.mock.method(console, "log", () => {});
  const { source, out } = await exportedChat();
  assert.equal(await run([source], fakeSpeech()), 0);
  assert.equal(
    await readFile(out, "utf8"),
    [
      "Ana: one.opus (file attached)",
      "    [voice message, 0:11] words 1",
      "Dan: two.opus (file attached)",
      "    [voice message, 0:11] words 2",
    ].join("\n"),
  );
});

test("a second run uses what the first one kept, and only for the same recording", async (t) => {
  t.mock.method(console, "log", () => {});
  const { source, out } = await exportedChat();
  await run([source], fakeSpeech());

  const again = fakeSpeech();
  await run([source, "--force"], again);
  assert.equal(again.heard, 0);

  const longer = Buffer.concat([recording, recording]);
  await writeZip(source, { "chat.txt": TEXT, "one.opus": longer, "two.opus": recording });
  await run([source, "--force"], again);
  assert.equal(again.heard, 1);
  assert.match(await readFile(out, "utf8"), /words 1/);
});

test("never writes over the export, nor over another file without --force", async () => {
  const { folder, source, out } = await exportedChat();
  const before = await readFile(source);
  await assert.rejects(run([source, "--out", source, "--force"], fakeSpeech()), /the export itself/);
  assert.deepEqual(await readFile(source), before);

  await writeFile(out, "mine");
  await assert.rejects(run([source], fakeSpeech()), /already there/);
  assert.equal(await readFile(out, "utf8"), "mine");
  await assert.rejects(run([source, "--out", folder], fakeSpeech()), /is a folder/);
});

test("says before the work that it cannot write there", async () => {
  const { folder, source } = await exportedChat();
  const speech = fakeSpeech();
  await assert.rejects(run([source, "--out", path.join(folder, "gone", "a.txt")], speech), /Cannot write in/);
  assert.equal(speech.heard, 0);
});

test("does not take a text it wrote earlier for the chat, wherever in the folder it is", async (t) => {
  t.mock.method(console, "log", () => {});
  const folder = await temporaryFolder();
  await mkdir(path.join(folder, "words"));
  await writeFile(path.join(folder, "chat.txt"), "Ana: one.opus");
  await writeFile(path.join(folder, "one.opus"), recording);
  for (const out of [path.join(folder, "a.txt"), path.join(folder, "words", "b.txt")]) {
    await run([folder, "--out", out], fakeSpeech());
    await run([folder, "--out", out, "--force"], fakeSpeech());
    assert.equal(await readFile(out, "utf8"), "Ana: one.opus\n    [voice message, 0:11] words 1");
  }
});

test("starts again when its notes are damaged", async (t) => {
  t.mock.method(console, "log", () => {});
  const warn = t.mock.method(console, "warn", () => {});
  for (const content of ["{ half", "null", "[]"]) {
    const { folder, source } = await exportedChat();
    await writeFile(path.join(folder, "Ana - with voice messages.transcripts.json"), content);
    const speech = fakeSpeech();
    assert.equal(await run([source], speech), 0);
    assert.equal(speech.heard, 2);
  }
  assert.equal(warn.mock.callCount(), 1);
});

test("fails when no voice message could be transcribed, and still writes why", async (t) => {
  t.mock.method(console, "log", () => {});
  const { source, out } = await exportedChat({ "chat.txt": "Ana: one.opus", "one.opus": "not sound" });
  assert.equal(await run([source], fakeSpeech()), 1);
  assert.match(await readFile(out, "utf8"), /\(the recording is empty or damaged\)/);
});

test("says what is wrong with the command before it opens anything", async () => {
  const wrong = {
    "--nothing": /Unknown option/,
    "--language=xx": /does not know the language "xx"/,
    "--model=toString": /--model is one of: base, small, turbo/,
    "second.zip": /Name one export only/,
  };
  for (const [argument, message] of Object.entries(wrong)) {
    await assert.rejects(run(["gone.zip", argument]), { name: "Error", message });
  }
  await assert.rejects(run([]), /Name the exported chat/);
});

test("says that an export made without media holds no voice messages", async () => {
  const { source } = await exportedChat({ "chat.txt": "Ana: <Media omitted>" });
  await assert.rejects(run([source], fakeSpeech()), /Attach media/);
});
