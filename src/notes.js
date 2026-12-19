// What a run has transcribed so far, kept beside the text file, so a run that
// is stopped goes on where it was.
import { readFile, rename, rm, writeFile } from "node:fs/promises";
import path from "node:path";

import { UserError } from "./errors.js";

/** `setting` names the model and language: another setting starts its own notes. */
export async function openNotes(file, setting) {
  const draft = `${file}.part`;
  const saved = await readNotes(file);
  const results = { ...saved[setting] };

  // Tried now, because the first real write comes after a long download.
  try {
    await writeFile(draft, "");
    await rm(draft);
  } catch (error) {
    throw new UserError(
      `Cannot write in ${path.dirname(file)} (${error.code}). Choose another place with --out.`,
      { cause: error },
    );
  }

  return {
    /** What an earlier run transcribed. `size` tells a recording from another with the same name. */
    done(names, size) {
      const kept = names.filter((name) => {
        const result = Object.hasOwn(results, name) && results[name];
        return result && !result.problem && result.bytes === size(name);
      });
      return Object.fromEntries(kept.map((name) => [name, results[name]]));
    },
    async keep(name, result, bytes) {
      results[name] = { ...result, bytes };
      // Written whole and then renamed, so stopping here never leaves half a file.
      await writeFile(draft, JSON.stringify({ ...saved, [setting]: results }));
      await rename(draft, file);
    },
  };
}

async function readNotes(file) {
  const content = await readFile(file, "utf8").catch(() => "{}");
  try {
    return { ...JSON.parse(content) };
  } catch {
    console.warn(`${path.basename(file)} could not be read, so every voice message is transcribed again.`);
    return {};
  }
}
