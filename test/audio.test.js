import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { test } from "node:test";

import { SAMPLE_RATE, decodeRecording, mixToMono } from "../src/audio.js";
import { recording, temporaryFolder } from "./helpers.js";

const hasFfmpeg = spawnSync("ffmpeg", ["-version"]).status === 0;

test("decodes a WhatsApp recording with no other program", async () => {
  const { samples, damaged } = await decodeRecording("a.opus", recording);
  assert.equal(Math.round(samples.length / SAMPLE_RATE), 11);
  assert.ok(samples.some((sample) => Math.abs(sample) > 0.1));
  assert.equal(damaged, false);
});

test("says when part of a recording is damaged, and refuses an empty one", async (t) => {
  const printed = t.mock.method(console, "error", () => {});
  const broken = Buffer.from(recording);
  broken.fill(0xff, 10_000, 12_000);
  assert.equal((await decodeRecording("a.opus", broken)).damaged, true);
  await assert.rejects(decodeRecording("a.opus", Buffer.alloc(0)), /empty or damaged/);
  assert.equal(printed.mock.callCount(), 0);
});

test("decodes an .m4a with its index at the end", { skip: !hasFfmpeg && "needs FFmpeg" }, async () => {
  const folder = await temporaryFolder();
  const [source, converted] = [path.join(folder, "a.opus"), path.join(folder, "a.m4a")];
  await writeFile(source, recording);
  spawnSync("ffmpeg", ["-v", "error", "-stream_loop", "30", "-i", source, "-c:a", "aac", converted]);
  const { samples } = await decodeRecording("a.m4a", await readFile(converted));
  assert.ok(samples.length / SAMPLE_RATE > 300);
});

test("mixes two channels into one", () => {
  assert.deepEqual([...mixToMono([new Float32Array([1, 0]), new Float32Array([0, 0.5])])], [0.5, 0.25]);
});
