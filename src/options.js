import path from "node:path";
import { parseArgs } from "node:util";

import { UserError } from "./errors.js";
import { LANGUAGES, MODELS } from "./models.js";

export const HELP = `Transcribe every voice message of an exported WhatsApp chat, on this computer.

  whatsapp-voice-to-text "WhatsApp Chat with Ana.zip"

  --model base|small|turbo   turbo makes the fewest mistakes, base is the fastest (default: turbo)
  --language en              the language spoken, as Whisper's code (default: heard from the recordings)
  --out chat.txt             where to write the text (default: beside the export)
  --force                    write over the text file if it is already there
  --models-folder <folder>   where the speech model is kept (default: your system's cache folder)
  --help                     show this
`;

const OPTIONS = {
  model: { type: "string", default: "turbo" },
  language: { type: "string" },
  out: { type: "string" },
  force: { type: "boolean", default: false },
  "models-folder": { type: "string" },
  help: { type: "boolean", short: "h", default: false },
};

/** Everything is checked here, before anything is read or downloaded. `null` asks for the help. */
export function readOptions(args) {
  const { values, positionals } = parse(args);
  if (values.help) return null;
  if (positionals.length !== 1) {
    throw new UserError(
      positionals.length === 0
        ? "Name the exported chat. Run with --help to see how."
        : 'Name one export only. Put quotes around a name with spaces: "WhatsApp Chat with Ana.zip"',
    );
  }
  if (!Object.hasOwn(MODELS, values.model)) {
    throw new UserError(`--model is one of: ${Object.keys(MODELS).join(", ")}`);
  }
  const language = values.language?.toLowerCase();
  if (language !== undefined && !LANGUAGES.has(language)) {
    throw new UserError(
      `The speech model does not know the language "${values.language}". Use a code such as en, es, de.`,
    );
  }
  const source = path.resolve(positionals[0]);
  return {
    source,
    model: values.model,
    language,
    out: path.resolve(values.out ?? `${source.replace(/\.zip$/i, "")} - with voice messages.txt`),
    force: values.force,
    modelsFolder: values["models-folder"] && path.resolve(values["models-folder"]),
  };
}

function parse(args) {
  try {
    return parseArgs({ args, options: OPTIONS, allowPositionals: true });
  } catch (error) {
    const [reason] = error.message.split(". ");
    throw new UserError(`${reason}. Run with --help to see the options.`, { cause: error });
  }
}
