# NIGHT SHIFT fal asset pipeline

Offline production tooling for fal-generated sound, image, and video candidates. **fal is a vendor, never a runtime dependency.** NIGHT SHIFT remains deterministic, static, offline-capable, and network-free. No fal key, endpoint call, provider URL, or generated-by-demand path ships in `game-off/` or the itch zip.

## Invariants

1. **Keys never enter the game.** Generation runs only on the creator's machine with `FAL_KEY` from the environment or `.env.local`.
2. **Dry-run is the default.** `scripts/fal-run.mjs` performs no key use, upload, network call, or spend unless `--spend` is present.
3. **Spend requires an explicit cap.** `--spend` also requires `--cap-usd`; the runner refuses a plan that would cross the ledger total plus that cap.
4. **Prove one route before a batch.** Run one probe, inspect it in context, then decide whether the stream deserves a batch. The manifest is not permission to batch blindly.
5. **Every paid job is pinned and logged.** Endpoint, input hash, reference hashes, estimated cost, request id, output hash, local path, license note, QA checklist, and review state go in `docs/fal-assets/night-shift/pilot/spend-ledger.jsonl`.
6. **Download immediately.** Outputs are archived as local bytes. Provider URLs are provenance only, never game assets or recovery state.
7. **Recover, never repurchase.** If a request times out, use `--resume <request-id>`; the runner does not cancel and resubmit automatically.
8. **No baked language or evidence.** Visual prompts explicitly refuse text, letters, numbers, logos, stamps, postmarks, UI, and evidence-like marks. Text remains DOM/SVG.
9. **Fairness before flourish.** Every recurring filer gets an unmask variant, so generated payoff art cannot itself reveal the machine.
10. **Licenses are verified before shipping.** Accepted assets may not enter a public build until the endpoint review is completed and `game-off/LICENSE-CREDITS.txt` is updated. The ElevenLabs SFX route is reviewed for this non-commercial offline release; portrait/video routes still require their own review before shipping.

## Files

| File | Purpose |
|---|---|
| `scripts/fal-pilot-manifest.mjs` | Exact pinned pilot jobs, prompts, references, estimates, license notes, QA checklists |
| `scripts/fal-run.mjs` | Dry-run planner, capped generation runner, downloader, ffmpeg optimizer, ledger writer, timeout recovery |
| `scripts/fal-vision-qa.mjs` | Optional paid vision/video inspection of completed candidates; also dry-run by default |
| `scripts/fal-validate.mjs` | Free local validation of manifest discipline, fairness coverage, runtime isolation, ledger hashes, and candidate budgets |
| `scripts/fal-master-audio.mjs` | Masters a reviewed raw audio take locally: trim/fade, two-pass loudnorm, WAV encode, post-decode measurements, ledger provenance |
| `scripts/fal-accept.mjs` | Copies one human-reviewed candidate into `game-off/art` or `game-off/audio` and logs acceptance provenance |
| `docs/fal-assets/night-shift/pilot/spend-ledger.jsonl` | Created only after approved generation or QA |

`dry-run-plan.json` and `validation-report.json` are reproducible local run artifacts and intentionally gitignored; the manifest is the source of truth.

Raw and optimized candidate media stay local and gitignored until acceptance. Accepted assets are copied into `game-off/` and committed there; the ledger plus small provider result JSONs preserve provenance for rejects without filling the repository with unchosen media takes.

## Pilot plan

The committed pilot currently contains **42 generation jobs** with a manifest estimate of **$1.3696** (not a quote; live pricing must be checked immediately before spend):

| Stream | Jobs | Estimate | Intent |
|---|---:|---:|---|
| `sfx` | 28 | ~$0.0696 | 14 tactile office cues × 2 takes |
| `portraits` | 10 | ~$0.8000 | 5 filer machine-unmask variants × 2 takes |
| `loops` | 4 | ~$0.5000 | title + dawn locked-camera atmosphere loops × 2 takes |

The default hard pilot cap is **$5**, but that is a ceiling, not approval. Each spend command needs its own explicit `--cap-usd` and owner approval.

## Key requirements

When it is time to generate, use a **narrow fal API key**:

- preset/scope: `API` only
- model-scoped if the dashboard supports it, limited to:
  - `fal-ai/elevenlabs/sound-effects/v2`
  - `fal-ai/nano-banana-2/edit`
  - `minimax/h3-max-turbo/image-to-video`
  - `nvidia/nemotron-3-nano-omni/vision` (optional QA)
  - `fal-ai/video-understanding` (optional QA)
- not `FULL`, not `AGENT`, not a serverless/deploy/billing key
- ideally short-lived or rotated after the pilot

Do not paste the key into chat, shell history, source files, docs, or browser code. Put it in `.env.local` as `FAL_KEY=...` or export it in the shell immediately before running.

## Operating procedure

### 0. Validate without touching the key

```bash
npm run fal:validate
npm run fal:dry-run
```

Expected state before generation: validation passes and the dry run prints jobs/costs, then explicitly says no key use, network calls, or purchases occurred.

### 1. Price-check and prove one cheap route

Start with one tactile cue because it is the cheapest and easiest to judge:

```bash
node scripts/fal-run.mjs --spend --cap-usd 0.01 \
  --stream sfx --only paper-draw --take 1
```

The runner first queries fal's exact live pricing API and refuses to spend if pricing is unavailable, unparseable, or materially different from the manifest. It converts WebP references to local PNG input copies for endpoint compatibility, writes a `planned` ledger entry before submission, records the request id after submission, downloads immediately, writes raw output plus an ffmpeg-normalized candidate, and writes the raw provider response beside it.

Inspect the result manually. If it is wrong, do **not** batch the stream. Write down the route failure in the ledger/docs before changing prompts or endpoint.

### 2. Prove one visual route

After the audio probe, prove one portrait edit:

```bash
node scripts/fal-run.mjs --spend --cap-usd 0.10 \
  --stream portraits --only unmask-mara --take 1
```

Then inspect for:

- same person, pose, crop, palette, and composition;
- subtle wrongness only after a correct catch;
- no evidence-like marks, postmarks, letters, numbers, logos, or UI;
- no photoreal effect pasted over the painted surface.

Optional paid machine vision QA:

```bash
node scripts/fal-vision-qa.mjs --stream portraits --only unmask-mara \
  --spend --cap-usd 0.01
```

Vision QA is a second pair of eyes, not acceptance. Human review remains mandatory.

### 3. Prove one video route only if needed

```bash
node scripts/fal-run.mjs --spend --cap-usd 0.15 \
  --stream loops --only title-room-atmosphere --take 1
```

The loop must be boring in the correct way: locked camera, no narrative action, no objects entering or leaving, only rain/light/dust atmosphere. If it moves the composition, it fails. If compression makes it too large, use it for itch/social rather than the zip.

### 4. Batch only after acceptance

Only after the route probes are accepted:

```bash
node scripts/fal-run.mjs --spend --cap-usd 1.50 --stream sfx,portraits
```

Then, only if the first video proved useful:

```bash
node scripts/fal-run.mjs --spend --cap-usd 0.50 --stream loops
```

### 5. Validate and inspect candidates

```bash
npm run fal:validate
node scripts/fal-vision-qa.mjs --spend --cap-usd 0.10
```

Review `docs/fal-assets/night-shift/pilot/vision-qa-report.json` plus the actual media. Never accept from a thumbnail alone.

### 6. Accept deliberately

Example portrait acceptance:

```bash
node scripts/fal-accept.mjs unmask-mara-take2 game-off/art/unmask-mara.webp --reviewed
```

Example sound mastering and acceptance:

```bash
node scripts/fal-master-audio.mjs paper-draw-take1 \
  --trim-start 0.50 --trim-end 0.90 --fade-in 0.008 --fade-out 0.035
node scripts/fal-accept.mjs paper-draw-take1 game-off/audio/paper-draw.wav --reviewed
```

Short tactile one-shots are mastered as WAV when size permits so mp3 encoder
padding and pre-echo do not soften the action. Larger beds and music-like loops
should use a compressed format instead.

Acceptance copies bytes and logs provenance. It does **not** wire the asset into gameplay. Runtime wiring must be a separate reviewed code change, followed by license/credits updates and the full packaging gate:

```bash
node scripts/smoke-art.mjs
./scripts/package-game-off.sh
```

The packaging script already enforces the 12 MB zip budget. Generated loops are marketing-first unless the zip remains comfortably inside budget after ffmpeg compression.

## Recovery

If generation times out, the runner writes a timeout ledger entry and prints a recovery command. Do not submit a replacement. Recover the original request:

```bash
node scripts/fal-run.mjs --resume <request-id>
```

Recovery downloads the existing provider result; it does not buy the job again and does not require `--spend` or a cap because no new generation is created.

## Current status

The first cheap route probe is complete, accepted, and published: `sfx/paper-draw-take1`, fal request `01a22534-f28c-7cf2-9743-81109f17c8b3`, ledger-estimated cost **$0.0024**. The owner listened and approved the source take; the decisive 0.50–0.90s draw was mastered locally to `game-off/audio/paper-draw.wav`, wired as the paper-slide foley with WebAudio plus file:// and procedural fallbacks, license-reviewed, credited, measured, validated, packaged, uploaded to itch as upload `20924379`, and smoke-tested live. Hosted verification confirmed the exact packaged bytes, WebAudio playback on row changes, mute/unmute behavior, and no observed page errors. No portrait, video, batch generation, or paid vision QA has run yet.
