import { createWriteStream } from "node:fs";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { pipeline } from "node:stream/promises";
import { after } from "node:test";

import yazl from "yazl";

const folders = [];
after(() => Promise.all(folders.map((folder) => rm(folder, { recursive: true, force: true }))));

/** A new folder, deleted when the test file ends. */
export async function temporaryFolder() {
  const folder = await mkdtemp(path.join(tmpdir(), "whatsapp-voice-test-"));
  folders.push(folder);
  return folder;
}

/** 11 seconds of speech. See fixtures/README.md. */
export const recording = await readFile(new URL("fixtures/kennedy-1961.opus", import.meta.url));

/** Writes a .zip from an object of file names and contents. */
export async function writeZip(file, contents) {
  const zip = new yazl.ZipFile();
  for (const [name, content] of Object.entries(contents)) zip.addBuffer(Buffer.from(content), name);
  zip.end();
  await pipeline(zip.outputStream, createWriteStream(file));
  return file;
}
