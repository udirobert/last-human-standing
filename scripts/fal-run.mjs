#!/usr/bin/env node
/* NIGHT SHIFT offline fal generation runner.
 *
 * Default is a pure dry-run: no key required, no network call, no spend.
 * Paid generation requires both --spend and an explicit --cap-usd.
 */
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync, appendFileSync, statSync } from "node:fs";
import { dirname, extname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";
import { createFalClient } from "@fal-ai/client";
import { PILOT, expandPilotItems } from "./fal-pilot-manifest.mjs";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const OUT_ROOT = resolve(ROOT, PILOT.outputRoot);
const LEDGER = resolve(ROOT, PILOT.ledger);
const MIME = { ".webp": "image/webp", ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".mp3": "audio/mpeg" };

function parseArgs(argv) {
  const args = {
    spend: false,
    streams: Object.keys(PILOT.streams),
    only: [],
    takes: null,
    probe: false,
    writePlan: false,
    capUsd: null,
    resume: null,
    timeoutSec: 900,
    skipLivePricing: false,
  };
  for (let i = 2; i < argv.length; i++) {
    const a = argv[i];
    const next = () => argv[++i];
    if (a === "--spend") args.spend = true;
    else if (a === "--stream") args.streams = next().split(",").map((s) => s.trim()).filter(Boolean);
    else if (a === "--only") args.only.push(next());
    else if (a === "--take") args.takes = Number(next());
    else if (a === "--probe") args.probe = true;
    else if (a === "--write-plan") args.writePlan = true;
    else if (a === "--cap-usd") args.capUsd = Number(next());
    else if (a === "--resume") args.resume = next();
    else if (a === "--timeout-sec") args.timeoutSec = Number(next());
    else if (a === "--skip-live-pricing") args.skipLivePricing = true;
    else if (a === "--help" || a === "-h") args.help = true;
    else throw new Error(`unknown argument: ${a}`);
  }
  return args;
}

function usage() {
  console.log(`NIGHT SHIFT offline fal pilot

Dry-run (default; no key or network use):
  node scripts/fal-run.mjs
  node scripts/fal-run.mjs --stream sfx --probe --write-plan

First route proof, then owner review:
  node scripts/fal-run.mjs --spend --cap-usd 0.01 --stream sfx --only paper-draw --take 1

Later batch, only after the probe is accepted:
  node scripts/fal-run.mjs --spend --cap-usd 5.00 --stream sfx,portraits,loops

Recovery without repurchasing (no new generation spend):
  node scripts/fal-run.mjs --resume <request-id>

Options:
  --stream a,b       restrict streams (default all)
  --only id          restrict to exact item id or substring; repeatable
  --take n           run only candidate take n
  --probe            only first take of first item in each selected stream
  --write-plan       write dry-run-plan.json
  --spend            perform paid generation; dry-run without this flag
  --cap-usd amount   mandatory hard cap in spend mode
  --resume id        recover an existing fal request id instead of submitting;
                     explicit recovery command, no --spend or cap required
  --skip-live-pricing do not query live pricing before spend (not recommended)
`);
}

function sha256(data) {
  return createHash("sha256").update(data).digest("hex");
}

function loadFalKey() {
  if (process.env.FAL_KEY) return process.env.FAL_KEY;
  for (const name of [".env.local", ".env"]) {
    const p = resolve(ROOT, name);
    if (!existsSync(p)) continue;
    for (const line of readFileSync(p, "utf8").split(/\r?\n/)) {
      const m = line.match(/^\s*FAL_KEY\s*=\s*(.+)\s*$/);
      if (m) return m[1].replace(/^['"]|['"]$/g, "");
    }
  }
  return null;
}

function readLedger() {
  if (!existsSync(LEDGER)) return [];
  return readFileSync(LEDGER, "utf8").split(/\r?\n/).filter(Boolean).map((line) => {
    try { return JSON.parse(line); } catch { return null; }
  }).filter(Boolean);
}

function appendLedger(entry) {
  mkdirSync(dirname(LEDGER), { recursive: true });
  appendFileSync(LEDGER, JSON.stringify(entry) + "\n");
}

function priorSpend() {
  // A request can appear as submitted and then completed/timeout/failed.  Count
  // each provider request once, preferring its latest state, so the cap is a
  // conservative ledger total rather than a double-counted event total.
  const byRequest = new Map();
  for (const e of readLedger()) {
    if (!["submitted", "completed", "timeout", "failed", "qa-submitted", "qa-completed"].includes(e.event)) continue;
    const key = e.requestId || `${e.jobId}:${e.event}:${e.at || e.submittedAt || e.plannedAt || "no-time"}`;
    byRequest.set(key, e);
  }
  return [...byRequest.values()].reduce((sum, e) => sum + (Number(e.estimateUsd) || 0), 0);
}

function selectJobs(args) {
  let jobs = expandPilotItems(args.streams);
  if (args.probe) {
    const first = new Map();
    for (const j of jobs) if (!first.has(j.stream)) first.set(j.stream, j);
    jobs = jobs.filter((j) => first.get(j.stream) === j && j.take === 1);
  }
  if (args.only.length) {
    jobs = jobs.filter((j) => args.only.some((needle) => j.itemId === needle || j.itemId.includes(needle)));
  }
  if (args.takes) jobs = jobs.filter((j) => j.take === args.takes);
  return jobs;
}

function stableStringify(value) {
  if (Array.isArray(value)) return `[${value.map(stableStringify).join(",")}]`;
  if (value && typeof value === "object") {
    return `{${Object.keys(value).sort().map((k) => `${JSON.stringify(k)}:${stableStringify(value[k])}`).join(",")}}`;
  }
  return JSON.stringify(value);
}

function jobPromptHash(job) {
  return sha256(Buffer.from(stableStringify({ endpoint: job.endpoint, input: job.input })));
}

function referenceInfo(job) {
  const out = {};
  for (const [key, rel] of Object.entries(job.references)) {
    const path = resolve(ROOT, rel);
    if (!existsSync(path)) throw new Error(`${job.jobId}: missing reference ${rel}`);
    const bytes = readFileSync(path);
    out[key] = { path: rel, sha256: sha256(bytes), bytes: bytes.length };
  }
  return out;
}

function applyReferences(value, refs) {
  if (typeof value === "string" && value.startsWith("@@")) {
    const key = value.slice(2);
    if (!refs[key]) throw new Error(`missing materialized reference ${key}`);
    return refs[key];
  }
  if (Array.isArray(value)) return value.map((v) => applyReferences(v, refs));
  if (value && typeof value === "object") {
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, applyReferences(v, refs)]));
  }
  return value;
}

function withTakeSeed(job) {
  const input = structuredClone(job.input);
  if (Number.isInteger(input.seed)) input.seed = input.seed + (job.take - 1) * 100003;
  return input;
}

function collectUrls(value, found = []) {
  if (!value) return found;
  if (Array.isArray(value)) {
    for (const v of value) collectUrls(v, found);
    return found;
  }
  if (typeof value === "object") {
    if (typeof value.url === "string" && /^https?:\/\//.test(value.url)) found.push(value.url);
    for (const v of Object.values(value)) collectUrls(v, found);
  }
  return found;
}

function extensionFromUrl(url, fallback) {
  const clean = url.split("?")[0];
  const ext = extname(clean).replace(/^\./, "").toLowerCase();
  return ext && ext.length <= 5 ? ext : fallback;
}

async function download(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`download failed ${res.status}: ${url}`);
  return Buffer.from(await res.arrayBuffer());
}

function runFfmpeg(args) {
  const r = spawnSync("ffmpeg", ["-y", "-hide_banner", "-loglevel", "error", ...args], { encoding: "utf8" });
  return r.status === 0;
}

function measureAudioOutput(path) {
  if (jobMediaExt(path) !== "mp3") return null;
  const probe = spawnSync("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "default=nw=1:nk=1", path], { encoding: "utf8", timeout: 10000 });
  const loud = spawnSync("ffmpeg", ["-hide_banner", "-nostats", "-i", path, "-af", "ebur128=peak=true", "-f", "null", "-"], { encoding: "utf8", timeout: 20000 });
  const silence = spawnSync("ffmpeg", ["-hide_banner", "-nostats", "-i", path, "-af", "silencedetect=noise=-45dB:d=0.15", "-f", "null", "-"], { encoding: "utf8", timeout: 20000 });
  const duration = Number.parseFloat((probe.stdout || "").trim());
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
    measurementNote: "agent measurement only; no human has listened",
  };
}

function jobMediaExt(path) {
  return extname(path).replace(/^\./, "").toLowerCase();
}

function optimizeOutput(job, rawPath, rawBytes) {
  const dir = dirname(rawPath);
  const optDir = resolve(dir, "..", "optimized");
  mkdirSync(optDir, { recursive: true });
  const base = job.jobId;
  if (job.media === "image") {
    const out = resolve(optDir, `${base}.webp`);
    if (runFfmpeg(["-i", rawPath, "-vf", "scale=416:-2", "-c:v", "libwebp", "-quality", "84", out])) return out;
  }
  if (job.media === "video") {
    const out = resolve(optDir, `${base}.mp4`);
    if (runFfmpeg(["-i", rawPath, "-an", "-vf", "scale=854:-2,fps=24", "-c:v", "libx264", "-preset", "slow", "-crf", "30", "-pix_fmt", "yuv420p", "-movflags", "+faststart", out])) return out;
  }
  if (job.media === "audio") {
    const out = resolve(optDir, `${base}.mp3`);
    if (runFfmpeg(["-i", rawPath, "-af", "loudnorm=I=-20:TP=-2:LRA=8", "-c:a", "libmp3lame", "-b:a", "96k", out])) return out;
  }
  return null;
}

async function quoteLivePricing(endpoint, key) {
  const url = `https://api.fal.ai/v1/models/pricing?endpoint_id=${encodeURIComponent(endpoint)}`;
  const res = await fetch(url, { headers: { Authorization: `Key ${key}` } });
  if (!res.ok) return { ok: false, status: res.status };
  const body = await res.json();
  const price = (body.prices || []).find((p) => p.endpoint_id === endpoint) || body.prices?.[0] || null;
  return { ok: true, body, price };
}

function expectedBillingUnits(job) {
  if (job.media === "audio") return Number(job.input.duration_seconds) || 1;
  if (job.media === "video") return Number(job.input.duration) || 1;
  return 1;
}

function liveEstimateFor(job, price) {
  if (!price || !Number.isFinite(Number(price.unit_price))) return null;
  const unit = String(price.unit || "").toLowerCase();
  if (job.media === "image" && !unit.includes("image")) return null;
  if ((job.media === "audio" || job.media === "video") && !unit.includes("second")) return null;
  return Number(price.unit_price) * expectedBillingUnits(job);
}

const uploadCache = new Map();
async function materializeReferences(client, job) {
  const refs = {};
  for (const [key, rel] of Object.entries(job.references)) {
    if (!uploadCache.has(rel)) {
      const path = resolve(ROOT, rel);
      const bytes = readFileSync(path);
      let uploadBytes = bytes;
      let type = MIME[extname(path).toLowerCase()] || "application/octet-stream";
      // Several image/video endpoints are more reliable with PNG/JPEG inputs
      // than WebP.  Convert a lossless local input copy; the original file hash
      // remains the provenance hash in the ledger.
      if (extname(path).toLowerCase() === ".webp") {
        const cacheDir = resolve(OUT_ROOT, "input-cache");
        mkdirSync(cacheDir, { recursive: true });
        const pngPath = resolve(cacheDir, `${sha256(bytes).slice(0, 24)}.png`);
        if (!existsSync(pngPath)) {
          const converted = spawnSync("ffmpeg", ["-y", "-hide_banner", "-loglevel", "error", "-i", path, pngPath], { encoding: "utf8" });
          if (converted.status !== 0) throw new Error(`reference conversion failed for ${rel}: ${converted.stderr}`);
        }
        uploadBytes = readFileSync(pngPath);
        type = "image/png";
      }
      uploadCache.set(rel, await client.storage.upload(new Blob([uploadBytes], { type }), {
        lifecycle: { expiresIn: "7d" },
      }));
    }
    refs[key] = uploadCache.get(rel);
  }
  return refs;
}

async function waitForRequest(client, job, requestId, initialStatus, args, planEntry) {
  const started = Date.now();
  let status = initialStatus;
  while (!["COMPLETED", "FAILED", "CANCELLED"].includes(status.status)) {
    if ((Date.now() - started) / 1000 > args.timeoutSec) {
      appendLedger({ ...planEntry, event: "timeout", requestId, at: new Date().toISOString() });
      throw new Error(`${job.jobId}: timed out; recover with --resume ${requestId}; no replacement was purchased`);
    }
    await new Promise((r) => setTimeout(r, 1200));
    status = await client.queue.status(job.endpoint, { requestId, logs: true });
  }
  if (status.status !== "COMPLETED") {
    appendLedger({ ...planEntry, event: "failed", requestId, status: status.status, at: new Date().toISOString() });
    throw new Error(`${job.jobId}: queue status ${status.status}`);
  }
  const result = await client.queue.result(job.endpoint, { requestId });
  return { requestId, result: result.data || result };
}

async function submitAndWait(client, job, input, args, planEntry) {
  const submittedAt = new Date().toISOString();
  const q = await client.queue.submit(job.endpoint, {
    input,
    storageSettings: { expiresIn: "7d" },
    startTimeout: Math.min(args.timeoutSec, 900),
  });
  const requestId = q.request_id || q.requestId;
  appendLedger({ ...planEntry, event: "submitted", submittedAt, requestId });
  console.log(`  submitted ${job.jobId}: ${requestId}`);
  return waitForRequest(client, job, requestId, q, args, planEntry);
}

function existingLedgerState(job) {
  const entries = readLedger().filter((e) => e.jobId === job.jobId);
  if (!entries.length) return null;
  const completed = [...entries].reverse().find((e) => e.event === "completed" && e.rawPath && existsSync(resolve(ROOT, e.rawPath)));
  if (completed) return { state: "completed", entry: completed };
  const open = [...entries].reverse().find((e) => ["submitted", "timeout"].includes(e.event) && e.requestId);
  if (open) return { state: "open", entry: open };
  const failed = [...entries].reverse().find((e) => e.event === "failed" && e.requestId);
  if (failed) return { state: "failed", entry: failed };
  return null;
}

async function recover(client, args) {
  const entries = readLedger();
  const found = [...entries].reverse().find((e) => e.requestId === args.resume && e.endpoint);
  if (!found) throw new Error(`no ledger entry found for request ${args.resume}`);
  const job = {
    stream: found.stream,
    itemId: found.itemId,
    jobId: found.jobId,
    take: found.take,
    media: found.media,
    endpoint: found.endpoint,
    outputExt: found.outputExt,
    estimateUsd: found.estimateUsd,
    capEstimateUsd: found.estimateUsd,
    license: found.license,
    qa: found.qa || [],
    inputTemplateHash: found.inputTemplateHash || null,
  };
  const result = await client.queue.result(job.endpoint, { requestId: args.resume });
  return { job, requestId: args.resume, result: result.data || result, recovered: true };
}

function preferredOutputUrls(job, result) {
  const preferred = [];
  if (job.media === "audio" && result?.audio?.url) preferred.push(result.audio.url);
  if (job.media === "video" && result?.video?.url) preferred.push(result.video.url);
  if (job.media === "image") {
    if (Array.isArray(result?.images)) preferred.push(...result.images.map((x) => x?.url).filter(Boolean));
    if (result?.image?.url) preferred.push(result.image.url);
  }
  return [...new Set([...preferred, ...collectUrls(result)])].filter((u) => /^https?:\/\//.test(u));
}

async function saveOutput(job, requestId, result, extra = {}) {
  const urls = preferredOutputUrls(job, result);
  if (!urls.length) throw new Error(`${job.jobId}: no downloadable file URL in result`);
  const url = urls[0];
  const bytes = await download(url);
  const ext = extensionFromUrl(url, job.outputExt);
  const rawDir = resolve(OUT_ROOT, job.stream, "raw");
  mkdirSync(rawDir, { recursive: true });
  const rawPath = resolve(rawDir, `${job.jobId}.${ext}`);
  writeFileSync(rawPath, bytes);
  const optimizedPath = optimizeOutput(job, rawPath, bytes);
  const completed = {
    event: "completed",
    at: new Date().toISOString(),
    project: PILOT.project,
    stream: job.stream,
    itemId: job.itemId,
    jobId: job.jobId,
    take: job.take,
    endpoint: job.endpoint,
    media: job.media,
    requestId,
    estimateUsd: job.capEstimateUsd || job.estimateUsd,
    manifestEstimateUsd: job.estimateUsd,
    liveEstimateUsd: job.liveEstimateUsd || null,
    outputUrlCount: urls.length,
    downloadedFromHash: sha256(Buffer.from(url)),
    rawPath: rawPath.slice(ROOT.length + 1),
    rawSha256: sha256(bytes),
    rawBytes: bytes.length,
    optimizedPath: optimizedPath ? optimizedPath.slice(ROOT.length + 1) : null,
    optimizedSha256: optimizedPath && existsSync(optimizedPath) ? sha256(readFileSync(optimizedPath)) : null,
    optimizedBytes: optimizedPath && existsSync(optimizedPath) ? statSync(optimizedPath).size : null,
    license: job.license,
    qa: job.qa,
    audioMeasurements: job.media === "audio" && optimizedPath ? measureAudioOutput(optimizedPath) : null,
    reviewStatus: "pending-human-review",
    ...extra,
  };
  appendLedger(completed);
  writeFileSync(resolve(rawDir, `${job.jobId}.result.json`), JSON.stringify(result, null, 2));
  console.log(`  saved ${completed.rawPath} (${bytes.length} bytes)${optimizedPath ? ` + optimized` : ""}`);
}

function validatePlan(jobs) {
  if (!jobs.length) throw new Error("no jobs selected");
  const byEndpoint = new Set();
  for (const job of jobs) {
    if (!PILOT.endpoints[job.endpoint]) throw new Error(`${job.jobId}: endpoint not in license/pricing table`);
    referenceInfo(job);
    byEndpoint.add(job.endpoint);
  }
  return [...byEndpoint];
}

function printPlan(jobs) {
  const total = jobs.reduce((s, j) => s + j.estimateUsd, 0);
  let newSpend = 0;
  console.log(`NIGHT SHIFT fal pilot ${jobs.length ? "plan" : ""}`);
  for (const j of jobs) {
    const existing = existingLedgerState(j);
    const state = existing ? `  [${existing.state}]` : "";
    if (!existing) newSpend += j.estimateUsd;
    console.log(`  ${j.stream}/${j.jobId}  ${j.endpoint}  est $${j.estimateUsd.toFixed(4)}${state}`);
  }
  console.log(`  total estimate: $${total.toFixed(4)} across ${jobs.length} generations`);
  if (newSpend !== total) console.log(`  estimated new spend after ledger de-duplication: $${newSpend.toFixed(4)}`);
  return { total, newSpend };
}

async function main() {
  const args = parseArgs(process.argv);
  if (args.help) return usage();

  // Recovery downloads the result of an already-paid request.  It is explicit
  // through --resume but creates no new generation job, so it does not require
  // --spend or consume the batch cap.
  if (args.resume) {
    const key = loadFalKey();
    if (!key) throw new Error("FAL_KEY not found in environment, .env.local, or .env");
    const client = createFalClient({ credentials: key });
    const r = await recover(client, args);
    await saveOutput(r.job, r.requestId, r.result, { recovered: true, inputTemplateHash: r.job.inputTemplateHash || null });
    return;
  }

  const jobs = selectJobs(args);
  const endpoints = validatePlan(jobs);
  const { total, newSpend } = printPlan(jobs);

  if (!args.spend) {
    console.log("DRY RUN — no key read for use, no network calls, nothing purchased.");
    console.log("Add --spend and an explicit --cap-usd only after reviewing this exact plan.");
    if (args.writePlan) {
      mkdirSync(OUT_ROOT, { recursive: true });
      const plan = {
        createdAt: new Date().toISOString(),
        dryRun: true,
        capUsdDefault: PILOT.defaultCapUsd,
        totalEstimateUsd: total,
        estimatedNewSpendUsd: newSpend,
        jobs: jobs.map((j) => ({
          ...j,
          references: referenceInfo(j),
          promptHash: jobPromptHash({ ...j, input: withTakeSeed(j) }),
        })),
      };
      const p = resolve(OUT_ROOT, "dry-run-plan.json");
      writeFileSync(p, JSON.stringify(plan, null, 2));
      console.log(`  wrote ${p.slice(ROOT.length + 1)}`);
    }
    return;
  }

  if (!Number.isFinite(args.capUsd) || args.capUsd <= 0) {
    throw new Error("spend mode requires an explicit positive --cap-usd");
  }
  const spent = priorSpend();
  if (spent + newSpend > args.capUsd + 1e-9) {
    throw new Error(`cap exceeded: prior estimated spend $${spent.toFixed(4)} + new plan $${newSpend.toFixed(4)} > cap $${args.capUsd.toFixed(4)}`);
  }

  const key = loadFalKey();
  if (!key) throw new Error("FAL_KEY not found in environment, .env.local, or .env");
  const client = createFalClient({ credentials: key });

  const livePricing = {};
  if (!args.skipLivePricing) {
    console.log("  checking exact live endpoint pricing…");
    for (const endpoint of endpoints) {
      const q = await quoteLivePricing(endpoint, key);
      if (!q.ok) throw new Error(`live pricing lookup failed for ${endpoint} (${q.status}); refusing to spend without exact pricing`);
      if (!q.price) throw new Error(`live pricing response lacked ${endpoint}; refusing to spend`);
      livePricing[endpoint] = q.price;
      console.log(`  ${endpoint}: $${q.price.unit_price}/${q.unit} ${q.currency || "USD"}`);
    }
    let adjustedNewSpend = 0;
    for (const job of jobs) {
      const live = liveEstimateFor(job, livePricing[job.endpoint]);
      if (live == null) {
        throw new Error(`cannot interpret live billing unit for ${job.endpoint} (${livePricing[job.endpoint]?.unit}); refusing to guess`);
      }
      const tolerance = Math.max(0.001, job.estimateUsd * 0.25);
      if (Math.abs(live - job.estimateUsd) > tolerance) {
        throw new Error(`${job.jobId}: live estimate $${live.toFixed(4)} differs from manifest $${job.estimateUsd.toFixed(4)}; update the manifest deliberately before spending`);
      }
      job.liveEstimateUsd = live;
      job.capEstimateUsd = Math.max(job.estimateUsd, live);
      if (!existingLedgerState(job)) adjustedNewSpend += job.capEstimateUsd;
    }
    if (spent + adjustedNewSpend > args.capUsd + 1e-9) {
      throw new Error(`cap exceeded after exact pricing: prior estimated spend $${spent.toFixed(4)} + live-priced new plan $${adjustedNewSpend.toFixed(4)} > cap $${args.capUsd.toFixed(4)}`);
    }
  } else {
    console.warn("  ! live pricing check skipped by flag");
  }

  for (const job of jobs) {
    const inputBase = withTakeSeed(job);
    const refs = referenceInfo(job);
    const inputTemplateHash = sha256(Buffer.from(stableStringify(inputBase)));
    const planEntry = {
      event: "planned",
      plannedAt: new Date().toISOString(),
      project: PILOT.project,
      stream: job.stream,
      itemId: job.itemId,
      jobId: job.jobId,
      take: job.take,
      endpoint: job.endpoint,
      media: job.media,
      outputExt: job.outputExt,
      estimateUsd: job.capEstimateUsd || job.estimateUsd,
      manifestEstimateUsd: job.estimateUsd,
      liveEstimateUsd: job.liveEstimateUsd || null,
      livePricing: livePricing[job.endpoint] ? {
        unitPrice: livePricing[job.endpoint].unit_price,
        unit: livePricing[job.endpoint].unit,
        currency: livePricing[job.endpoint].currency || "USD",
      } : null,
      inputTemplateHash,
      references: refs,
      license: job.license,
      qa: job.qa,
    };
    const existing = existingLedgerState(job);
    if (existing?.state === "completed") {
      console.log(`  skipping ${job.jobId}: already completed as ${existing.entry.rawPath}; not buying it again`);
      continue;
    }
    if (existing?.state === "failed") {
      throw new Error(`${job.jobId}: previous request ${existing.entry.requestId} failed; inspect it before deciding whether a new purchase is justified`);
    }
    if (existing?.state === "open") {
      console.log(`  recovering existing ${job.jobId}: ${existing.entry.requestId}; not buying it again`);
      const status = await client.queue.status(job.endpoint, { requestId: existing.entry.requestId, logs: true });
      const { requestId, result } = await waitForRequest(client, job, existing.entry.requestId, status, args, planEntry);
      await saveOutput(job, requestId, result, { recovered: true, inputTemplateHash });
      continue;
    }

    appendLedger(planEntry);
    console.log(`generating ${job.stream}/${job.jobId} (cap estimate $${(job.capEstimateUsd || job.estimateUsd).toFixed(4)})`);
    const materialized = await materializeReferences(client, job);
    const input = applyReferences(inputBase, materialized);
    const { requestId, result } = await submitAndWait(client, job, input, args, planEntry);
    await saveOutput(job, requestId, result, { inputTemplateHash });
  }
}

main().catch((err) => {
  console.error(`FAIL — ${err.message}`);
  process.exit(1);
});
