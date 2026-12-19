// Puts each transcript under the message that carried the recording.
//
// WhatsApp writes dates and the word for "attached" in the phone's own
// language, so nothing here reads either. A line belongs to a recording when it
// holds the recording's file name, which is the same in every language.

/** The recordings a chat names, in the order they were sent. */
export function recordingsInOrder(text, recordings) {
  const found = [];
  const left = new Set(recordings);
  for (const line of text.split(/\r?\n/)) for (const name of namesIn(line, left)) { found.push(name); left.delete(name); }
  return found;
}

/** The chat's text with every transcript in place; recordings the text never names go at the end. */
export function chatWithTranscripts(text, transcripts) {
  const left = new Set(transcripts.keys());
  const out = [];
  for (const line of text.split(/\r?\n/)) {
    out.push(line);
    for (const name of namesIn(line, left)) { out.push(asBlock(transcripts.get(name))); left.delete(name); }
  }
  if (left.size > 0) {
    out.push("", "Recordings the chat text does not name:");
    for (const name of left) out.push(name, asBlock(transcripts.get(name)));
  }
  return out.join("\n");
}

const FILE_NAME = /[^\s<>:"/\\|?*\u200e\u200f]+\.(?:opus|ogg|m4a|aac|mp3|amr|wav)/gi;

function namesIn(line, names) {
  if (!/\.(opus|ogg|m4a|aac|mp3|amr|wav)/i.test(line)) return [];
  const exact = (line.match(FILE_NAME) ?? []).filter((name) => names.has(name));
  // A file sent as a document can have spaces in its name.
  return exact.length > 0 ? [...new Set(exact)] : [...names].filter((name) => name.includes(" ") && line.includes(name));
}

const asBlock = ({ seconds, text, problem }) => `    [voice message${seconds ? `, ${clock(seconds)}` : ""}] ${problem ? `(${problem})` : text || "(no speech heard)"}`;

export function clock(seconds) {
  const whole = Math.round(seconds);
  const [h, m, s] = [Math.floor(whole / 3600), Math.floor((whole % 3600) / 60), whole % 60];
  return h > 0 ? `${h}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}` : `${m}:${String(s).padStart(2, "0")}`;
}
