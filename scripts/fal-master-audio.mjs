#!/usr/bin/env node
/* Master a human-approved fal audio candidate for shipment.
 * No provider network calls and no generation: this edits only an already
 * archived local take, then appends hashes and post-decode measurements to the
 * pilot ledger. Default output is WAV for short tactile one-shots so the game
 * does not inherit mp3 encoder delay or pre-echo.
 */
import { existsSync, readFileSync, mkdirSync, appendFileSync, statSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { createHash } from "node:crypto";
import { spawnSync } from "node:child_process";
import { PILOT } from "./fal-pilot-manifest.mjs";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const LEDGER = resolve(ROOT, PILOT.ledger);
const sha256 = (buf) => createHash("sha256").update(buf).digest("hex");

function usage() {
  console.log(`node scripts/fal-master-audio.mjs <job-id> --trim-end <sec> [--trim-start <sec>] [--fade-in <sec>] [--fade-out <sec>] [--target-i -20] [--target-tp -2] [--target-lra 8]

Example:
  node scripts/fal-master-audio.mjs paper-draw-take1 --trim-end 0.92 --fade-out 0.06

Uses the archived raw take as source, applies two-pass loudnorm, writes a WAV
under the pilot mastered/ directory, measures the decoded result, and appends a
mastered event to the ledger.`);
}

const [, , jobId, ...args] = process.argv;
if (!jobId || args.includes("--help")) { usage(); process.exit(jobId ? 0 : 1); }
const opt = (name, fallback) => {
  const i = args.indexOf(name);
  return i >= 0 && args[i + 1] != null ? Number(args[i + 1]) : fallback;
};
const trimStart = opt("--trim-start", 0);
const trimEnd = opt("--trim-end", NaN);
const fadeIn = opt("--fade-in", 0);
const fadeOut = opt("--fade-out", 0.04);
const targetI = opt("--target-i", -20);
const targetTp = opt("--target-tp", -2);
const targetLra = opt("--target-lra", 8);
if (!Number.isFinite(trimEnd) || trimEnd <= 0 || !(trimStart >= 0) || trimStart >= trimEnd || !(fadeIn >= 0) || !(fadeOut >= 0) || fadeIn + fadeOut >= trimEnd - trimStart) {
  console.error("FAIL — provide a valid trim range and non-negative fades inside it");
  process.exit(1);
}
if (!existsSync(LEDGER)) {
  console.error("FAIL — no pilot ledger exists");
  process.exit(1);
}
const entries = readFileSync(LEDGER, "utf8").split(/\r?\n/).filter(Boolean).map(JSON.parse);
const completed = [...entries].reverse().find((e) => e.event === "completed" && e.jobId === jobId);
if (!completed?.rawPath) {
  console.error(`FAIL — no completed raw output for ${jobId}`);
  process.exit(1);
}
const source = resolve(ROOT, completed.rawPath);
if (!existsSync(source)) {
  console.error(`FAIL — archived raw output missing: ${completed.rawPath}`);
  process.exit(1);
}
const rawBytes = readFileSync(source);
if (completed.rawSha256 && sha256(rawBytes) !== completed.rawSha256) {
  console.error(`FAIL — raw source hash no longer matches ledger: ${completed.rawPath}`);
  process.exit(1);
}

function ffmpeg(args, input = null) {
  const r = spawnSync("ffmpeg", args, { encoding: input == null ? "utf8" : undefined, input, timeout: 30000 });
  if (r.status !== 0) throw new Error(`ffmpeg failed (${r.status}): ${String(r.stderr || "").slice(-600)}`);
  return r;
}
function ffprobeDuration(path) {
  const r = spawnSync("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "default=nw=1:nk=1", path], { encoding: "utf8", timeout: 10000 });
  const n = Number.parseFloat((r.stdout || "").trim());
  return Number.isFinite(n) ? n : null;
}
function measureAudio(path) {
  const duration = ffprobeDuration(path);
  const loud = spawnSync("ffmpeg", ["-hide_banner", "-nostats", "-i", path, "-af", "ebur128=peak=true", "-f", "null", "-"], { encoding: "utf8", timeout: 20000 });
  const silence = spawnSync("ffmpeg", ["-hide_banner", "-nostats", "-i", path, "-af", "silencedetect=noise=-45dB:d=0.15", "-f", "null", "-"], { encoding: "utf8", timeout: 20000 });
  const loudText = loud.stderr || "";
  const loudSummary = loudText.slice(Math.max(0, loudText.lastIndexOf("Summary:")));
  const integrated = Number.parseFloat((loudSummary.match(/Integrated loudness:\s+I:\s+(-?[0-9.]+)\s+LUFS/) || [])[1]);
  const truePeak = Number.parseFloat((loudSummary.match(/True peak:\s+Peak:\s+(-?[0-9.]+)\s+dBFS/) || [])[1]);
  const silenceText = silence.stderr || "";
  const starts = [...silenceText.matchAll(/silence_start:\s+([0-9.]+)/g)].map((m) => Number(m[1]));
  const ends = [...silenceText.matchAll(/silence_end:\s+([0-9.]+)/g)].map((m) => Number(m[1]));
  const leadingSilence = starts[0] === 0 && ends.length ? ends[0] : 0;
  const lastEnd = ends.length ? ends[ends.length - 1] : null;
  const lastStart = starts.length ? starts[starts.length - 1] : null;
  const trailingSilence = Number.isFinite(duration) && lastEnd != null && duration - lastEnd < 0.04 && lastStart != null
    ? Math.max(0, duration - lastStart)
    : 0;
  return {
    durationSec: Number.isFinite(duration) ? Number(duration.toFixed(3)) : null,
    integratedLufs: Number.isFinite(integrated) ? integrated : null,
    truePeakDbfs: Number.isFinite(truePeak) ? truePeak : null,
    leadingSilenceSec: Number(leadingSilence.toFixed(3)),
    trailingSilenceSec: Number(trailingSilence.toFixed(3)),
    measurementNote: "decoded mastered file; owner approved the source take by listening",
  };
}

const clipDur = trimEnd - trimStart;
const fadeStart = Math.max(0, clipDur - fadeOut);
const fades = `${fadeIn ? `,afade=t=in:st=0:d=${fadeIn.toFixed(3)}` : ""}${fadeOut ? `,afade=t=out:st=${fadeStart.toFixed(3)}:d=${fadeOut.toFixed(3)}` : ""}`;
const pre = `atrim=${trimStart}:${trimEnd},asetpts=PTS-STARTPTS${fades}`;
const target = `I=${targetI}:TP=${targetTp}:LRA=${targetLra}`;
const first = ffmpeg(["-hide_banner", "-nostats", "-i", source, "-af", `${pre},loudnorm=${target}:print_format=json`, "-f", "null", "-"]);
const jsonStart = first.stderr.lastIndexOf("{");
const jsonEnd = first.stderr.indexOf("}", jsonStart);
if (jsonStart < 0 || jsonEnd < 0) throw new Error("could not parse first-pass loudnorm JSON");
const measured = JSON.parse(first.stderr.slice(jsonStart, jsonEnd + 1));
const loudnorm = [
  `loudnorm=${target}`,
  `measured_I=${measured.input_i}`,
  `measured_TP=${measured.input_tp}`,
  `measured_LRA=${measured.input_lra}`,
  `measured_thresh=${measured.input_thresh}`,
  `offset=${measured.target_offset}`,
  "linear=true",
].join(":");
const outDir = resolve(ROOT, PILOT.outputRoot, completed.stream, "mastered");
mkdirSync(outDir, { recursive: true });
const trimSuffix = trimStart ? `-${String(Math.round(trimStart * 100)).padStart(3, "0")}-${String(Math.round(trimEnd * 100)).padStart(3, "0")}` : "";
const outPath = resolve(outDir, `${jobId}${trimSuffix}.wav`);
ffmpeg([
  "-hide_banner", "-nostats", "-y", "-i", source,
  "-af", `${pre},${loudnorm}`,
  "-ac", "2", "-ar", "48000", "-c:a", "pcm_s16le", outPath,
]);
const outBytes = readFileSync(outPath);
const relOut = outPath.slice(ROOT.length + 1);
const measurements = measureAudio(outPath);
const event = {
  event: "mastered",
  at: new Date().toISOString(),
  project: PILOT.project,
  stream: completed.stream,
  itemId: completed.itemId,
  jobId,
  take: completed.take,
  endpoint: completed.endpoint,
  sourcePath: completed.rawPath,
  sourceSha256: completed.rawSha256,
  masteredPath: relOut,
  masteredSha256: sha256(outBytes),
  masteredBytes: statSync(outPath).size,
  mastering: {
    trimStartSec: trimStart,
    trimEndSec: trimEnd,
    fadeInSec: fadeIn,
    fadeOutSec: fadeOut,
    fadeStartSec: Number(fadeStart.toFixed(3)),
    sampleRate: 48000,
    channels: 2,
    format: "wav/pcm_s16le",
    loudnorm: { i: targetI, tp: targetTp, lra: targetLra, linear: true, measured },
  },
  audioMeasurements: measurements,
  license: completed.license,
};
appendFileSync(LEDGER, JSON.stringify(event) + "\n");
console.log(`mastered ${jobId}`);
console.log(`  ${completed.rawPath} -> ${relOut}`);
console.log(`  duration ${measurements.durationSec}s · ${measurements.integratedLufs} LUFS · true peak ${measurements.truePeakDbfs} dBFS`);
console.log(`  trailing silence ${measurements.trailingSilenceSec}s · bytes ${event.masteredBytes}`);
