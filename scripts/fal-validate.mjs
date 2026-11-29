#!/usr/bin/env node
/* NIGHT SHIFT fal pilot local validation.
 * No fal network calls; validates manifest discipline, ledger integrity,
 * offline-runtime isolation, reference files, output hashes, and size budgets.
 */
import { existsSync, readFileSync, readdirSync, statSync, mkdirSync, writeFileSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { createHash } from "node:crypto";
import { PILOT, expandPilotItems } from "./fal-pilot-manifest.mjs";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const OUT_ROOT = resolve(ROOT, PILOT.outputRoot);
const LEDGER = resolve(ROOT, PILOT.ledger);
let failures = 0;
const warnings = [];
const bad = (msg) => { failures++; console.error(`  ✗ ${msg}`); };
const warn = (msg) => { warnings.push(msg); console.warn(`  ! ${msg}`); };
const ok = (msg) => console.log(`  ✓ ${msg}`);
const sha256 = (buf) => createHash("sha256").update(buf).digest("hex");

function readLedger() {
  if (!existsSync(LEDGER)) return [];
  return readFileSync(LEDGER, "utf8").split(/\r?\n/).filter(Boolean).map((line, i) => {
    try { return JSON.parse(line); } catch { bad(`ledger line ${i + 1} is not valid JSON`); return null; }
  }).filter(Boolean);
}

console.log("NIGHT SHIFT fal pilot validation");

const jobs = expandPilotItems();
const ids = new Set();
for (const job of jobs) {
  if (ids.has(job.jobId)) bad(`duplicate job id ${job.jobId}`);
  ids.add(job.jobId);
  const endpointMeta = PILOT.endpoints[job.endpoint];
  if (!endpointMeta) bad(`${job.jobId}: endpoint missing endpoint metadata`);
  else {
    if (!endpointMeta.licenseStatus) bad(`${job.jobId}: endpoint missing licenseStatus`);
    if (!endpointMeta.commercialUseReview) bad(`${job.jobId}: endpoint missing commercialUseReview`);
  }
  if (!job.license) bad(`${job.jobId}: missing license note`);
  if (!job.qa?.length) bad(`${job.jobId}: missing QA checklist`);
  if (!(job.estimateUsd > 0)) bad(`${job.jobId}: missing positive cost estimate`);
  for (const rel of Object.values(job.references || {})) {
    const p = resolve(ROOT, rel);
    if (!existsSync(p)) bad(`${job.jobId}: missing reference ${rel}`);
  }
  const promptText = JSON.stringify(job.input).toLowerCase();
  if ((job.media === "image" || job.media === "video") && !promptText.includes("no text")) {
    bad(`${job.jobId}: visual prompt lacks explicit no-text constraint`);
  }
  if (job.media === "video") {
    for (const phrase of ["camera", "locked", "no person enters", "no object moves"]) {
      if (!promptText.includes(phrase)) bad(`${job.jobId}: video prompt lacks '${phrase}' constraint`);
    }
  }
  if (job.media === "audio") {
    for (const phrase of ["no voices", "no music", "only the named sound occurs", "attack starts immediately"]) {
      if (!promptText.includes(phrase)) bad(`${job.jobId}: audio prompt lacks '${phrase}' constraint`);
    }
  }
}
ok(`manifest jobs valid: ${jobs.length}`);

// Fairness invariant: every recurring filer has a machine-payoff variant, so
// the payoff art can never identify the machine before the deduction.
const unmasked = jobs.filter((j) => j.stream === "portraits").map((j) => j.itemId.replace(/^unmask-/, ""));
for (const filer of ["mara", "oko", "jun", "tess", "vale"]) {
  if (!unmasked.includes(filer)) bad(`missing machine-unmask variant for ${filer}`);
}
ok("all five recurring filers have payoff variants");

// Runtime isolation: the shipped game must remain network-free and key-free.
// Provenance prose may mention fal; executable URLs, client calls, and key
// plumbing may not.
const shipped = ["index.html", "style.css", "game.js", "logic.js", "riddles.js", "score.js", "LICENSE-CREDITS.txt"];
let runtimeIsolation = true;
for (const file of shipped) {
  const p = resolve(ROOT, "game-off", file);
  const text = readFileSync(p, "utf8");
  if (/https?:\/\/[^\s"'<>]*(fal\.ai|fal\.run|fal\.media|queue\.fal)/i.test(text) || /fetch\([^\n]*(fal\.ai|fal\.run|fal\.media)/i.test(text)) {
    bad(`game-off/${file} references fal runtime/network`);
    runtimeIsolation = false;
  }
  if (/FAL_KEY|x-fal-key|authorization:\s*key/i.test(text)) {
    bad(`game-off/${file} appears to contain fal key plumbing`);
    runtimeIsolation = false;
  }
}
if (runtimeIsolation) ok("shipped game source has no fal runtime or key plumbing");

// Ledger integrity and local archival.
const ledger = readLedger();
if (ledger.length) {
  const completed = ledger.filter((e) => e.event === "completed");
  const submittedIds = new Set(ledger.filter((e) => e.event === "submitted").map((e) => e.requestId));
  const seenOutputs = new Set();
  for (const e of completed) {
    if (!e.requestId) bad(`completed ${e.jobId} lacks request id`);
    if (e.requestId && !submittedIds.has(e.requestId) && !e.recovered) bad(`completed ${e.jobId} has no submitted ledger entry`);
    if (!e.inputTemplateHash && !e.recovered) warn(`completed ${e.jobId} lacks input hash`);
    if (!e.rawPath) { bad(`completed ${e.jobId} lacks rawPath`); continue; }
    if (seenOutputs.has(e.rawPath)) bad(`duplicate output path ${e.rawPath}`);
    seenOutputs.add(e.rawPath);
    const p = resolve(ROOT, e.rawPath);
    if (!existsSync(p)) { bad(`missing archived output ${e.rawPath}`); continue; }
    const bytes = readFileSync(p);
    if (sha256(bytes) !== e.rawSha256) bad(`hash mismatch for ${e.rawPath}`);
    if (bytes.length !== e.rawBytes) bad(`byte count mismatch for ${e.rawPath}`);
    if (e.optimizedPath) {
      const op = resolve(ROOT, e.optimizedPath);
      if (!existsSync(op)) bad(`missing optimized output ${e.optimizedPath}`);
      else if (e.optimizedSha256 && sha256(readFileSync(op)) !== e.optimizedSha256) bad(`optimized hash mismatch for ${e.optimizedPath}`);
    }
    const resultPath = resolve(dirname(p), `${e.jobId}.result.json`);
    if (!existsSync(resultPath)) warn(`missing raw provider result JSON beside ${e.rawPath}`);
    if (/^https?:\/\//.test(e.rawPath)) bad(`provider URL stored instead of local file for ${e.jobId}`);
  }
  const acceptedByTarget = new Map();
  for (const e of ledger.filter((x) => x.event === "accepted")) acceptedByTarget.set(e.targetPath, e);
  for (const e of acceptedByTarget.values()) {
    const tp = resolve(ROOT, e.targetPath || "");
    if (!e.targetPath || !existsSync(tp)) bad(`accepted target missing ${e.targetPath || "(none)"}`);
    else if (e.targetSha256 && sha256(readFileSync(tp)) !== e.targetSha256) bad(`accepted target hash mismatch ${e.targetPath}`);
    if (!e.humanReviewed) bad(`accepted ${e.jobId} lacks humanReviewed provenance`);
  }
  for (const e of ledger.filter((x) => x.event === "mastered")) {
    const mp = resolve(ROOT, e.masteredPath || "");
    if (!e.masteredPath || !existsSync(mp)) bad(`mastered artifact missing ${e.masteredPath || "(none)"}`);
    else if (e.masteredSha256 && sha256(readFileSync(mp)) !== e.masteredSha256) bad(`mastered artifact hash mismatch ${e.masteredPath}`);
  }
  const total = new Map();
  for (const e of ledger.filter((x) => ["submitted", "completed", "timeout", "failed", "qa-submitted", "qa-completed"].includes(x.event))) {
    total.set(e.requestId || `${e.jobId}:${e.event}:${e.at || e.submittedAt || e.plannedAt || "no-time"}`, Number(e.estimateUsd) || 0);
  }
  const spend = [...total.values()].reduce((a, b) => a + b, 0);
  ok(`ledger entries valid; estimated spend to date $${spend.toFixed(4)}`);
  if (spend > PILOT.defaultCapUsd) warn(`estimated spend exceeds default pilot cap $${PILOT.defaultCapUsd}`);
} else {
  ok("ledger not started yet (expected before first approved spend)");
}

// Candidate size discipline. These are candidate budgets, not final shipped budgets.
if (existsSync(OUT_ROOT)) {
  const walk = (dir) => readdirSync(dir, { withFileTypes: true }).flatMap((d) => {
    const p = resolve(dir, d.name);
    return d.isDirectory() ? walk(p) : [p];
  });
  for (const p of walk(OUT_ROOT)) {
    const rel = p.slice(ROOT.length + 1);
    if (p.endsWith(".json") || p.endsWith(".jsonl") || p.endsWith(".gitignore")) continue;
    const size = statSync(p).size;
    if (p.includes("/optimized/") && p.endsWith(".webp") && size > 250 * 1024) bad(`${rel} optimized image exceeds 250KB`);
    if (p.includes("/optimized/") && p.endsWith(".mp3") && size > 180 * 1024) bad(`${rel} optimized short cue exceeds 180KB`);
    if (p.includes("/optimized/") && p.endsWith(".mp4") && size > 1500 * 1024) warn(`${rel} optimized loop exceeds 1.5MB; likely marketing-only`);
  }
  ok("candidate output budgets checked");
}

const zipPath = resolve(ROOT, "dist", "night-shift-itch.zip");
if (existsSync(zipPath)) {
  const zipBytes = statSync(zipPath).size;
  if (zipBytes > 12 * 1024 * 1024) bad(`dist/night-shift-itch.zip exceeds 12MB budget`);
  else ok(`current zip within 12MB budget (${zipBytes} bytes)`);
}

mkdirSync(OUT_ROOT, { recursive: true });
writeFileSync(resolve(OUT_ROOT, "validation-report.json"), JSON.stringify({
  at: new Date().toISOString(),
  failures,
  warnings,
  jobCount: jobs.length,
  ledgerEntries: ledger.length,
}, null, 2));

console.log(failures ? `FAIL — ${failures} validation problem${failures === 1 ? "" : "s"}` : "PASS — fal pilot discipline valid");
process.exit(failures ? 1 : 0);
