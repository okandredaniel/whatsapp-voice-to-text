import assert from "node:assert/strict";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { test } from "node:test";

import { MAX_FILE_BYTES, openExport, readChatText } from "../src/export.js";
import { temporaryFolder, writeZip } from "./helpers.js";

test("reads a .zip and the folder it unpacks to in the same way", async () => {
  const folder = await temporaryFolder();
  const contents = { "WhatsApp Chat with Ana.txt": "Ana: one.opus (file attached)", "one.opus": "sound" };
  const zip = await writeZip(path.join(folder, "chat.zip"), contents);
  const unpacked = path.join(folder, "outside", "chat");
  await mkdir(unpacked, { recursive: true });
  for (const [name, content] of Object.entries(contents)) await writeFile(path.join(unpacked, name), content);

  for (const source of [zip, unpacked, path.dirname(unpacked)]) {
    const chat = await openExport(source);
    assert.deepEqual(chat.names.toSorted(), Object.keys(contents).toSorted());
    assert.equal(chat.size("one.opus"), 5);
    assert.equal((await chat.read("one.opus")).toString(), "sound");
    assert.equal(await readChatText(chat), contents["WhatsApp Chat with Ana.txt"]);
    chat.close();
  }
});

test("keeps both recordings when two folders hold the same name", async () => {
  const file = path.join(await temporaryFolder(), "chat.zip");
  const chat = await openExport(
    await writeZip(file, { "old/a.opus": "old", "a.opus": "new", "__MACOSX/._a.opus": "x" }),
  );
  assert.deepEqual(chat.names, ["a.opus", "old/a.opus"]);
  assert.equal((await chat.read("a.opus")).toString(), "new");
  assert.equal((await chat.read("old/a.opus")).toString(), "old");
  chat.close();
});

test("takes the text that names the recordings, not a longer one shared in the chat", async () => {
  const folder = await temporaryFolder();
  await writeFile(path.join(folder, "notes.txt"), "a long shared note ".repeat(50));
  await writeFile(path.join(folder, "_chat.txt"), "\uFEFF[1] Ana: <attached: one.opus>");
  await writeFile(path.join(folder, "one.opus"), "x");
  assert.equal(await readChatText(await openExport(folder)), "[1] Ana: <attached: one.opus>");
});

test("does not read a file that is far too large to be a voice message", async () => {
  const file = path.join(await temporaryFolder(), "chat.zip");
  await writeZip(file, { "huge.opus": Buffer.alloc(MAX_FILE_BYTES + 1) });
  const chat = await openExport(file);
  await assert.rejects(chat.read("huge.opus"), /too large/);
  chat.close();
});

test("says what to do when the export is missing, is not a .zip, is cut short or holds no chat", async () => {
  const folder = await temporaryFolder();
  await assert.rejects(openExport(path.join(folder, "gone.zip")), /There is no file/);

  const note = path.join(folder, "note.zip");
  await writeFile(note, "hello");
  await assert.rejects(openExport(note), /not a \.zip/);

  const whole = await readFile(await writeZip(path.join(folder, "whole.zip"), { "a.opus": "sound" }));
  const cut = path.join(folder, "cut.zip");
  await writeFile(cut, whole.subarray(0, whole.length - 30));
  await assert.rejects(openExport(cut), /damaged or incomplete/);

  await assert.rejects(readChatText(await openExport(await temporaryFolder())), /no chat text/);
});
