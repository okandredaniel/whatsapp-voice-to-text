// The whole command with the real speech model: it downloads about 80 MB the first time.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { test } from "node:test";

import { run } from "../../src/cli.js";
import { recording, temporaryFolder, writeZip } from "../helpers.js";

test("hears the language and the words of a real recording", async () => {
  const folder = await temporaryFolder();
  const source = await writeZip(path.join(folder, "chat.zip"), {
    "chat.txt": "Ana: speech.opus (file attached)",
    "speech.opus": recording,
  });
  const out = path.join(folder, "words.txt");
  assert.equal(await run([source, "--model", "base", "--out", out]), 0);
  assert.match(await readFile(out, "utf8"), /ask not what your country can do for you/i);
  assert.match(await readFile(path.join(folder, "words.transcripts.json"), "utf8"), /"language":"en"/);
});
