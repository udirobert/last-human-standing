#!/usr/bin/env node
/* Vision/video QA for generated NIGHT SHIFT pilot candidates.
 * Dry-run by default.  Paid QA requires --spend and --cap-usd.
 */
import { existsSync, readFileSync, writeFileSync, mkdirSync, appendFileSync } from "node:fs";
import { resolve, dirname, extname } from "node:path";
import { fileURLToPath } from "node:url";
import { createHash } from "node:crypto";
import { spawnSync } from "node:child_process";
import { createFalClient } from "@fal-ai/client";
import { PILOT } from "./fal-pilot-manifest.mjs";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const OUT_ROOT = resolve(ROOT, PILOT.outputRoot);
const LEDGER = resolve(ROOT, PILOT.ledger);
const IMAGE_QA_ENDPOINT = "nvidia/nemotron-3-nano-omni/vision";
const VIDEO_QA_ENDPOINT = "fal-ai/video-understanding";
const sha256 = (buf) => createHash("sha256").update(buf).digest("hex");

function args() {
  const out = { spend: false, capUsd: null, only: [], streams: null };
  for (let i = 2; i < process.argv.length; i++) {
    const a = process.argv[i], next = () => process.argv[++i];
    if (a === "--spend") out.spend = true;
    else if (a === "--cap-usd") out.capUsd = Number(next());
    else if (a === "--only") out.only.push(next());
    else if (a === "--stream") out.streams = next().split(",");
    else if (a === "--help" || a === "-h") out.help = true;
    else throw new Error(`unknown argument: ${a}`);
  }
  return out;
}

function loadKey() {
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

function ledger() {
  if (!existsSync(LEDGER)) return [];
  return readFileSync(LEDGER, "utf8").split(/\r?\n/).filter(Boolean).map(JSON.parse);
}

function appendLedger(entry) {
  mkdirSync(dirname(LEDGER), { recursive: true });
  appendFileSync(LEDGER, JSON.stringify(entry) + "\n");
}

function mime(path) {
  const ext = extname(path).toLowerCase();
  return ext === ".webp" ? "image/webp" : ext === ".mp4" ? "video/mp4" : ext === ".png" ? "image/png" : "application/octet-stream";
}

function prepareQaFile(entry) {
  // Nemotron vision accepts RGB JPEG/PNG, while production candidates are WebP.
  // Convert a QA-only copy locally; the hash of record remains the candidate's.
  if (entry.media !== "image" || !entry.qaPath.toLowerCase().endsWith(".webp")) return entry.qaPath;
  const dir = resolve(OUT_ROOT, "qa-tmp");
  mkdirSync(dir, { recursive: true });
  const out = resolve(dir, `${entry.jobId}.png`);
  const r = spawnSync("ffmpeg", ["-y", "-hide_banner", "-loglevel", "error", "-i", entry.qaPath, out], { encoding: "utf8" });
  if (r.status !== 0) throw new Error(`ffmpeg QA conversion failed for ${entry.jobId}: ${r.stderr}`);
  return out;
}

function completedCandidates(opts) {
  return ledger().filter((e) => e.event === "completed")
    .filter((e) => !opts.streams || opts.streams.includes(e.stream))
    .filter((e) => !opts.only.length || opts.only.some((n) => e.jobId === n || e.jobId.includes(n)))
    .map((e) => ({
      ...e,
      qaPath: resolve(ROOT, e.optimizedPath || e.rawPath),
      estimateUsd: e.media === "video" ? 0.01 : 0.002,
    }))
    .filter((e) => existsSync(e.qaPath));
}

function imagePrompt(entry) {
  return [
    "Inspect this generated production candidate for the painterly noir browser game NIGHT SHIFT.",
    "Return only compact JSON, no markdown, with keys pass, issues, notes.",
    "Fail if there is any baked text, letters, numbers, logo, watermark, postmark, stamp impression, interface element, or evidence-like symbol.",
    "Fail if the portrait identity, pose, crop, composition, palette, or painterly surface materially changed.",
    "Fail if the machine reveal is gory, photoreal pasted-on, or obvious at thumbnail size rather than subtle beneath the same face.",
    `Asset id: ${entry.jobId}.`,
  ].join(" ");
}

function videoPrompt(entry) {
  return [
    "Inspect this generated ambient loop candidate. Return only compact JSON with keys pass, issues, notes.",
    "Fail if the camera pans, tilts, zooms, shakes, cuts, reframes, or perspective-drifts.",
    "Fail if any person, object, paper, stamp, card, evidence, text, letters, numbers, logo, postmark, interface element, or watermark enters, leaves, appears, disappears, or changes.",
    "Pass only if movement is restricted to subtle atmosphere such as rain, dust, lamp flicker, or light breathing while the composition stays fixed.",
    `Asset id: ${entry.jobId}.`,
  ].join(" ");
}

async function quoteLivePricing(endpoint, key) {
  const url = `https://api.fal.ai/v1/models/pricing?endpoint_id=${encodeURIComponent(endpoint)}`;
  const res = await fetch(url, { headers: { Authorization: `Key ${key}` } });
  if (!res.ok) throw new Error(`live pricing lookup failed for QA endpoint ${endpoint} (${res.status}); refusing QA spend`);
  const body = await res.json();
  const price = (body.prices || []).find((p) => p.endpoint_id === endpoint) || body.prices?.[0];
  if (!price) throw new Error(`live pricing response lacked QA endpoint ${endpoint}; refusing QA spend`);
  return price;
}

function parseJsonish(text) {
  if (!text || typeof text !== "string") return { pass: false, issues: ["empty QA response"], raw: text };
  const match = text.match(/\{[\s\S]*\}/);
  if (!match) return { pass: false, issues: ["QA response was not JSON"], raw: text };
  try { return { ...JSON.parse(match[0]), raw: text }; }
  catch { return { pass: false, issues: ["QA response JSON parse failed"], raw: text }; }
}

function resultText(data) {
  if (typeof data === "string") return data;
  return data?.output || data?.text || data?.response || data?.description || JSON.stringify(data);
}

async function main() {
  const opts = args();
  if (opts.help) {
    console.log("node scripts/fal-vision-qa.mjs [--stream portraits] [--only unmask-mara] [--spend --cap-usd 0.05]");
    return;
  }
  const candidates = completedCandidates(opts);
  if (!candidates.length) {
    console.log("DRY RUN — no completed generated candidates selected; nothing to inspect.");
    return;
  }
  const total = candidates.reduce((s, c) => s + c.estimateUsd, 0);
  console.log(`NIGHT SHIFT vision QA plan: ${candidates.length} candidate${candidates.length === 1 ? "" : "s"}, rough cap estimate $${total.toFixed(3)}`);
  for (const c of candidates) console.log(`  ${c.jobId}: ${c.media} using ${c.qaPath.slice(ROOT.length + 1)}`);
  if (!opts.spend) {
    console.log("DRY RUN — no key use, no uploads, no QA spend.");
    return;
  }
  if (!Number.isFinite(opts.capUsd) || opts.capUsd <= 0) throw new Error("--spend requires explicit positive --cap-usd");
  if (total > opts.capUsd) throw new Error(`QA estimate $${total.toFixed(3)} exceeds cap $${opts.capUsd.toFixed(3)}`);
  const key = loadKey();
  if (!key) throw new Error("FAL_KEY not found");
  const client = createFalClient({ credentials: key });
  const endpoints = [...new Set(candidates.map((c) => c.media === "video" ? VIDEO_QA_ENDPOINT : IMAGE_QA_ENDPOINT))];
  const livePricing = {};
  for (const endpoint of endpoints) {
    livePricing[endpoint] = await quoteLivePricing(endpoint, key);
    console.log(`  QA pricing ${endpoint}: $${livePricing[endpoint].unit_price}/${livePricing[endpoint].unit} ${livePricing[endpoint].currency || "USD"}`);
  }
  const reports = [];
  for (const c of candidates) {
    const bytes = readFileSync(c.qaPath);
    appendLedger({
      event: "qa-planned",
      plannedAt: new Date().toISOString(),
      project: PILOT.project,
      stream: c.stream,
      itemId: c.itemId,
      jobId: c.jobId,
      endpoint: c.media === "video" ? VIDEO_QA_ENDPOINT : IMAGE_QA_ENDPOINT,
      estimateUsd: c.estimateUsd,
      targetPath: c.qaPath.slice(ROOT.length + 1),
      targetSha256: sha256(bytes),
    });
    const uploadPath = prepareQaFile(c);
    const uploadBytes = readFileSync(uploadPath);
    const url = await client.storage.upload(new Blob([uploadBytes], { type: mime(uploadPath) }), { lifecycle: { expiresIn: "1d" } });
    const endpoint = c.media === "video" ? VIDEO_QA_ENDPOINT : IMAGE_QA_ENDPOINT;
    const input = c.media === "video"
      ? { video_url: url, prompt: videoPrompt(c), detailed_analysis: true }
      : { image_url: url, prompt: imagePrompt(c), reasoning_mode: "no_think", max_tokens: 700, temperature: 0.1, enable_safety_checker: true };
    let requestId = null;
    const result = await client.subscribe(endpoint, {
      input,
      logs: false,
      onEnqueue: (id) => {
        requestId = id;
        appendLedger({
          event: "qa-submitted",
          submittedAt: new Date().toISOString(),
          project: PILOT.project,
          stream: c.stream,
          itemId: c.itemId,
          jobId: c.jobId,
          endpoint,
          requestId,
          estimateUsd: c.estimateUsd,
          livePricing: livePricing[endpoint],
          targetPath: c.qaPath.slice(ROOT.length + 1),
          targetSha256: sha256(bytes),
        });
      },
    });
    const report = parseJsonish(resultText(result.data || result));
    reports.push({ jobId: c.jobId, pass: report.pass === true, report });
    appendLedger({
      event: "qa-completed",
      at: new Date().toISOString(),
      project: PILOT.project,
      stream: c.stream,
      itemId: c.itemId,
      jobId: c.jobId,
      endpoint,
      requestId,
      estimateUsd: c.estimateUsd,
      livePricing: livePricing[endpoint],
      targetPath: c.qaPath.slice(ROOT.length + 1),
      targetSha256: sha256(bytes),
      qaPass: report.pass === true,
    });
    console.log(`  ${c.jobId}: ${report.pass === true ? "PASS" : "REVIEW/FAIL"}`);
  }
  mkdirSync(OUT_ROOT, { recursive: true });
  const out = resolve(OUT_ROOT, "vision-qa-report.json");
  writeFileSync(out, JSON.stringify({ at: new Date().toISOString(), reports }, null, 2));
  console.log(`wrote ${out.slice(ROOT.length + 1)}`);
}

main().catch((err) => { console.error(`FAIL — ${err.message}`); process.exit(1); });
