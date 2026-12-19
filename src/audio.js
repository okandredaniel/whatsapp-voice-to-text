// Turns a recording into what the speech model hears: one channel, 16,000
// samples a second. WhatsApp records Opus, decoded here with no other program.
// Any other format goes through FFmpeg, if the computer has it.
import { spawn } from "node:child_process";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";

import { OggOpusDecoder } from "ogg-opus-decoder";

export const SAMPLE_RATE = 16_000;

/** `damaged` says that part of the recording could not be read, so words may be missing. */
export async function decodeRecording(name, bytes) {
  const extension = path.extname(name).toLowerCase();
  if (extension === ".opus" || extension === ".ogg") return decodeOpus(bytes);
  return { samples: await decodeWithFfmpeg(extension, bytes), damaged: false };
}

async function decodeOpus(bytes) {
  const report = console.error;
  const decoder = new OggOpusDecoder({ sampleRate: SAMPLE_RATE, forceStereo: false });
  try {
    await decoder.ready;
    console.error = () => {}; // The decoder prints every bad packet; `errors` already counts them.
    const { channelData, samplesDecoded, errors } = await decoder.decodeFile(new Uint8Array(bytes));
    if (!samplesDecoded) throw new Error("the recording is empty or damaged");
    return { samples: mixToMono(channelData), damaged: errors.length > 0 };
  } finally {
    console.error = report;
    decoder.free();
  }
}

export function mixToMono(channels) {
  if (channels.length === 1) return channels[0];
  return channels[0].map((_, i) => channels.reduce((sum, channel) => sum + channel[i], 0) / channels.length);
}

/** FFmpeg gets a real file: an .m4a often keeps its index at the end, which a pipe cannot go back to. */
async function decodeWithFfmpeg(extension, bytes) {
  const folder = await mkdtemp(path.join(tmpdir(), "whatsapp-voice-"));
  try {
    const file = path.join(folder, `recording${extension}`);
    await writeFile(file, bytes);
    const raw = await runFfmpeg(file);
    return new Float32Array(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.length - (raw.length % 4)));
  } finally {
    await rm(folder, { recursive: true, force: true });
  }
}

function runFfmpeg(file) {
  // A crafted file could point at an address: "file" lets FFmpeg open nothing on the network.
  const input = ["-nostdin", "-v", "error", "-protocol_whitelist", "file", "-i", file];
  const output = ["-vn", "-ac", "1", "-ar", String(SAMPLE_RATE), "-f", "f32le", "pipe:1"];
  return new Promise((resolve, reject) => {
    const ffmpeg = spawn("ffmpeg", [...input, ...output], { stdio: ["ignore", "pipe", "ignore"] });
    const chunks = [];
    ffmpeg.stdout.on("data", (chunk) => chunks.push(chunk));
    ffmpeg.on("error", () => reject(new Error("this format needs FFmpeg, which is not installed")));
    ffmpeg.on("close", (code) => {
      if (code === 0 && chunks.length > 0) resolve(Buffer.concat(chunks));
      else reject(new Error("the recording could not be opened"));
    });
  });
}
