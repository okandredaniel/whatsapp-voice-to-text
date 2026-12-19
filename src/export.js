// Opens a WhatsApp export, a .zip or the folder it was unpacked to, and reads
// one file at a time: an export can be larger than the computer's memory.
import { createReadStream } from "node:fs";
import { readdir, readFile, stat } from "node:fs/promises";
import path from "node:path";
import { promisify } from "node:util";

import yauzl from "yauzl";

const RECORDING = /\.(opus|ogg|m4a|aac|mp3|amr|wav)$/i;

export const isRecording = (name) => RECORDING.test(name);

/** `read(name)` gives the bytes of one file and `size(name)` their count; `names` holds every file name, without folders. */
export async function openExport(source) {
  const info = await stat(source).catch(() => null);
  if (!info) throw new UserError(`There is no file or folder at ${source}`);
  return info.isDirectory() ? openFolder(source) : openZip(source);
}

/** Something the person can act on: shown as one line, with no stack. */
export class UserError extends Error {}

async function openFolder(folder) {
  const names = (await readdir(folder, { withFileTypes: true })).filter((entry) => entry.isFile()).map((entry) => entry.name);
  const sizes = new Map(await Promise.all(names.map(async (name) => [name, (await stat(path.join(folder, name))).size])));
  return { names, size: (name) => sizes.get(name), read: (name) => readFile(path.join(folder, name)), close: () => {} };
}

async function openZip(file) {
  const head = await firstBytes(file, 2);
  if (head !== "PK") throw new UserError(`${path.basename(file)} is not a .zip. Choose the file WhatsApp made with "Export chat", "Attach media".`);
  const zip = await promisify(yauzl.open)(file, { lazyEntries: true, autoClose: false });
  const entries = new Map();
  await new Promise((resolve, reject) => {
    zip.on("entry", (entry) => {
      const name = entry.fileName.split("/").pop();
      if (name && !entry.fileName.startsWith("__MACOSX/")) entries.set(name, entry);
      zip.readEntry();
    });
    zip.on("end", resolve);
    zip.on("error", reject);
    zip.readEntry();
  });
  const openEntry = promisify(zip.openReadStream.bind(zip));
  return {
    names: [...entries.keys()],
    size: (name) => entries.get(name).uncompressedSize,
    read: async (name) => Buffer.concat(await (await openEntry(entries.get(name))).toArray()),
    close: () => zip.close(),
  };
}

async function firstBytes(file, count) {
  const chunks = await createReadStream(file, { end: count - 1 }).toArray();
  return Buffer.concat(chunks).toString("latin1");
}

/** The chat's own text file: the one that names the most recordings, else the largest. */
export async function readChatText(source) {
  const texts = source.names.filter((name) => /\.txt$/i.test(name));
  if (texts.length === 0) throw new UserError("This export holds no chat text. Export the chat again from WhatsApp and choose \"Attach media\".");
  const recordings = source.names.filter(isRecording);
  let best = null;
  for (const name of texts) {
    const text = (await source.read(name)).toString("utf8").replace(/^\uFEFF/, "");
    const named = recordings.filter((recording) => text.includes(recording)).length;
    if (!best || named > best.named || (named === best.named && text.length > best.text.length)) best = { name, text, named };
  }
  return best;
}
