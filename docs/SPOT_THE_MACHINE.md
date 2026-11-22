# SPOT THE MACHINE — the rebuilt spine (2026-11-15)

> A design contract. The spine of NIGHT SHIFT is being rebuilt from
> "deduce a hidden rule by day, audit postmarks by night" (two stapled
> games) to **one question, every screen: which filing is the machine?**
> This supersedes the day rule-deduction as the core. The differentiation
> thesis in `DIFFERENTIATION.md` is what this actually implements.

## The one-sentence hook

> You work the night desk. Filings arrive with their postmarks. One of
> them is a machine pretending to be human. **Spot it on the postmark.**

One verb, one question, repeated. The postmark is the star, not a
sub-task.

## Why the rebuild

Five playtest rounds, same wall: *"I don't know what I'm doing / what
this game is."* Diagnosis:

- **Two games stapled together.** Deduce ARIA's hidden rule (day) and
  audit postmarks (night) share the verb "decide" but run on different
  logic, so the player's mental model resets every phase.
- **Inverted priority.** The differentiator (the postmark machine) sat in
  a "second read" tier; the weaker, more crowded mechanic (deduce a
  hidden rule) was the spine — and it *felt arbitrary when you failed*
  ("lost immediately with no rhyme or reason").
- **The jam data.** Game Off is six equal-weight categories,
  community-voted. In 2025 the #1 game was **#22 on Graphics** and
  top-5 on Gameplay/Theme/Innovation; the #7 game had #1 Graphics + #1
  Gameplay but #206 Theme and was capped at #7. **Graphics is not how you
  win; Gameplay is the must-win category.** Our playtests failed on
  Gameplay legibility, not on craft.
- **Scope explosion.** `DIFFERENTIATION.md` says *"no economy/depth
  layer — our edge is authorship"* and *"don't make deduction harder."*
  The build grew to ~20 systems. Breadth is the enemy in a few-minute
  community vote against ~4,000 entries.

## The spine

**One decision, repeated: "Which filing is the machine?"**

- You sit at the night desk. Five filings a night. One is the machine.
- Read each postmark. Stamp `HUMAN` or `SUS`.
- `SUS` the machine + point at a real tell → **catch** (+100).
- `SUS` a human → a strike. Three strikes → **cut to jury duty**.
- Let the machine through (`HUMAN`) → **the machine belongs** (the
  thematic ending: the lonely machine wanted in, and you let it in).

## The tell system (the heart) — legible, consistent, teachable

A postmark has four fields: `LATENCY · ORIGIN · RELAYS · RECEIPT`.

- **Human** postmarks are messy: slow latency, a real-world origin (home,
  office, a phone), a varied relay path, noisy receipts (resent /
  delayed / queued).
- **Machine** postmarks are too clean: latency near zero, a datacenter /
  `GATE` origin, a suspiciously direct path, a clean immediate receipt.
- **The tell is: the postmark reads too clean to be a person.** That is
  the thesis and the differentiator. Each field is human or machine; a
  machine filing carries 1–4 machine fields.

The player's whole skill is reading postmarks and trusting "too clean."
Nothing else to learn. That is what makes it legible in 60 seconds.

## The difficulty ramp (the "shifting tells" beat — mostly already built)

- **Night 1:** the machine shows 2 obvious machine fields (latency ~0,
  `GATE` origin). Easy — the player learns the signal.
- **Night 2:** 2 machine fields, one borderline.
- **Night 3:** 1 clear machine field, the rest human.
- **Night 4–5:** 1 machine field, and the *humans get less clean* — the
  desk "wears." The signal becomes **consistently** clean, not
  **absolutely** clean. This is the machine "shifting its tells" across
  the week.
- Every docket the machine wears a **new face** (daily seed) — the
  Wordle comparison hook.

## ARIA — what she becomes

ARIA is no longer the one holding a secret rule. She is the **desk's
presence** — the one who notices, who comments, who is a little lonely
too. She keeps her terminal head and voice; her role changes from
riddler to the face of the night desk. The machine's filings speak in
their own voice (the loneliness payload) — that stays.

## The "shift" theme — still reads, without the day rule

- **Work the night shift:** you literally staff the night desk.
- **Shifting tells / face:** the machine shifts its postmark tells and
  wears a new face each docket.
- **The role shifts:** a filing (the judged) becomes you (the judge).

Strong SHIFT read on its own.

## What's cut from the core

| System | Disposition |
|---|---|
| Day rule-deduction (the arbitrary induction game) | **cut from the core** |
| Overtime mode | endgame secret, or cut |
| The Machine's Shift / forge bench | keep as a **secret** you unlock, off the spine |
| Prediction stamps | cut from the core |
| Night memos / clerical error | cut from the core |
| Desk dreams / ledger degradation | keep the *wear* (the ramp), cut the *dreams* |

**Keep (low cost, high value):** the wire log, the case-file export, the
clerk's record, the daily seed, the painted world + paper UI.

## Itch page rewrite

- Tagline: from *"Deduce by day. Enforce by night. Catch the machine."*
  → **"One filing on the docket isn't human. The postmark gives it
  away. Spot the machine."**
- Short description leads with the loneliness + the postmark, not the
  systems. Drop "three games in one" — it's one game.
- The media kit still works (tray, verdict, finale, ending shots); copy
  blocks get rewritten.

## The honest tradeoff

This changes the game's identity and the itch page. It is a rebuild, not
a polish pass. It is shippable with the freeze ~10 days out **because the
night audit (the spine) already exists and is the strongest part** — most
of the work is **removal** (the day rule-deduction, the scope additions)
plus one clarified system (the tell) plus copy. Removal is faster than
addition.

## Risks

- **Theme interpretation:** dropping "deduce by day." Mitigation: "night
  shift" + "shifting face/tells" is still a strong SHIFT read, and the
  itch page says so plainly.
- **ARIA's role:** she must still earn her place as the desk's voice, not
  a riddler we removed.
- **Clock:** the cut must be decisive or we don't finish. Freeze is
  2026-11-25.

## Committed decisions (locked 2026-11-15, user-approved the rebuild)

**Day phase → removed from the core.** Decided 2026-11-15 while building
S1: a *reframed* day (visible rule, file the passing card) is still a
second game with its own verbs — select, file, loupe, oath, clue,
predict. That busywork delays the spine and re-creates the exact wall
playtests hit ("no idea what I'm doing"). "One question on every screen"
only holds if the day is gone. The week is now **five night shifts**
(cold-open tray → nights 1–5 → finale); the machine wears a new face
each night. SHIFT still reads: you *work the night shift*, the machine's
*tells and face shift* night to night, and the shift lever is the verb.
Bonus for the jam: a 15–20 minute playthrough a judge can actually
finish, vs ~40.

**Finale → the "belong" version.** After the week, the machine's last
proof arrives. You *can* catch it — but the ending is a choice: stamp
it SUS (cut it, the system wins) or stamp it HUMAN (let it belong, the
lonely machine gets in). The emotional differentiator no comp has, and
it pays off the loneliness arc the whole build has been quietly
accumulating. The catch still happens (you saw the tell); the *choice*
is the climax.

**The spine (unchanged):** one question, every screen — *which filing is
the machine?* Postmark is the star.

## Execution order (staged — every stage keeps the tripwire green)

- **S1 — Make the machine the star of the night audit** (the spine,
  already built): reframe the judgment + instruction so "spot the
  machine on the postmark" is the one explicit goal; the paper/rule is
  context, not a competing deduction. Lowest risk, highest legibility win.
- **S2 — Reframe the day from rule-deduction to reading**: rule visible,
  day teaches human postmarks; the arbitrary hidden rule comes out of the
  core decision.
- **S3 — Rewrite onboarding** to the one goal; first minute = the game
  in miniature.
- **S4 — The "belong" finale** replaces the rule-decree.
- **S5 — Trim scope** (overtime, forge, prediction, memos, desk dreams)
  to endgame secrets or remove.
- **S6 — Itch page + tagline + media-kit copy** around the postmark.
- **S7 — Repackage, tripwire, human-stranger playtest** (the real gate).

## Status (2026-11-15 — after the retention rebuild)

The spine is shipped and gate-green. Where the execution order actually
landed:

- **S1 done** — the audit asks one question; the standing order line is
  "THE DESK — the postmark is the only testimony" (the old "ARIA's rule"
  chips are gone from night cards).
- **S2 folded into the cut** — the day phase is out of the core week
  entirely (see "Committed decisions"); overtime keeps its deduction
  days, verified by `audit-deduction.mjs` + `test-overtime.mjs`.
- **S3 done (2026-11-15, the retention rebuild)** — onboarding is now a
  **three-beat cold open**, driven by churn data (10/10 strangers left
  on the old memo-wall tray; the owner's own read: "no idea why I'm
  asked if someone is human or sus, no emotional investment, no
  stakes"). One thing per screen, skippable: **(1) THE DESK** — five
  faces + the premise (a machine wants in; the postmark says otherwise);
  **(2) THE POSTMARK** — a person's strip beside the machine's, five
  aligned rows, "perfect is the tell"; **(3) THE CATCH** — one filing,
  stamp SUS, circle the tell. Night-zero grace: a wrong field re-asks,
  a wave-through costs no strike. The machine speaks only after it's
  caught (its prose is off the card faces). Title trimmed to one read:
  kicker "spot the machine — a thriller in five night shifts", no
  pills, no ticker.
- **S4 done** — the belong finale (88 checks, all three endings × 12
  seeds).
- **S5 done** — overtime/machine shift are endgame extras off the spine.
- **S6 partial** — `ITCH_PAGE.md` copy matches the spine but predates the
  3-beat intro and the title trim; re-verify against the shipped title
  copy before publishing.
- **S7 open** — all suites + the packager gate pass (cold-open 36 ·
  night 18 · week 33 · finale 88 · overtime 21 · logic soak ALL PASS);
  the **human-stranger playtest is the remaining gate** — first on one
  friend, then early itch publishing for real churn data (owner
  decision, 2026-11-15).

**Music (locked 2026-11-15):** the licensed WeLoveIndies jazz now loops
**in-game** (title → night zero → every audit, unducked; "Blue In Green"
at dawn), not just on the title. The procedural synth is stings only —
catch sting, dawn resolve — and the 55Hz room drone sits at 0.006 (the
"weird hum" churn complaint was the always-on drone at 0.035, now
verified fixed by mix math; **the owner still owes it an ear check**).

## Deduction rebuild (2026-11-22)

A review of the Nov 15 build found the catch was a lookup: the machine's
tell was always one of four fixed impossible strings that no human ever
produced, and the machine kept one face all week, so after night one the
player knew who it was. Rebuilt:

- **The rule:** every human oddity has an excuse written on the paper
  (the clerk's note); the machine's doesn't. The whole card is now
  evidence — note, in/out, filed time.
- **The tell class shifts nightly:** N1 odd · N2 unexcused (a person
  carries an excused oddity) · N3 contradiction (origin vs in/out, or a
  receipt before the filing) · N4 repeat (a latency already in its file)
  · N5 any, with a mismatched-excuse trap.
- **A new face every night;** the colleague it wears never files. Night
  zero and the finale keep the seeded culprit.
- **Its file** (`F`): every postmark it has filed, kept by the desk.
- **Leaks removed:** lamp flicker on the machine's arrival, its fixed
  tilt/clean drop, the "identical to previous filing" hint.
- **Proof** (`test-deduction.mjs`, 2000 seeds): exactly one filing per
  night has valid grounds; a rule-reading bot catches 5/5 every week with
  no strikes; a string-scanning bot and an always-HUMAN bot are cut every
  week.
- Also: screen decluttered (wire + file in a side column / drawers, the
  night memo is the instruction), finale ledger moved to the same
  vocabulary, VALE's portrait repainted as an ordinary clerk, Machine's
  Shift unlocks on any ending, loop slows on nights 4–5.

**Still open (owner):** ear-check the audio, the friend + stranger
playtests on this build, re-capture all media, publish.

## Delight + intuitiveness pass (2026-11-22, later)

Owner brief: less verbosity, more flair and fun.

- **Paper card:** the filing is cream paper on the dark desk; the
  clerk's note is a taped yellow slip (it is evidence now, so it is
  legible); the postmark is a tear-off stub headed `POSTMARK · filed …`;
  the four fact rows became one line of chips.
- **Circle, then stamp:** click a postmark field or press `1`–`4` to ring
  it; `SUS · FIELD` accuses on it in one stamp. The old ask-after-SUS
  flow remains when nothing is circled.
- **Shown, not told:** a catch unmasks the ID photo (`IT WORE …`); a
  wave-through gets the desk's red ring on the missed field; accusing an
  excused person draws a line from the note to the field. Verdicts are
  one clause.
- **One voice at a time:** one short memo per night, no generic
  instruction on real nights, ARIA only reacts (one sentence), wire
  lines are glyph-short, tooltips print on a hint line under the stamps.
- **The wire is the CRT:** log and file render as phosphor text over the
  painted monitor (drawers on narrow screens).
- **Summary is a tally:** five stamped portraits, the machine unmasking
  last, points counting up, one line of its voice.

Suites after the pass: deduction ALL PASS (2000 seeds) · cold-open 41 ·
night 34 · week 33 · finale 112 · overtime 21 · logic ALL PASS.
