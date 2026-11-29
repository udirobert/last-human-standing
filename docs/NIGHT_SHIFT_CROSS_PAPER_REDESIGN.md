# NIGHT SHIFT — Cross-Paper Deduction Redesign

Status: **deduction-ladder implementation complete; verified and packaged**
Started: 2026-11-28  
Goal: replace isolated anomaly-scanning with a ledger-driven deduction game worthy of the Game Off deadline.

This is the living tracker for the redesign. Keep it current as phases land.

---

## Design north star

> The machine no longer files impossible postmarks. It files plausible postmarks that do not survive comparison.

The night desk becomes a deduction surface:

1. all five filings are visible in an aligned ledger from the start;
2. players can inspect papers in any order;
3. the machine is usually plausible in isolation;
4. the catch requires reconciling evidence across papers, the story, clerk notes, and the machine's file;
5. relational accusations require the player to cite the corroborating filing.

The tactile paper, stamps, sound, painted art, cast, finale, and elimination pacing remain. The ledger is the comparison surface; the card is the reading surface. We are not putting five full papers side by side.

---

## Core network laws

Human postmarks obey these laws unless the clerk's note explains an oddity:

1. Nothing arrives before it is sent.
2. A filing does not come from inside this office unless the note says it was handed in at the front desk.
3. Very fast trips need a valid express note. Express filings do not queue; a queued receipt voids the note.
4. Direct trips need the direct-line note.
5. The origin kind must match the story — indoor line indoors, street mailbox outdoors.
6. On the same exact line, more stops take longer.
   - same origin, e.g. two papers from `street box 4`;
   - more stops but less travel time is impossible;
   - same travel time with different stop counts is also impossible.
7. The machine never repeats an exact travel time already in its file.

Law 6 is the new cross-paper hinge. It is simple enough to teach and impossible to evaluate from one isolated card.

---

## Evidence model

Evidence becomes structured objects, not merely a field key.

Types:

- `absolute` — impossible on its own: before-send receipt, office origin, unexplained express/direct trip
- `story-contradiction` — postmark origin contradicts the story setting
- `route-copy` — same line and travel time, different stop counts
- `route-inversion` — same line, more stops but less travel time
- `machine-repeat` — exact travel time already in the machine's file
- `excuse-mismatch` — false excuse written for the wrong field

Relational evidence cites:

- the accused row;
- the charged field(s), usually `TRAVEL TIME` and/or `STOPS`;
- the corroborating row(s);
- a one-sentence explanation.

Example verdict:

> TRAVEL TIME 1h50m — same street box as JUN: five stops, yet faster than JUN's two-stop 2h10m trip.

---

## Accusation flow

Local evidence keeps the current flow:

1. circle the field;
2. stamp SUS;
3. correct field catches.

Relational evidence uses the new flow:

1. circle the suspicious field;
2. stamp SUS;
3. the desk asks: **Which filing does it contradict?**
4. the player clicks the corroborating row in the ledger;
5. correct accused paper + correct field + correct linked filing catches.

The citation is selective: a row that merely shares the line is not proof. The corroborating filing must itself participate in the ordering contradiction. A genuine same-line express row is lawful once its note is read and is therefore a wrong citation — citing it is a hunch and follows the existing strike rules.

Scoring:

- correct HUMAN: `+50`, or `+100` contested
- ordinary catch: `+100`
- relational linked catch: `+125`

---

## Travel-time fiction fix

The raw latency numbers already behave like minutes. Display them that way:

- internal `217ms` → player-facing `3h37m`
- internal `18ms` → player-facing `18 min`
- baseline becomes `usually 1h50m or more`

This preserves seeded numeric structure while making the fiction coherent: ordinary city post takes hours; a 3–28 minute trip is strange; “sent by express” is a plausible excuse.

---

## Nightly curriculum

### Night zero — learn the testimony

Keep the current guided opening:

1. obvious impossible machine postmark;
2. excused human oddity.

Teaches postmark anatomy, baselines, excuses, and grounds.

### Night one — learn the ledger

Machine uses a clear `route-copy` or `route-inversion`.

Coach point:

> Two papers used the same street box. More stops should take longer. Compare those rows.

The first relational catch is guided.

### Night two — notes are noise, not proof

One or two humans carry excused oddities. The machine still carries relational evidence.

Teaches:

- odd but explained = human
- locally normal but relationally impossible = machine

### Night three — the negative-space night

The route web is intentionally consistent once the clerk's notes are read. A genuine express human provides a false route scent; reading the note clears it. With every route back in order, the player must leave the ledger rows and reconcile the paper against the story: the machine's only chargeable evidence is a wrong-kind origin.

This makes a consistent route web function as evidence. Route-only reading necessarily fails the night.

### Night four — the file-only negative-space night

The route web is consistent once the clerk's notes are read, and the machine's origin fits its story. A genuine express human again supplies a false route scent. Once the rows are cleared, the only testimony is temporal: tonight's machine exactly repeats a travel time already in its own file. The file is visible but never opens itself; the player must choose it after the ledger stops accusing anyone.

### Night five — necessary forged express

The machine files an over-stopped fast-looking route and carries the express vocabulary. Accepting the note would clear the route. But the receipt says the filing was queued — and express filings do not queue. The forged excuse is therefore the necessary hinge: invalidate it, the route contradiction reappears, and the ordinary same-line witnesses (not the lawful express shadow) corroborate the catch.

---

## Implementation phases

### Phase 1 — rules and generator first

Status: **complete**

Files:

- `game-off/logic.js`
- `game-off/test-deduction.mjs`
- `game-off/test-logic.mjs`

Deliver:

- minute/hour latency display
- structured evidence objects
- route-law generator
- validators
- solver-tier proofs

Gate:

- exactly one chargeable machine per night across 2,000 seeds × 5 nights
- no unexcused human evidence
- relational evidence always has a corroborating row on route nights; night three instead proves a consistent route web plus exactly one story/origin charge
- comparative reader catches 5/5
- single-card scanner fails relational nights

### Phase 2 — ledger and navigation

Status: **complete**

Files:

- `game-off/index.html`
- `game-off/style.css`
- `game-off/game.js`
- `game-off/test-night.mjs`
- `game-off/test-week.mjs`

Deliver:

- aligned ledger
- row selection
- nonlinear tray navigation
- mobile layout

Gate:

- player can inspect any paper in any order
- ledger does not duplicate card evidence unnecessarily
- 390px and desktop layouts remain readable

### Phase 3 — evidence linking

Status: **complete**

Files:

- `game-off/game.js`
- `game-off/style.css`
- `game-off/test-night.mjs`
- `game-off/test-week.mjs`

Deliver:

- two-step relational accusation
- ledger link selection
- correct/wrong link outcomes
- evidence payoff ringing both rows/cells
- relational catch bonus

Gate:

- correct comparison is required for relational catches
- wrong linked row strikes
- correct link catches and explains the deduction

### Phase 4 — teaching, curriculum, save

Status: **complete**

Files:

- `game-off/game.js`
- `game-off/index.html`
- `game-off/test-cold-open.mjs`
- `game-off/test-overtime.mjs`

Deliver:

- night-one relational coach
- updated handbook/instructions
- save schema v4
- overtime compatibility

Gate:

- cold-open and resume tests pass
- mid-accusation resume restores the evidence step

### Phase 5 — package and publish

Status: **complete — redesigned build uploaded publicly to itch**

Files:

- `game-off/README.md`
- `docs/PLAYTEST.md`
- `docs/ITCH_PAGE.md`
- packaging outputs

Deliver:

- full test gate
- fresh zip
- itch replacement upload
- public smoke test
- updated playtest questions

Gate:

- full packaging script green
- anonymous public page boots the new build
- hosted `game.js` contains the relational deduction implementation

### Phase 6 — the negative-space night

Status: **complete — packaged locally, not yet published**

Files:

- `game-off/logic.js`
- `game-off/game.js`
- `game-off/index.html`
- `game-off/test-deduction.mjs`
- `game-off/test-week.mjs`
- `game-off/test-overtime.mjs`
- `game-off/README.md`
- `docs/PLAYTEST.md`
- `docs/ITCH_PAGE.md`

Deliver:

- night-three consistent route web with a genuine express false scent
- exactly one chargeable night-three ground: machine origin versus story setting
- no corroboration prompt for the story-only catch
- poetic memo plus delayed explicit nudge and handbook rule
- negative-space proof line in the night summary
- correct HUMAN verdicts explain when a note truly fits the numbers
- desk-dream echo protection so overtime cannot mutate a card into the wrong setting after evidence generation
- solver, DOM, overtime, browser, mobile, and packaged-build verification

Gate:

- route-only reader misses every night-three machine while solving the four route nights
- reconciling reader remains perfect
- note-blind reading of night three points at the express human, not the machine
- full packaging script green and fresh zip within budget

### Phase 7 — the full deduction ladder

Status: **complete**

Files:

- `game-off/logic.js`
- `game-off/game.js`
- `game-off/index.html`
- `game-off/test-deduction.mjs`
- `game-off/test-night.mjs`
- `game-off/test-week.mjs`
- `game-off/README.md`
- `docs/PLAYTEST.md`
- `docs/ITCH_PAGE.md`

Deliver:

- exact weekly evidence signatures:
  1. night one route-copy only;
  2. night two route copy/inversion with notes;
  3. night three story-contradiction only;
  4. night four machine-file repetition only;
  5. night five forged queued-express route inversion.
- audit-card selection that preserves the machine's passing-card invariant while guaranteeing enough same-setting stories for clean route clusters (the hidden legacy pass count may stretch from 2–3 to 4 on simple generated overtime rules; it is not night evidence);
- no unintended story-contradiction evidence outside night three;
- night-four consistent route web, genuine express false scent, story-clean machine, and exactly one repeated file latency;
- the machine file visible but never self-opening, so choosing it is part of the deduction;
- selective corroboration on nights two and five: a same-line genuine-express human is present, looks citable, but is lawfully cleared by its note and is therefore a wrong citation;
- night-five forged express that is genuinely fast enough to trust until the queued receipt voids it;
- receipt as a valid accusation entry into the relational catch;
- player-facing copy that says an excuse must fit the whole postmark and that express filings do not queue;
- deterministic solver tiers for route-only, note-trusting, file-blind, and reconciling readers.

Gate:

- reconciling reader perfect weeks across 2,000 seeds × 5 nights;
- route-only reader misses every night-three and night-four machine;
- file-blind reader misses every night-four machine;
- note-trusting reader misses every night-five machine;
- selective false witness exists and is valid on every night two and night five;
- zero humans ever carry the queued-express combination;
- full packaging script green and fresh zip within budget.

---

## Solver/bot targets

### Perfect reconciling reader

Uses route laws, notes, story consistency, and the machine file.

Target: catches 5/5 across 2,000 seeds with zero strikes.

### Route-only reader

Uses the same-line route law but never reconciles the story or the machine file.

Target: solves the route nights and misses every night-three and night-four machine.

### Note-trusting reader

Accepts the express words without validating the receipt beneath them.

Target: solves the earlier route nights and misses every night-five machine.

### File-blind reader

Reads routes, notes, and stories but never opens the machine file.

Target: misses every night-four machine.

### Isolated absolute-value scanner

Checks only impossible local values and excuses — no route comparison, story reconciliation, or machine-file repetition.

Target: never catches a machine in the relational week.

### Random and always-HUMAN bots

Target: lose consistently.

---

## DOM verification targets

- ledger renders five aligned rows
- clicking rows freely changes the viewed paper
- ledger status updates after HUMAN/SUS
- relational accusation asks for a linked filing
- wrong link fails and strikes
- a genuine same-line express witness is a wrong citation and explains why
- correct link catches
- catch rings both rows/cells
- elimination still resolves the rest of the tray
- save/resume restores mid-accusation state
- night-one coach teaches the comparison
- mobile-width render has no horizontal overflow

---

## Risks and mitigations

| Risk | Mitigation |
|---|---|
| Nonlinear navigation breaks save/resume | schema v4 plus explicit mid-accusation and mid-tray resume tests |
| Ledger crowds mobile | compact evidence rows; never five full cards; restructure rather than shrinking type |
| Strict same-line law feels artificial | teach it as a network law in coach and handbook; apply it consistently |
| Evidence linking feels like friction | only required for relational evidence; progressive prompt at the moment needed |
| Players still scan | scanner bot must fail relational nights in deterministic tests |
| Regression in overtime/forge | existing overtime/finale gates stay in the packaging script |
| Deadline slip | logic gate first; fallback is ledger + relational validation, never a return to isolated scanning |

---

## Explicit non-goals

- Do not merge the whole Zendo/overtime rule game into the main week.
- Do not show five full papers at once.
- Do not add analytics/telemetry before the jam.
- Do not weaken the no-fingerprints doctrine: prose, portraits, and card art are context/payoff, not machine tells.

---

## Progress log

- 2026-11-29 — full deduction-ladder build published to itch project 5466530 as upload `20938153`. Zip `dist/night-shift-itch.zip`: 8,621,525 bytes, sha256 `2e2e3594bc3aa96d76e40bad32e135cc0fc57578460d3acb1f898a68c4b07d61`. Browser-playable embed enabled and saved; embed remains 1024×768 with mobile-friendly and fullscreen enabled. Public page copy now names selective corroboration, the night-four file-only tell, and the queued night-five forgery. Ego-browser public smoke passed: published page shows Run game; hosted iframe `html/20938153` boots to the title; Clock in opens the story; Skip reaches the coached night-zero filing. Hosted `game.js`, `logic.js`, `style.css`, `riddles.js`, `score.js`, and `audio/paper-draw.wav` match the packaged/source bytes exactly; hosted `index.html` differs only by itch's injected loader.
- 2026-11-29 — standalone export history repaired non-destructively. The current snapshot was committed as `bd824db` with the prior public remote head `4627052` as its parent and pushed to `udirobert/night-shift` as a fast-forward, preserving all 18 earlier commits. The packager now treats the remote standalone branch as canonical release ancestry whenever `dist/` is regenerated, preventing future unrelated export histories.
- 2026-11-29 — full deduction-ladder upgrade implemented, verified, and packaged. Night four is now a true file-only negative-space night: consistent route web, clean story, one genuine repeated file latency, and a file drawer that never opens itself. Night five is now necessary forgery: the machine is fast enough for its express note to look clearing, but its queued receipt voids the excuse and is itself chargeable evidence. Nights two and five now guarantee selective corroboration: a same-line genuine-express human looks citable but is lawfully cleared by its note, so only the exact corroborating rows complete the catch. Deterministic gate: 2,000 seeds × 5 nights; reconciling reader 2,000/2,000 perfect weeks; exact first-evidence signatures every night; night-four repeat-only evidence 2,000/2,000; night-five forged/fast/queued/receipt-keyed evidence 2,000/2,000; human queued-express 0; selective witnesses valid on every night two and five; route-only readers miss both negative-space nights; file-blind readers miss night four; note-trusting readers miss night five; 25 generated overtime weeks exact with selective witnesses 50/50. Full package gate green: cold-open 93, night 62, week 141, finale 112, overtime 34; zip 8,621,516 bytes. Browser verification on the packaged build: real clock-in path reached night one; injected night-four state kept the file closed until F, then the repeated-latency catch cleared four rows and the summary read “The rows agreed; the file did not.” Injected night-five state showed the queued forged receipt, a wrong citation of the genuine-express human cost a strike with the correct explanation, and a valid citation completed the linked catch with evidence rings/thread and no browser errors.
- 2026-11-28 — tracker created; implementation starting with Phase 1.
- 2026-11-28 — Phase 1 landed: minute/hour time fiction, relational route generator, structured evidence, route-suspect validators, comparative-reader and scanner proofs. `test-deduction`: ALL PASS over 2000 seeds × 5 nights; scanner has 0 perfect weeks and misses 6824/10000 machines.
- 2026-11-28 — Phase 2 first implementation landed: five-row docket ledger, compact comparison rows, nonlinear row navigation, elimination across the whole tray, save schema bumped to v4. `test-night`: 44/44 PASS including nonlinear navigation.
- 2026-11-28 — Phase 3 first implementation landed: two-step relational accusation, corroborating-row selection, wrong-link strikes, +125 linked catch bonus, ledger evidence payoff states. `test-week`: 138/138 PASS; `test-overtime`: 23/23 PASS.
- 2026-11-28 — Phase 3 payoff completed: correct linked catches now ring both ledger rows and the exact latency/stops cells; regression coverage added. Mid-accusation save/resume coverage added with schema v4.
- 2026-11-28 — generator hardened beyond the first implementation: consistent decoy same-line human pairs added where the card pool allows, preventing “just find the glowing triple” line-counting while preserving exactly one route suspect. `test-deduction` returned to ALL PASS over 2000 seeds × 5 nights.
- 2026-11-28 — layout verified at 1280×800 after fixing scale measurement order and ledger row density; mobile 390px has no horizontal overflow and sticky stamp controls. README/itch copy updated for relational deduction and minute/hour travel fiction.
- 2026-11-28 — full packaging gate green: logic ALL PASS, deduction ALL PASS, cold-open 93 checks, night 47 checks, week 138 checks, finale 112 checks, overtime 23 checks. Fresh zip built at `dist/night-shift-itch.zip` (8.2 MB / 8,547,800 bytes, under the 12 MB budget).
- 2026-11-28 — visual smoke: desktop 1280×800 fits without horizontal overflow; mobile 390×780 has no horizontal overflow and fixed touch stamp controls. Desktop ledger/card/stamp controls fit in one viewport.
- 2026-11-28 — uploaded replacement zip to itch project 5466530, enabled browser embed, mobile-friendly flag, fullscreen button, 1024×768 embed. Public page copy and download instructions updated for the docket-ledger redesign.
- 2026-11-28 — public smoke passed: `https://papajams.itch.io/night-shift` is published, Run game appears, hosted iframe boots to the NIGHT SHIFT title/Clock in screen, and hosted `game.js` contains `docketLedger` + `route-copy` implementation.
- 2026-11-28 — playtest-driven hardening round: fixed the premature WRONG verdict and P.S. reveal during the link step; corroborator choice is now recorded and named in the catch explanation. Express route decoys now create real violations that are lawful only when the over-stopped fast row carries a genuinely fast express note; note-blind route solving fails every express-decoy night in deterministic tests. Night three always carries a second witness (story contradiction when the card pool allows, causal receipt otherwise); night five sometimes forges the express vocabulary on a non-express trip. One-stop ordinary trips are legal. Linked catches draw an evidence thread and the night summary states the route proof. `test-deduction` ALL PASS: 2000 seeds × 5 nights, 2632 express decoys, note-blind solves 0, 1101/2000 night-five forged express notes. `test-night`: 51 checks.
- 2026-11-28 — hardening build packaged and uploaded. Full gate green: logic/deduction ALL PASS, cold-open 93 checks, night 52 checks, week 138 checks, finale 112 checks, overtime 23 checks. Zip: 8,549,621 bytes under the 12 MB budget. itch upload `20910627` is browser-enabled; public page copy now explains genuine express exceptions, forged notes, evidence thread, and summary proof. Hosted `game.js` verified to contain `ledger-thread`, `sum-proof`, and `route-copy`; direct embed boots to Clock in.
- 2026-11-28 — negative-space night implemented and verified. Night three now deals a route web that is consistent once the genuine express human is cleared; the machine still hides inside a human line but carries exactly one charge, a wrong-kind origin against its story. Deterministic proof over 2000 seeds × 5 nights: reconciling reader 2000/2000 perfect weeks; night-three route web consistent 2000/2000; story-only evidence 2000/2000; express scent 2000/2000; machine shares a line 2000/2000; note-blind reading accuses the express human 2000/2000; route-only reader catches 8000/10000 and misses night three 2000/2000; scanner misses 10000/10000 machines. Full gate green: logic/deduction ALL PASS, cold-open 93, night 54, week 142, finale 112, overtime 35. Browser verification on the packaged build: real clock-in path boots cleanly, the express HUMAN verdict says the note truly explains it, the origin catch needs no corroboration prompt, the summary reads “The rows agreed; the story did not,” desktop and 390px layouts have no horizontal overflow. Zip: `dist/night-shift-itch.zip`, 8,551,136 bytes.
- 2026-11-29 — negative-space build published to itch project 5466530 as upload `20915886` (the prior hardening upload was replaced). Browser-playable embed enabled and saved; mobile-friendly and fullscreen options remain enabled at 1024×768. Public smoke passed: `https://papajams.itch.io/night-shift` is published, Run game appears, and the hosted iframe boots to the NIGHT SHIFT title/Clock in screen. Hosted `game.js`, `logic.js`, `style.css`, `riddles.js`, and `score.js` match the packaged zip byte-for-byte; hosted `index.html` differs only by itch's injected `htmlgame.js` loader. Negative-space strings verified live, including “Tonight, a clear route is not a cleared filing” and “The rows agreed; the story did not.” Public page copy/download instructions now explicitly mention the night-three contradiction that appears only after the routes agree.
- 2026-11-29 — reviewed generated paper foley published to itch project 5466530 as upload `20924379` (replacing upload `20915886`). Zip `dist/night-shift-itch.zip`: 8,618,164 bytes, sha256 `4c049e7cceaddd4c8ddd62c62ed7c5e4ad296f09288fe65ab77294cd44ec8dde`. Browser-playable embed enabled and saved; mobile-friendly and fullscreen remain enabled at 1024×768. Public page copy now credits the mastered ElevenLabs/fal paper foley and asks sound-on playtesters whether it feels tactile rather than loud or repetitive. Hosted smoke passed: public page published, Run game appears, iframe boots to Clock in; hosted `game.js`, `logic.js`, `score.js`, and `audio/paper-draw.wav` match the packaged bytes exactly; first-gesture AudioContext is `running`; inspecting another filing starts the 0.4s paper buffer through WebAudio with varied playback rate and no HTMLAudio fallback; mute suppresses a row-change paper start and unmute restores it; no window errors or unhandled rejections observed.
