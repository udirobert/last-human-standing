#!/usr/bin/env node
/* NIGHT SHIFT — shipped audio smoke check.
 * Measures exactly the media files that ship in game-off/audio after decode,
 * verifies the generated paper-draw master against its acceptance provenance,
 * and checks that game.js wires the sample with local offline fallbacks.
 * Run: node scripts/smoke-audio.mjs   (exit 0 = pass)
 */
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { createHash } from "node:crypto";
import { spawnSync } from "node:child_process";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const AUDIO = resolve(ROOT, "game-off", "audio");
const LEDGER = resolve(ROOT, "docs/fal-assets/night-shift/pilot/spend-ledger.jsonl");
const sha256 = (buf) => createHash("sha256").update(buf).digest("hex");
let fail = 0;
const bad = (msg) => { fail++; console.error("  ✗ " + msg); };
const ok = (msg) => console.log("  ✓ " + msg);

function probe(path) {
  const fmt = spawnSync("ffprobe", ["-v", "error", "-show_entries", "format=duration:stream=codec_name,sample_rate,channels", "-of", "json", path], { encoding: "utf8", timeout: 15000 });
  if (fmt.status !== 0) return { error: "ffprobe failed" };
  const data = JSON.parse(fmt.stdout || "{}");
  const loud = spawnSync("ffmpeg", ["-hide_banner", "-nostats", "-i", path, "-af", "ebur128=peak=true", "-f", "null", "-"], { encoding: "utf8", timeout: 30000 });
  const text = loud.stderr || "";
  const summary = text.slice(Math.max(0, text.lastIndexOf("Summary:")));
  const integrated = Number.parseFloat((summary.match(/Integrated loudness:\s+I:\s+(-?[0-9.]+)\s+LUFS/) || [])[1]);
  const truePeak = Number.parseFloat((summary.match(/True peak:\s+Peak:\s+(-?[0-9.]+)\s+dBFS/) || [])[1]);
  return {
    duration: Number.parseFloat(data.format?.duration),
    codec: data.streams?.[0]?.codec_name,
    sampleRate: Number(data.streams?.[0]?.sample_rate),
    channels: data.streams?.[0]?.channels,
    integrated,
    truePeak,
  };
}
function silence(path) {
  const r = spawnSync("ffmpeg", ["-hide_banner", "-nostats", "-i", path, "-af", "silencedetect=noise=-45dB:d=0.1", "-f", "null", "-"], { encoding: "utf8", timeout: 15000 });
  const text = r.stderr || "";
  const starts = [...text.matchAll(/silence_start:\s+([0-9.]+)/g)].map((m) => Number(m[1]));
  const ends = [...text.matchAll(/silence_end:\s+([0-9.]+)/g)].map((m) => Number(m[1]));
  const duration = probe(path).duration;
  const leading = starts[0] === 0 && ends.length ? ends[0] : 0;
  const lastEnd = ends.length ? ends[ends.length - 1] : null;
  const lastStart = starts.length ? starts[starts.length - 1] : null;
  const trailing = Number.isFinite(duration) && lastEnd != null && duration - lastEnd < 0.04 && lastStart != null
    ? Math.max(0, duration - lastStart)
    : 0;
  return { leading, trailing };
}

console.log("NIGHT SHIFT audio smoke");
const expected = ["title.mp3", "dawn.mp3", "paper-draw.wav", "wli-intro.mp4"];
const present = readdirSync(AUDIO).filter((f) => !f.startsWith("."));
for (const f of expected) if (!present.includes(f)) bad(`missing shipped audio file ${f}`);
for (const f of present) if (!expected.includes(f)) bad(`stray file in game-off/audio: ${f}`);
if (present.length === expected.length && expected.every((f) => present.includes(f))) ok(`exactly ${expected.length} shipped audio media files`);

const families = {
  "title.mp3": { label: "music", min: -18.5, max: -15.0 },
  "dawn.mp3": { label: "music", min: -19.0, max: -16.0 },
  "wli-intro.mp4": { label: "credit", min: -19.0, max: -15.5 },
  "paper-draw.wav": { label: "tactile one-shot", min: -20.6, max: -19.4 },
};
for (const f of expected) {
  const p = resolve(AUDIO, f);
  if (!existsSync(p)) continue;
  const m = probe(p);
  console.log(`  ${f}: ${m.duration?.toFixed(3)}s · ${m.integrated} LUFS · true peak ${m.truePeak} dBFS · ${(statSync(p).size / 1024).toFixed(0)}KB`);
  const fam = families[f];
  if (!(m.integrated >= fam.min && m.integrated <= fam.max)) bad(`${f} loudness ${m.integrated} outside ${fam.label} target ${fam.min}..${fam.max} LUFS`);
  if (!(m.truePeak <= -0.9)) bad(`${f} true peak ${m.truePeak} above -0.9 dBFS`);
}
ok("all shipped media loudness/peak gates evaluated");

const paper = resolve(AUDIO, "paper-draw.wav");
if (existsSync(paper)) {
  const m = probe(paper);
  if (m.codec !== "pcm_s16le" || m.sampleRate !== 48000 || m.channels !== 2) {
    bad(`paper-draw.wav format drift: ${m.codec}/${m.sampleRate}/${m.channels}ch`);
  }
  if (!(m.duration >= 0.36 && m.duration <= 0.44)) bad(`paper-draw.wav duration ${m.duration} outside 0.36..0.44s`);
  const sil = silence(paper);
  if (sil.leading > 0.03 || sil.trailing > 0.03) bad(`paper-draw.wav silence lead ${sil.leading}s trail ${sil.trailing}s`);
  if (existsSync(LEDGER)) {
    const rows = readFileSync(LEDGER, "utf8").split(/\r?\n/).filter(Boolean).map(JSON.parse);
    const accepted = [...rows].reverse().find((e) => e.event === "accepted" && e.targetPath === "game-off/audio/paper-draw.wav");
    if (!accepted) bad("no accepted ledger provenance for game-off/audio/paper-draw.wav");
    else {
      if (!accepted.humanReviewed) bad("paper-draw acceptance lacks humanReviewed provenance");
      if (sha256(readFileSync(paper)) !== accepted.targetSha256) bad("paper-draw.wav hash differs from latest acceptance ledger");
      if (!/ElevenLabs/.test(accepted.license || "")) bad("paper-draw acceptance lacks ElevenLabs license note");
    }
  } else {
    bad("pilot spend/provenance ledger missing");
  }
}

const game = readFileSync(resolve(ROOT, "game-off", "game.js"), "utf8");
for (const [label, re] of [
  ["paper sample path", /audio\/paper-draw\.wav/],
  ["WebAudio decode path", /decodeAudioData/],
  ["file:\/\/ HTMLAudio path", /location\.protocol === "file:"/],
  ["procedural fallback", /noiseBurst\(\.16, 1800, \.05\)/],
  ["slide wired to the mastered paper draw", /slide:\s+\(\) => playPaperDraw\(\)/],
  ["mute propagation", /setPaperDrawMuted\(\)/],
]) {
  if (!re.test(game)) bad(`game.js missing ${label}`);
}
if (!/https?:\/\//.test((game.match(/paper-draw[^"'\n]*/) || [""])[0])) ok("paper sample is local-only");
const credits = readFileSync(resolve(ROOT, "game-off", "LICENSE-CREDITS.txt"), "utf8");
if (!/ElevenLabs\s+Sound Effects v2/.test(credits) || !/fal\.ai/.test(credits)) bad("LICENSE-CREDITS lacks ElevenLabs/fal paper-draw attribution");

console.log(fail ? `FAIL — ${fail} problem${fail > 1 ? "s" : ""}` : "PASS — audio set measured, licensed, and wired");
process.exit(fail ? 1 : 0);
