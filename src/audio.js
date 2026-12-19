// Turns a recording into what the speech model hears: one channel, 16,000
// samples a second. WhatsApp records Opus, decoded here with no other program.
// Any other format goes through FFmpeg, if the computer has it.
import { spawn } from "node:child_process";

import { OggOpusDecoder } from "ogg-opus-decoder";

export const SAMPLE_RATE = 16_000;

export async function decodeRecording(name, bytes) {
  if (/\.(opus|ogg)$/i.test(name)) return decodeOpus(bytes);
  return decodeWithFfmpeg(bytes);
}

async function decodeOpus(bytes) {
  const decoder = new OggOpusDecoder({ sampleRate: SAMPLE_RATE, forceStereo: false });
  await decoder.ready;
  try {
    const { channelData, samplesDecoded } = await decoder.decodeFile(new Uint8Array(bytes));
    if (!samplesDecoded) throw new Error("the recording is empty or damaged");
    return mono(channelData);
  } finally {
    decoder.free();
  }
}

export function mono(channels) {
  if (channels.length === 1) return channels[0];
  const mixed = new Float32Array(channels[0].length);
  for (const channel of channels) for (let i = 0; i < mixed.length; i++) mixed[i] += channel[i] / channels.length;
  return mixed;
}

function decodeWithFfmpeg(bytes) {
  return new Promise((resolve, reject) => {
    const ffmpeg = spawn("ffmpeg", ["-v", "error", "-i", "pipe:0", "-ac", "1", "-ar", String(SAMPLE_RATE), "-f", "f32le", "pipe:1"], { stdio: ["pipe", "pipe", "ignore"] });
    const out = [];
    ffmpeg.on("error", () => reject(new Error("this format needs FFmpeg, which is not installed")));
    ffmpeg.stdout.on("data", (chunk) => out.push(chunk));
    ffmpeg.on("close", (code) => {
      const raw = Buffer.concat(out);
      if (code !== 0 || raw.length === 0) return reject(new Error("the recording could not be opened"));
      resolve(new Float32Array(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.length - (raw.length % 4))));
    });
    ffmpeg.stdin.on("error", () => {});
    ffmpeg.stdin.end(bytes);
  });
}
