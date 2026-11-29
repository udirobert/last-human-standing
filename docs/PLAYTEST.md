# NIGHT SHIFT — fresh-player protocol (60 minutes, one observer)

The single highest-leverage hour left. The audit suites prove fairness;
this proves the thing that killed the last build: **retention of the
first minute.** Run on a local build — never the public page (spoilers).
Record the screen + audio with consent. The 10/10 churn result that
triggered the 3-beat rebuild was found exactly this way.

## What this build must prove

The old opening lost 10/10 strangers: no premise, no stakes, a wall of
12 competing elements. The rebuilt opening (see `SPOT_THE_MACHINE.md`,
"Status") is three beats, one thing per screen: the desk (five faces +
premise) → the postmark (human vs machine, side by side) → the catch
(stamp SUS, circle the tell). This protocol checks whether that bet
paid off — and whether night 1 holds once the training wheels come off.

## Setup (5 min)

- Clean profile (no save, no clerk's record), game open at the title
  screen. Observer shares screen-read duty: silent except for hints
  (below) and time checks.
- Say exactly this: "Play as far as you can. Think aloud — every guess,
  every reread, say it. There are no wrong observations, only data."
- Do NOT explain rules, theme, or structure. Deflect questions with
  "what does the screen tell you?"
- Note whether they skip any intro beat, and *when* — a skip before the
  premise lands is a red flag, not a feature.

## Tasks (40 min)

1. **Night zero, untouched.** No hints at all. Watch for: do they read
   the five faces? Do they say the premise back? At the comparison
   strip, do they name "too clean/perfect" themselves? At the catch,
   do they point at a real tell without guessing?
2. **Nights 1–2, minimal help.** A hint is a question, never an answer
   ("what's different about this postmark?"). Let one strike happen if
   it's earned — the verdict teaching is part of the test.
3. **Stop at 40 min** wherever they are, even mid-night.

## Observer checklist (tick + timestamp, don't interpret live)

- [ ] Title: what did they think the game was *before* clicking?
      (their words: ______)
- [ ] Time to first stamp: ___:___ · first deliberate pause: ___:___
- [ ] Did they skip a beat, and which one? (y/n + which: ______)
- [ ] Beat 2 reaction (verbatim first sentence on seeing the aligned
      strips): ______
- [ ] First catch: named the field with a reason, guessed, or
      "no grounds"? (their words: ______)
- [ ] Night zero grace noticed? (wrong field re-asks — do they treat it
      as a bug or as teaching?) (their words: ______)
- [ ] First wrong stamp on nights 1+ (if any): did they see the strike
      coming, and did the verdict line name the miss in words they
      repeated? (their words: ______)
- [ ] SUS on a human with failed grounds — struck through, no points:
      did the symmetric-stakes rule land? (y/n/their words: ______)
- [ ] Did any moment read as *physical* without being explained
      (the stamp bite, the grease circle, the CUT)? Quote it: ______
- [ ] Any point where they reached for a missing button or re-read the
      same line 2+ times? (screen + time: ______)

## Debrief (10 min, exact questions)

1. "In your own words — what is this game, and what's your job in it?"
   (This is the churn question. The old build failed it 10/10.)
2. "How do you tell a machine's filing from a person's?" (They should
   say some version of *a person's oddity is explained on the paper; the
   machine's isn't* — and, after night 3, *or it contradicts the story*.)
3. "Was there a strike that felt unfair? Which filing, and why?"
4. "What do you think happens if you stamp the machine HUMAN?" (stakes
   comprehension — the answer should include a cost to *you*.)
5. "What would you tell a friend this game is?"
6. "Who are the five people filing papers — tell me about one of them."
   (Register pass test: if they're still just names, the P.S. lines
   aren't landing.)
7. "What happened to someone you stamped SUS by mistake?" (They should
   say *under review* / locked out — the consequence, not just a strike.)
8. "Did anything between nights change how you stamped the next one?"
   (The consequence panel's job — "no" means it's wallpaper.)
9. "Did the machine's own papers ever feel like they were *written* by
   something trying to be a person?" (PS_MACHINE too-tidy lines.)

## Docket-ledger public-build questions (ask every new playtester)

1. "In your own words, what does the same-line route law mean?" They
   should say some version of *on the exact same line, more stops must
   take longer*. If they cannot, the night-one memo is not teaching.
2. "When you caught the machine, which other filing did you use as proof,
   and why that one?" This is the core relational-deduction test. They
   should name a corroborating row, not just a suspicious field.
3. "Did citing the corroborating row feel like deduction or extra
   friction?" A little ceremony is fine; confusion about which row or why
   the wrong row failed is not.
4. "Were you comparing rows before accusing, or still scanning each card
   for one odd line?" The redesign fails if the honest answer is still
   isolated scanning.
5. "On night three, what did you do once the routes stopped accusing
   anyone?" The desired read is negative-space deduction: clear the
   express scent, notice the route web agrees, then open the papers and
   reconcile SENT FROM with the story. If they say they were stuck or
   simply guessed, the memo/nudge is not teaching the shift.
6. "Did the excused human oddities feel fair?" They should distinguish
   *odd but explained* from *locally plausible but impossible beside the
   other rows*. If they met an express route, ask: "Why was the fast
   over-stopped human legal?" They should mention the note fitting the
   numbers, not merely the presence of a note.
7. "On night four, what did you do once the routes agreed?" They should
   say they opened the machine's file and matched tonight's repeated travel
   time across nights. If the file felt like decoration or they solved the
   night without it, the file-only inversion has failed.
8. "Did you ever distrust a clerk's note?" On night five the express words
   must be read against the whole postmark: express filings do not queue.
   They should be able to say why the queued receipt voids the excuse and
   why the route contradiction returns once it is discounted.
9. "Which same-line row did you cite, and why?" Watch especially for the
   lawful express shadow. Citing it should feel like a fair mistake because
   the note clears that row; it must not feel arbitrary.
10. "Could you read and use the ledger on your screen?" Note device and
   window size. Mobile scroll is acceptable; hidden stamp controls or
   horizontal overflow are not.
11. "Did the night-summary proof make the catch clearer or more
   satisfying?" It should let them repeat the deduction in one sentence.
12. "Did clearing the tray after the catch feel sharp, or too short?"
   Elimination is intentional once the only machine is proven; watch for
   lost closure rather than lost difficulty.

## Red flags → fixes (decide within 24h, patch before freeze)

| Signal | Fix |
|---|---|
| Confusion at beat 1 ("why five faces?") | Premise line isn't landing — tighten `stageCold` copy, don't add elements |
| Beat 2 reads as noise, not contrast | Alignment/labels — check `coldBeatCompareHTML` row order; maybe bold the impossible cell |
| First catch is a guess | The 2-tell night zero is too subtle — check the strip renders the seeded tells |
| "Still don't know what the game is" at night 1 | The premise didn't survive night zero — re-check the tray summary line |
| Strikes feel random | Verdict line isn't naming the field — tighten `auditSummary` copy |
| Night three ends in a guess or a stall | The negative-space shift isn't taught — first check whether the player cleared the express scent, then whether the memo/nudge made them reopen the paper |
| Night four is solved without the file | The repeat is leaking into route evidence or the file opens itself — restore the file-only invariant |
| Night five feels like decoration rather than a new act | Check whether accepting the express note would truly clear the route, and whether the queued receipt is visible/explained |
| "The music is weird" / hum complaint | `initAmbient` mix — drone must stay under attention; owner ear-check first |
| Skips everything before the first stamp | Skippable is working, but check they still got premise → catch (test says they must) |
| Can't name a regular or what a stamp costs a person | The Register layer isn't landing — check P.S. visibility (dwell/typography) before adding more story |
| Between-night panel skipped instantly every time | Panel isn't earning its slot — check the caption names the person and the consequence, not the mechanic |

## Reporting

Write it up in `GAME_OFF_2026.md`'s status log within 48h, whatever
happened. Include: time to first stamp, verbatim beat-2 reaction, the
catch-with-reason verdict, and exactly what changed (commit hash) or
why nothing did. A test you can't fail isn't one.
