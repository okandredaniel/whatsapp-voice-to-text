import assert from "node:assert/strict";
import { mkdtemp, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { test } from "node:test";

import { isRecording, openExport, readChatText } from "../src/export.js";

const folder = () => mkdtemp(path.join(tmpdir(), "wa-"));

test("the chat is the text file that names the recordings, not another one that was shared in it", async () => {
  const dir = await folder();
  await writeFile(path.join(dir, "notes.txt"), "a long shared note ".repeat(50));
  await writeFile(path.join(dir, "_chat.txt"), "\uFEFF[1] Ana: <attached: one.opus>");
  await writeFile(path.join(dir, "one.opus"), "x");
  const chat = await openExport(dir);
  const { name, text } = await readChatText(chat);
  assert.equal(name, "_chat.txt");
  assert.ok(text.startsWith("[1]"));
  assert.deepEqual(chat.names.filter(isRecording), ["one.opus"]);
  assert.equal(chat.size("one.opus"), 1);
});

test("says what to do when the file is missing, is no zip, or holds no chat", async () => {
  const dir = await folder();
  await assert.rejects(openExport(path.join(dir, "gone.zip")), /There is no file/);
  await writeFile(path.join(dir, "note.zip"), "hello");
  await assert.rejects(openExport(path.join(dir, "note.zip")), /not a \.zip/);
  await assert.rejects(readChatText(await openExport(await folder())), /no chat text/);
});
