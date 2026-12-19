// Puts each transcript under the message that carried the recording.
import { recordingsInLine } from "./recordings.js";

/** The chat's text with every transcript in place. Recordings the text never names go at the end. */
export function chatWithTranscripts(text, transcripts) {
  const pending = new Set(transcripts.keys());
  const lines = [];
  for (const line of text.split(/\r?\n/)) {
    lines.push(line);
    for (const name of recordingsInLine(line, pending)) {
      lines.push(transcriptLine(transcripts.get(name)));
      pending.delete(name);
    }
  }
  if (pending.size > 0) {
    lines.push("", "Recordings the chat text does not name:");
    for (const name of pending) lines.push(name, transcriptLine(transcripts.get(name)));
  }
  return lines.join("\n");
}

/** Whether this tool wrote the text. */
export const hasTranscripts = (text) => /^ {4}\[voice message[,\]]/m.test(text);

function transcriptLine({ seconds, text, problem, damaged }) {
  if (problem) return `    [voice message] (${problem})`;
  const note = damaged ? " (part of this recording is damaged, so words may be missing)" : "";
  return `    [voice message, ${clock(seconds)}] ${text || "(no speech heard)"}${note}`;
}

export function clock(seconds) {
  const whole = Math.round(seconds);
  const two = (value) => String(value).padStart(2, "0");
  const [hours, minutes, rest] = [Math.floor(whole / 3600), Math.floor((whole % 3600) / 60), whole % 60];
  return hours > 0 ? `${hours}:${two(minutes)}:${two(rest)}` : `${minutes}:${two(rest)}`;
}
