/* NIGHT SHIFT — offline fal pilot asset manifest.
 *
 * This file is the exact source of truth for planned paid generation.  The
 * runner never invents prompts or costs.  Estimates are conservative public
 * pricing estimates and must be re-confirmed immediately before --spend.
 */

const SFX_ENDPOINT = "fal-ai/elevenlabs/sound-effects/v2";
const PORTRAIT_ENDPOINT = "fal-ai/nano-banana-2/edit";
const VIDEO_ENDPOINT = "minimax/h3-max-turbo/image-to-video";

const sfxSpace = "small municipal filing office at night, close mono perspective, dry room with a faint rain bed, no voices, no music, no reversed audio";

function sfx(id, text, durationSeconds) {
  return {
    id,
    media: "audio",
    endpoint: SFX_ENDPOINT,
    outputExt: "mp3",
    takes: 2,
    estimateUsdPerTake: Number((durationSeconds * 0.002).toFixed(4)),
    input: {
      text: `${text}; ${sfxSpace}; only the named sound occurs, attack starts immediately, natural decay tail`,
      duration_seconds: durationSeconds,
      prompt_influence: 0.72,
      output_format: "mp3_44100_96",
      loop: false,
      enable_safety_checker: true,
    },
    license: "ElevenLabs sound-effects output through fal; fal marks the endpoint commercial-use; retain ElevenLabs/fal attribution when shipped",
    qa: [
      "audition: attack is immediate and matches the named action",
      "audition: no voice, music, extra impacts, or unrelated event enters the tail",
      "measure: trim/edit loudness only after selection; do not clip true peaks",
    ],
  };
}

const FILER_PROMPT = [
  "Edit this exact painted portrait into the same person's machine-unmasked payoff variant.",
  "Preserve the identity, face position, pose, crop, lighting, palette, brush texture, and composition.",
  "Do not beautify, age, gender-swap, reposition, or redraw the person as a different character.",
  "Only beneath the familiar face reveal subtle wrongness: hairline graphite seams, one eye with a dim cyan terminal glint, fine printed-circuit texture under paint at the cheek or neck, and a barely visible mechanical jawline.",
  "The result must still read as the same portrait at thumbnail size and become uncanny only when the player studies it.",
  "Painterly municipal noir, restrained, believable, no gore.",
  "No text, letters, numbers, symbols, logos, stamps, postmarks, paper overlays, watermarks, or interface elements anywhere in the image.",
].join(" ");

function portrait(filer, seed) {
  return {
    id: `unmask-${filer}`,
    media: "image",
    endpoint: PORTRAIT_ENDPOINT,
    outputExt: "webp",
    takes: 2,
    estimateUsdPerTake: 0.08,
    references: {
      portrait: `game-off/art/${filer}.webp`,
    },
    input: {
      prompt: FILER_PROMPT,
      image_urls: ["@@portrait"],
      num_images: 1,
      seed,
      output_format: "webp",
      aspect_ratio: "auto",
      safety_tolerance: "2",
    },
    license: "fal-hosted Nano Banana edit; verify current commercial terms before shipping",
    qa: [
      `identity: unmistakably the same ${filer} portrait, same crop and pose`,
      "fairness: cannot look like evidence or identify the machine before a catch",
      "art-direction: same painterly noir surface; no photoreal pasted effects",
      "content: no baked text, letters, numbers, logos, stamps, postmarks, or UI",
    ],
  };
}

function loopVideo(id, reference, prompt, seed) {
  return {
    id,
    media: "video",
    endpoint: VIDEO_ENDPOINT,
    outputExt: "mp4",
    takes: 2,
    estimateUsdPerTake: 0.125, // 5s * $0.025/s at 480P; verify immediately before spending
    references: {
      firstFrame: reference,
    },
    input: {
      prompt,
      image_url: "@@firstFrame",
      duration: 5,
      resolution: "480P",
      seed,
      enable_safety_checker: true,
      prompt_expansion_mode: "disabled",
    },
    license: "MiniMax H3 output through fal; verify current commercial terms before shipping",
    qa: [
      "camera: locked; no pan, zoom, shake, reframing, or perspective drift",
      "scene: no person, object, paper, stamp, card, text, or evidence enters or leaves",
      "loop: only rain/light/dust/screen atmosphere moves; composition remains the approved still",
      "use: inspect before deciding whether it belongs in the zip or only in marketing",
    ],
  };
}

export const PILOT = {
  schemaVersion: 1,
  project: "night-shift",
  outputRoot: "docs/fal-assets/night-shift/pilot",
  ledger: "docs/fal-assets/night-shift/pilot/spend-ledger.jsonl",
  defaultCapUsd: 5,
  endpoints: {
    [SFX_ENDPOINT]: {
      modality: "audio/sound-effects",
      pricingNote: "$0.002 per generated second (observed docs price; confirm before spend)",
      licenseStatus: "commercial-use-marked-by-fal; retain attribution",
      commercialUseReview: "reviewed for NIGHT SHIFT non-commercial offline use 2026-11-29",
    },
    [PORTRAIT_ENDPOINT]: {
      modality: "image/edit",
      pricingNote: "$0.08 per image (observed docs price; confirm before spend)",
      licenseStatus: "verify-before-ship",
      commercialUseReview: "pending-owner-review",
    },
    [VIDEO_ENDPOINT]: {
      modality: "video/image-to-video",
      pricingNote: "$0.025 per second at 480P (observed docs price; confirm before spend)",
      licenseStatus: "verify-before-ship",
      commercialUseReview: "pending-owner-review",
    },
  },
  streams: {
    sfx: {
      title: "Tactile office foley",
      probeOnly: true,
      items: [
        sfx("paper-draw", "a single heavy paper filing card drawn across a worn wooden desk", 1.2),
        sfx("paper-place", "a single paper filing card placed flat onto a small stack", 0.9),
        sfx("paper-flip", "one thick paper card flipped over between finger and thumb", 0.8),
        sfx("stamp-press", "a rubber hand stamp pressed firmly into paper, inked contact thump", 0.9),
        sfx("stamp-release", "a rubber hand stamp lifted off paper with a slight adhesive tack", 0.8),
        sfx("grease-circle", "a grease pencil drawing one rough circle on paper", 1.0),
        sfx("ledger-tap", "one fingernail tap on a linen-bound ledger row", 0.6),
        sfx("drawer-open", "a small wooden filing drawer opening on dry metal runners", 1.4),
        sfx("crt-chatter", "a faint CRT terminal relay chatter and phosphor tick, close and delicate", 1.8),
        sfx("tray-collapse", "a wire inbox tray settling sharply with five paper cards", 1.0),
        sfx("catch-flourish", "one dry rubber-stamp press accented by paper fiber crackle, short bright contact, restrained and tactile", 1.4),
        sfx("strike-thud", "a soft folder striking the desk once, low and final", 0.8),
        sfx("machine-unmask", "one small mechanical relay click heard through thick paper texture, subtle and uncanny rather than robotic", 1.8),
        sfx("rain-swell", "a brief swell of night rain against one office window", 3.0),
      ],
    },
    portraits: {
      title: "Machine-unmasked payoff portraits",
      probeOnly: true,
      items: [
        portrait("mara", 48111),
        portrait("oko", 48112),
        portrait("jun", 48113),
        portrait("tess", 48114),
        portrait("vale", 48115),
      ],
    },
    loops: {
      title: "Locked-camera ambient loops",
      probeOnly: true,
      items: [
        loopVideo(
          "title-room-atmosphere",
          "game-off/art/room-night.webp",
          [
            "Animate this exact locked-camera interior as a seamless atmospheric still.",
            "Camera absolutely locked: no pan, tilt, zoom, dolly, shake, cut, or reframing.",
            "Only subtle rain movement at the window, almost imperceptible lamp flicker, tiny dust motes, and a dim terminal glow may move.",
            "No person enters. No object moves. No paper moves. No stamp moves. No evidence appears.",
            "No text, letters, numbers, logos, postmarks, interface elements, or watermarks may appear or change.",
            "Preserve the exact composition, palette, brush texture, lighting, and mood of the input image.",
          ].join(" "),
          90210,
        ),
        loopVideo(
          "dawn-room-atmosphere",
          "game-off/art/dawn.webp",
          [
            "Animate this exact locked-camera dawn interior as a quiet atmospheric still.",
            "Camera absolutely locked: no pan, tilt, zoom, dolly, shake, cut, or reframing.",
            "Only faint dawn light breathing, tiny dust motes, and barely moving rain residue at the window may move.",
            "No person enters. No object moves. No paper moves. No stamp moves. No evidence appears.",
            "No text, letters, numbers, logos, postmarks, interface elements, or watermarks may appear or change.",
            "Preserve the exact composition, palette, brush texture, lighting, and mood of the input image.",
          ].join(" "),
          90211,
        ),
      ],
    },
  },
};

export function expandPilotItems(streamNames = Object.keys(PILOT.streams)) {
  const jobs = [];
  for (const stream of streamNames) {
    const spec = PILOT.streams[stream];
    if (!spec) throw new Error(`unknown pilot stream: ${stream}`);
    for (const item of spec.items) {
      for (let take = 1; take <= item.takes; take++) {
        jobs.push({
          stream,
          itemId: item.id,
          take,
          jobId: `${item.id}-take${take}`,
          media: item.media,
          endpoint: item.endpoint,
          outputExt: item.outputExt,
          input: structuredClone(item.input),
          references: item.references || {},
          estimateUsd: item.estimateUsdPerTake,
          license: item.license,
          qa: item.qa,
        });
      }
    }
  }
  return jobs;
}
