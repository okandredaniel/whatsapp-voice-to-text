// Finds the voice messages a chat names.
//
// WhatsApp writes dates and the word for "attached" in the phone's own
// language, so nothing here reads either. A line belongs to a recording when it
// holds the recording's file name, which is the same in every language.

const EXTENSION = "\\.(?:opus|ogg|m4a|aac|mp3|amr|wav)";
const ENDS_AS_RECORDING = new RegExp(`${EXTENSION}$`, "i");
const HOLDS_RECORDING = new RegExp(EXTENSION, "i");
// WhatsApp puts invisible direction marks (U+200E, U+200F) right before a name.
const FILE_NAME = new RegExp(`[^\\s<>:"/\\\\|?*\\u200e\\u200f]+${EXTENSION}`, "gi");

export const isRecording = (name) => ENDS_AS_RECORDING.test(name);

/** The recordings among `names`, a Set, that one line of the chat carries. */
export function recordingsInLine(line, names) {
  if (!HOLDS_RECORDING.test(line)) return [];
  const found = new Set((line.match(FILE_NAME) ?? []).filter((name) => names.has(name)));
  // A file sent as a document can have spaces in its name.
  for (const name of names) if (name.includes(" ") && line.includes(name)) found.add(name);
  // "my talk.m4a" also ends in "talk.m4a": only the whole name counts.
  return [...found].filter((name) => ![...found].some((other) => other !== name && other.endsWith(name)));
}

/** The recordings the chat names, in the order they were sent. */
export function recordingsInOrder(text, recordings) {
  const ordered = [];
  const pending = new Set(recordings);
  for (const line of text.split(/\r?\n/)) {
    for (const name of recordingsInLine(line, pending)) {
      ordered.push(name);
      pending.delete(name);
    }
  }
  return ordered;
}
