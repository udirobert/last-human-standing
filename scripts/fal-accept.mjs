#!/usr/bin/env node
/* Accept a human-reviewed fal pilot candidate into the local game asset tree.
 * This never generates or spends; it copies an already archived candidate and
 * appends acceptance provenance to the ledger.
 */
import { existsSync, readFileSync, copyFileSync, mkdirSync, appendFileSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { createHash } from "node:crypto";
import { PILOT } from "./fal-pilot-manifest.mjs";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const LEDGER = resolve(ROOT, PILOT.ledger);
const sha256 = (buf) => createHash("sha256").update(buf).digest("hex");

function usage() {
  console.log(`node scripts/fal-accept.mjs <job-id> <target-relative-path> --reviewed [--replace]

Example:
  node scripts/fal-accept.mjs unmask-mara-take2 game-off/art/unmask-mara.webp --reviewed

The target must stay inside game-off/art or game-off/audio. Acceptance means a
human inspected the candidate and the vision-QA report; --reviewed is explicit.
`);
}

const [, , jobId, targetArg, ...flags] = process.argv;
if (!jobId || !targetArg || flags.includes("--help")) { usage(); process.exit(jobId ? 0 : 1); }
if (!flags.includes("--reviewed")) {
  console.error("FAIL — acceptance requires --reviewed after human inspection");
  process.exit(1);
}
if (!/^(game-off\/(art|audio)\/)[A-Za-z0-9._-]+$/.test(targetArg)) {
  console.error("FAIL — target must be a file inside game-off/art or game-off/audio");
  process.exit(1);
}
if (!existsSync(LEDGER)) {
  console.error("FAIL — no pilot ledger exists");
  process.exit(1);
}
const entries = readFileSync(LEDGER, "utf8").split(/\r?\n/).filter(Boolean).map(JSON.parse);
const completed = [...entries].reverse().find((e) => e.event === "completed" && e.jobId === jobId);
if (!completed) {
  console.error(`FAIL — no completed ledger entry for ${jobId}`);
  process.exit(1);
}
const mastered = [...entries].reverse().find((e) => e.event === "mastered" && e.jobId === jobId);
const sourceRel = mastered?.masteredPath || completed.optimizedPath || completed.rawPath;
const source = resolve(ROOT, sourceRel);
const target = resolve(ROOT, targetArg);
if (!existsSync(source)) {
  console.error(`FAIL — archived candidate missing: ${sourceRel}`);
  process.exit(1);
}
if (existsSync(target) && !flags.includes("--replace")) {
  console.error(`FAIL — target exists; pass --replace after confirming overwrite: ${targetArg}`);
  process.exit(1);
}
const bytes = readFileSync(source);
const expectedHash = mastered?.masteredPath === sourceRel
  ? mastered.masteredSha256
  : completed.optimizedPath === sourceRel ? completed.optimizedSha256 : completed.rawSha256;
if (expectedHash && sha256(bytes) !== expectedHash) {
  console.error(`FAIL — source hash no longer matches ledger for ${sourceRel}`);
  process.exit(1);
}
mkdirSync(dirname(target), { recursive: true });
copyFileSync(source, target);
appendFileSync(LEDGER, JSON.stringify({
  event: "accepted",
  at: new Date().toISOString(),
  project: PILOT.project,
  stream: completed.stream,
  itemId: completed.itemId,
  jobId,
  take: completed.take,
  endpoint: completed.endpoint,
  sourcePath: sourceRel,
  targetPath: targetArg,
  targetSha256: sha256(bytes),
  targetBytes: bytes.length,
  license: completed.license,
  humanReviewed: true,
  masteredFrom: mastered?.masteredPath || null,
}) + "\n");
console.log(`accepted ${jobId}`);
console.log(`  ${sourceRel} -> ${targetArg}`);
console.log("next: wire the asset deliberately, update LICENSE-CREDITS/provenance, then run the game packaging gate");
