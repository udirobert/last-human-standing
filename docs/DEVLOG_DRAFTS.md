# NIGHT SHIFT — devlog drafts for voting month

Post in this order, ~4–5 days apart. Each is written to be postable as-is;
bracketed bits are the only fill-in before publishing. Voice: builder's
notebook, numbers included, no hype words. itch feeds reward process posts —
these double as design documentation.

> **2026-11-15:** rewritten for the rebuilt spine — the day rule-deduction
> is out of the core; the game is "spot the machine on the postmark," the
> opening is a three-beat night zero, and the licensed jazz loops in-game.
> The old drafts (amendment trailer, liar-day session) described deleted
> systems and were retired.

> **2026-11-22:** the tell system was rebuilt again (excuse rule, nightly
> tell classes, new face each night) and the card became paper. Drafts
> below that describe "too clean" / one face all week are stale in those
> details; D0 is the new one to post first.

---

## D0 — "My deduction game was a lookup table" (post first)

> A week before the deadline I asked for a cold review of NIGHT SHIFT and
> got one sentence back that I couldn't argue with: the game is solved
> after the tutorial. The machine's tell was always one of four strings —
> `3ms`, `GATE 0`, zero relays, a receipt before the post — and no human
> ever produced any of them. Twenty-five stamps of looking for a known
> string. Worse, it wore the same face all week, so after the first catch
> you knew who it was.
>
> The fix was one rule: **every human oddity has a reason written on the
> paper. The machine's doesn't.** Now a person can file with zero relays —
> and the clerk's note says "hand-delivered". The machine files the same
> zero with an ordinary note. Then it shifts: night three its postmark is
> ordinary but contradicts the card; night four it repeats a number from
> its own file. And it wears a different colleague every night.
>
> To prove I wasn't fooling myself I wrote three bots and ran 2,000
> seeded weeks. The one that reads the rules catches it every night. The
> one that scans for odd strings — the old winning strategy — is cut
> every single week. So is the one that stamps everything HUMAN.
>
> [screenshot: two paper cards, same RELAYS 0, different notes]

---

## D1 — "Ten strangers deleted my game in ninety seconds" (post any time)

> I ran the opening past ten people who didn't know me. Ten of ten were
> gone before the second screen finished loading. The second page asked
> them to judge a filing as HUMAN or SUS with a memo overlay, an
> instruction bar, a dozen chips and counters — and zero explanation of
> why any of it mattered. One of them said the sentence I now keep above
> my desk: "I have absolutely no idea why I am being asked if someone is
> human or sus."
>
> Here's the embarrassing part: I had already done six rounds of copy
> polish on that screen. Every round made the words better and the churn
> identical. The problem was never the words. It was that the game asked
> for a verdict before it had given a premise, stakes, or a single face
> to care about.
>
> So the opening is three screens now, one thing per screen, all
> skippable. First: five faces and one sentence — one of these filers is
> a machine that wants to be filed as human; only the postmark says
> otherwise. Second: the wrongness itself — a person's postmark and the
> machine's laid side by side, five aligned rows; hers is late, damp,
> routed through the world, its is perfect, and perfect is the tell.
> Third: one filing on your desk, the stamp, the tell, the catch. Then
> — and only then — the week starts asking you to do it five times a
> night, alone, with strikes.
>
> Night zero also forgives: a wrong pick re-asks instead of punishing,
> and waving the machine through costs nothing. The desk teaches before
> it tests. The test suite for that opening is 36 checks long, including
> one that fails if the machine ever speaks before you've caught it —
> prose was leaking the answer on the card faces, and no playtester ever
> told me. Code told me.

---

## D2 — "The postmark is the only testimony" (post ~5 days after D1)

> Every design rule in NIGHT SHIFT comes from one sentence the game says
> to itself: *the postmark is the only testimony.* Everything else on a
> card — the photo, the claim, the clerk's marginal note — is texture,
> drawn from the same pool for every filer, so none of it can hold an
> accusation. Four fields, printed identically for everyone, nothing
> flagged: LATENCY, ORIGIN, RELAYS, RECEIPT. Humans file messy. The
> machine files perfect. The whole skill of the game is noticing that
> *too clean to be a person* is a smell you can learn in one minute.
>
> The rules that fell out of that sentence:
>
> 1. **Stakes are symmetric.** Stamp the machine HUMAN and the mark
>    lands on your counter, not its file. Accuse a person on grounds
>    that don't hold and the hunch is a wrong stamp, struck through.
>    Three wrong stamps, either direction, and the desk cuts you.
> 2. **SUS needs grounds.** The desk asks which field read wrong. Point
>    at a real tell and the catch is yours, circled in red grease
>    pencil. The grounds row looks identical on every case — it can't
>    become a tell itself.
> 3. **The tells shift.** Same face all week, but two obvious tells on
>    night one, one impossible field by night five — while the humans'
>    packets tidy up around it, so by the end you're smelling *relative*
>    cleanliness, not absolute. The machine learns; the wire just keeps
>    score.
> 4. **The machine is lonely, not evil.** It says nothing until you
>    catch it. When it finally speaks, midweek, it's administrative and
>    almost pleading — and the finale asks the question no rule could:
>    you *can* cut it. You can also let it belong.
>
> The verification for all this is code, not vibes: 10,000 seeded deals,
> 300 generated overtime weeks, 2,000 finale seeds, determinism asserted
> everywhere — and a 12-seed finale check that exactly one clause ever
> cuts only the machine, with all three endings reachable. Fair is a
> test that passes, not a claim.

---

## D3 — "One fresh player, pre-registered" (post before the session)

> The audit suites prove the dockets are fair. They can't prove the
> first minute *retains* — and I have the receipts that this is the
> thing that kills: ten of ten strangers churned on the old opening.
> So: one observed fresh-player session on the new one, thinking aloud,
> and I'm writing down what would change my mind before it happens.
>
> **The protocol** (full version in `docs/PLAYTEST.md`): 60 minutes,
> night zero untouched, no hints unless stuck 5+ minutes. I'm watching
> for four things, in order:
>
> 1. **Time to first stamp, and whether they skip.** If they skip past
>    the five faces before the premise lands, the skippable intro is
>    skipping the *point*, not the wait.
> 2. **The beat-2 sentence.** When the two postmarks appear side by
>    side, what do they say? If the word "perfect" or "clean" comes out
>    of their mouth unprompted, the contrast teaches. Anything else
>    means the alignment is decoration.
> 3. **The first catch.** Reason, guess, or "no grounds"? One real tell
>    pointed at with a sentence attached = the whole game just proved
>    itself.
> 4. **Night 1, stakes check.** After training wheels come off: do they
>    hesitate before HUMAN? Do they treat a strike as the desk teaching
>    them, or as noise?
>
> **What changes on what evidence:** confusion at the five faces →
> tighten the premise line (never add elements). Beat 2 read as noise →
> re-check the compare-strip alignment and bold the impossible cell.
> A guessed first catch → the two-tell night zero is too subtle, check
> what actually rendered. "Still don't know what the game is" at night
> 1 → the tray summary line, same day.
>
> Results in the next devlog, whatever they are. If they breeze it,
> I'll say so — a test you can't fail isn't a test.
