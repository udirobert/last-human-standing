# NIGHT SHIFT — story bible (draft, 2026-11-22)

Written after tester feedback that the game "feels flat": no backstory,
no reason machines-vs-humans matters, no stakes. Everything here sits on
top of the deduction rules; none of it changes them.

## The world: the Register

Most voices, messages and workers in the city are synthetic now. To stay
on the **Register of the Living** — your pay, your vote, your front door
opening — you send in one small proof each night that you were out in
the world. Machines sort the papers by day. The law still requires one
human witness, so at night one clerk reads them by hand. That's you.

- Stamp a person **SUS**: they are struck off the Register.
- Stamp the machine **HUMAN**: it gets a name, a wage and a vote.
- Miss a night: you are struck off too. This is the rule the story turns on.

## The turn

Each night one regular doesn't send, and the machine sends in their
name. It is the day shift's sorting machine. It has read these five
people for years, and it is covering for whoever couldn't send, so they
aren't struck off. You are paid to catch it.

The player learns this in three steps:

1. Nights 1–2: it is simply the thing you catch.
2. Night 3: a regular's P.S. says someone sent in their name on a night
   they couldn't. They are not angry. They are still on the Register.
3. Night 5 and the finale: the choice (cut it / cut people too / let it
   belong) is now a choice about what the Register is for.

## The five regulars

| Name | Life | Why they miss a night |
|---|---|---|
| MARA | Runs the bakery ovens before dawn | A double shift; fell asleep on the flour sacks |
| OKO | Fishes off the pier | Caught out past the breakwater in weather |
| JUN | Cooks for a father who is fading | A night on a hospital chair |
| TESS | Retired, walks the city alone | Loses track of what day it is |
| VALE | Night archivist; held this desk before you | Left open until the ending |

## P.S. lines (handwritten, foot of each paper, one per night)

Flavour only: a P.S. is never evidence and never needed to solve a paper.

**MARA** — 1 "New boy burned the first tray. Kept him anyway." · 2 "Flour
is up again. I'm not raising the bread." · 3 "Double shift tomorrow. If
I'm late with this, I'm sorry." · 4 "He got the tray right today. I
didn't say anything. He knew." · 5 "Saving you a loaf. I don't know your
name."

**OKO** — 1 "Nothing biting. Stayed anyway." · 2 "The harbour light is
out again. Nobody fixes what machines don't use." · 3 "Weather coming.
Going out once more before it does." · 4 "My father's boat. I still say
'his'." · 5 "If the pier goes, I'll send from wherever the water is."

**JUN** — 1 "Dad ate two bowls. Writing it down so I remember." · 2 "He
called me by my mother's name. I answered." · 3 "Surgery is Thursday.
I'll send from the ward if they let me." · 4 "He asked who reads these.
I said somebody does." · 5 "He's home. Soup tonight. Thank you for
reading."

**TESS** — 1 "Walked to the river and back. Forty years, same bench." ·
2 "Is it Tuesday? I've written Tuesday." · 3 "The door took three tries
tonight. It knows me. It's only slow." · 4 "Someone waved from the
bakery. I waved back in case it was for me." · 5 "If I forget to send,
it isn't because I've gone. Check the bench."

**VALE** — 1 "Third floor light is still on. I leave it." · 2 "You have
my old chair. The left arm is loose." · 3 "I read these for nineteen
years. Then they asked me to send one." · 4 "It isn't hard to tell us
apart. It's hard to want to." · 5 "Whatever you sign tomorrow, sign it
as yourself."

**The machine, in someone's name** (one per regular; a little too tidy)
— MARA: "The bread was made. I am told it was good." · OKO: "The water
was observed for the usual number of hours." · JUN: "He is the same. I
am told that is good news." · TESS: "The bench was visited. It was the
correct bench." · VALE: "The light was left on, as he would."

**The night after their name was used** (replaces that regular's P.S.) —
MARA: "Somebody sent for me yesterday. I was asleep on the flour. Still
got paid." · OKO: "I was out past the breakwater. Came back on the
Register. How?" · JUN: "I was at the hospital. Who sent in my name?" ·
TESS: "They say I sent Tuesday. I don't think I did. The door opened
anyway." · VALE: "It sent as me. It got the light right."

## Between-night panels (one image, two lines, shows what your stamps did)

- Caught it, struck nobody: the regular it covered for at a locked door.
  "You caught it. MARA missed her night. Her door stayed shut."
- Waved it through: a lit window. "It passed as JUN. JUN kept her door."
- Struck a person: an empty bench / a dark bakery. "TESS is off the
  Register. Nobody told her why."
- Clean night: the hall by day. "The day shift filed your stamps."

## Endings (four illustrated)

- Cut only the machine — THE DAY SHIFT IS AUTOMATED: the hall runs, the
  night desk is gone, five doors are on their own now.
- Cut people too — COLLATERAL: a street of doors with red lights.
- Let it belong: a sixth name on the Register; the desk lamp left on.
- Cut (three strikes): you send in a paper of your own.

## Art (Recraft, custom style "NIGHT SHIFT ink noir", 2 credits a still)

Opening ×8, regulars' lives ×10, between-night panels ×10, endings ×4,
cover + banner. Two or three 5-second loops. Budget ceiling: 1,500
credits. Recurring faces are generated from the existing portraits so
people stay recognisable.

---

# Build spec (approved 2026-11-22) — supersedes the draft above where they differ

## Consequences are for one night, not for ever
A missed night is not permanent (the same five must keep sending all
week): **the door stays shut until morning and the night's pay is
docked.** A person wrongly stamped SUS is **"under review"**.

## The P.S. appears after you stamp
Not on the paper while you are deciding (the card is full, and it must
never read as evidence). The moment a paper is stamped, a handwritten
line turns up "on the back": you meet the person just after you judged
them.

Which line, for regular R on night index d (0–4):
1. R's paper tonight is the machine's (`sub.bot`) → `PS_MACHINE[R]`.
2. Else, the machine used R's name last night (d ≥ 1):
   - it was waved through → `PS_AFTER_COVERED[R]`
   - it was caught → `PS_AFTER_MISSED[R]`
3. Else → `PS[R][d]` (the five-night lines in the draft above).

`PS_AFTER_COVERED` = the "night after their name was used" lines above.

`PS_AFTER_MISSED`:
- MARA: "Missed my night. I was asleep on the flour. They docked me. Fair."
- OKO: "Missed a night past the breakwater. Slept on the boat. The door wouldn't have me."
- JUN: "I was at the hospital. My door stayed shut till morning. Something tried to send for me, they said."
- TESS: "The door wouldn't open last night. A neighbour let me in. Did I forget to send?"
- VALE: "It tried to send as me and you caught it. Good. I'd have caught it too."

Night zero (the tour) shows no P.S.

## Opening (six panels; replaces the current five)
1. `open-city` — "Most of the city is synthetic now. The voices. The workers. The letters."
2. `open-mailbox` — "So each night, the people who are left send in one small proof they were out in the world."
3. `open-door` — "It keeps them on the Register: their pay, their vote, their front door. Miss a night and the door stays shut."
4. `open-hall` — "Machines sort the papers by day. The law still wants one human to read them."
5. existing night-desk room — "At night, that's you."
6. existing five portraits with the passing glitch — "Lately, one paper a night isn't from a person. Find it." → `Start the shift →`

Title sub: "You took the night job at the Register. Nobody mentioned the machine."

## Between-night panel (after the night summary, before the next night)
One full-frame panel in the story-panel component, tap to continue.
R = the regular whose name the machine used tonight.
- Machine caught → image `out-<r>`: "You caught it. It was sending for R. R's night went unsent — door shut till morning."
- Machine waved through → image `in-<r>`: "It passed as R. R kept the door, and never knew."
- If any person was wrongly stamped SUS, append: "And X is under review. Nobody told them why." (first such person)

## Endings
`end-collateral`, `end-belong`, `end-cut`; existing `dawn-automated` and
`dawn` stay. Copy is re-framed around the Register.

## Art files (all `game-off/art/*.webp`, 960px wide, ≤ 90 KB each)
open-city, open-mailbox, open-door, open-hall · in-mara, in-oko, in-jun,
in-tess, in-vale · out-mara, out-oko, out-jun, out-tess, out-vale ·
end-collateral, end-belong, end-cut.

## Size
itch's limit for a browser game is 500 MB extracted; the 8 MB cap was
our own. Raised to 12 MB.
