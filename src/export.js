// Opens a WhatsApp export, a .zip or the folder it was unpacked to, and reads
// one file at a time: an export can be larger than the computer's memory.
// Nothing is ever unpacked to disk.
import { open, readdir, readFile, stat } from "node:fs/promises";
import path from "node:path";
import { promisify } from "node:util";

import yauzl from "yauzl";

import { UserError } from "./errors.js";
import { isRecording, recordingsInOrder } from "./recordings.js";
import { hasTranscripts } from "./write.js";

/** Far above any voice message. A small .zip can claim to hold a file of any size. */
export const MAX_FILE_BYTES = 100 * 1024 * 1024;

/**
 * `names` holds every file, `size(name)` gives its bytes as a count and
 * `read(name)` as a Buffer. Call `close()` at the end.
 */
export async function openExport(source) {
  const info = await stat(source).catch(() => null);
  if (!info) throw new UserError(`There is no file or folder at ${source}`);
  const { files, size, read, close } = info.isDirectory() ? await openFolder(source) : await openZip(source);
  return {
    names: [...files.keys()],
    size: (name) => size(files.get(name)),
    read: async (name) => {
      if (size(files.get(name)) > MAX_FILE_BYTES)
        throw new Error("the file is too large to be a voice message");
      return read(files.get(name));
    },
    close,
  };
}

async function openFolder(folder) {
  const found = [];
  for (const relative of await readdir(folder, { recursive: true })) {
    const full = path.join(folder, relative);
    const info = await stat(full).catch(() => null);
    if (info?.isFile()) found.push([relative.split(path.sep).join("/"), { full, size: info.size }]);
  }
  return {
    files: nameFiles(found),
    size: (file) => file.size,
    read: (file) => readFile(file.full),
    close: () => {},
  };
}

async function openZip(source) {
  if (!(await startsAsZip(source))) {
    throw new UserError(
      `${path.basename(source)} is not a .zip. Choose the file WhatsApp made with "Export chat", "Attach media".`,
    );
  }
  let zip;
  try {
    zip = await promisify(yauzl.open)(source, { lazyEntries: true, autoClose: false });
    const entries = await readEntries(zip);
    const openEntry = promisify(zip.openReadStream.bind(zip));
    return {
      files: nameFiles(entries.map((entry) => [entry.fileName, entry])),
      size: (entry) => entry.uncompressedSize,
      read: async (entry) => Buffer.concat(await (await openEntry(entry)).toArray()),
      close: () => zip.close(),
    };
  } catch (error) {
    zip?.close();
    throw new UserError(
      `${path.basename(source)} is damaged or incomplete (${error.message}). Copy it from the phone again.`,
      { cause: error },
    );
  }
}

function readEntries(zip) {
  return new Promise((resolve, reject) => {
    const entries = [];
    zip.on("entry", (entry) => {
      if (!entry.fileName.endsWith("/")) entries.push(entry);
      zip.readEntry();
    });
    zip.on("end", () => resolve(entries));
    zip.on("error", reject);
    zip.readEntry();
  });
}

async function startsAsZip(file) {
  const handle = await open(file);
  try {
    const { buffer } = await handle.read(Buffer.alloc(2), 0, 2, 0);
    return buffer.toString("latin1") === "PK";
  } finally {
    await handle.close();
  }
}

/**
 * Files by name, without folders, as the chat writes them. When two folders
 * hold the same name, the one nearest the top takes it and the other keeps its
 * whole path, so neither is lost.
 */
function nameFiles(found) {
  const files = new Map();
  const depth = (file) => file.split("/").length;
  for (const [file, value] of [...found].sort(([a], [b]) => depth(a) - depth(b))) {
    const name = file.split("/").at(-1);
    // macOS adds these to a .zip it makes. They only look like recordings.
    if (file.startsWith("__MACOSX/") || name.startsWith("._")) continue;
    files.set(files.has(name) ? file : name, value);
  }
  return files;
}

/**
 * The chat's own text: the .txt that names the most recordings, else the
 * longest. A text this tool wrote into the folder earlier comes last.
 */
export async function readChatText(chat) {
  const recordings = chat.names.filter(isRecording);
  const texts = [];
  for (const name of chat.names) {
    if (!/\.txt$/i.test(name) || chat.size(name) > MAX_FILE_BYTES) continue;
    const text = (await chat.read(name)).toString("utf8").replace(/^\uFEFF/, "");
    texts.push({ text, written: hasTranscripts(text), named: recordingsInOrder(text, recordings).length });
  }
  if (texts.length === 0) {
    throw new UserError(
      'This export holds no chat text. Export the chat again from WhatsApp and choose "Attach media".',
    );
  }
  texts.sort((a, b) => a.written - b.written || b.named - a.named || b.text.length - a.text.length);
  return texts[0].text;
}
