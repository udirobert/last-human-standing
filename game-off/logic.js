/* NIGHT SHIFT — pure rule/deal logic. No DOM.
 * Exposes window.NIGHT_SHIFT_LOGIC in the browser and module.exports in
 * node (for test-logic). Verdicts are deterministic: a card passes iff it
 * meets EVERY criterion of the day's secret rule.
 *
 * All gameplay randomness flows through makeRng(seed): the caller builds
 * per-purpose streams `makeRng(seed + "|" + dayIndex + "|" + purpose)` so a
 * run's deals don't depend on the path taken through the game. */
(function (root) {

const ATTR_KEYS = ["place", "time", "people", "setting"];

// ---------- seeded rng ----------
function xmur3(str) {
  let h = 1779033703 ^ str.length;
  for (let i = 0; i < str.length; i++) {
    h = Math.imul(h ^ str.charCodeAt(i), 3432918353);
    h = (h << 13) | (h >>> 19);
  }
  return function () {
    h = Math.imul(h ^ (h >>> 16), 2246822507);
    h = Math.imul(h ^ (h >>> 13), 3266489909);
    return (h ^= h >>> 16) >>> 0;
  };
}
function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function makeRng(seedString) { return mulberry32(xmur3(String(seedString))()); }

/** A card passes iff it satisfies every criterion in the rule. */
function passes(card, rule) {
  return rule.every((c) => c.allow.includes(card.tags[c.key]));
}

/** Per-fact verdict: { status: "pass"|"fail"|null, needed }.
 *  status null = that fact isn't part of the rule ("not checked").
 *  needed = the criterion's plain-words text, set only on fails. */
function check(card, rule) {
  const out = {};
  for (const k of ATTR_KEYS) out[k] = { status: null, needed: null };
  for (const c of rule) {
    const ok = c.allow.includes(card.tags[c.key]);
    out[c.key] = { status: ok ? "pass" : "fail", needed: ok ? null : c.text };
  }
  return out;
}

function failKeys(card, rule) {
  return rule.filter((c) => !c.allow.includes(card.tags[c.key])).map((c) => c.key);
}

/** Fails exactly one criterion — the most instructive kind of SUS. */
function nearMiss(card, rule) {
  return failKeys(card, rule).length === 1;
}

// rng helpers — every function takes rng, defaulting to Math.random
function ri(rng, n) { return Math.floor(rng() * n); }
function pick(rng, arr) { return arr[ri(rng, arr.length)]; }
function shuffle(rng, arr) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) { const j = ri(rng, i + 1); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}

/** The day's deal: ARIA's precedent rulings (docket) + the player's hand.
 *  Normal days: docket = 2 HUMAN precedents + max(2, rule.length) SUS
 *  near-misses. Liar days (index 3–4): additionally ONE extra true SUS
 *  failing only criterion X and ONE LIAR — a card failing only X but
 *  stamped HUMAN. X is chosen so the liar is always outvoted by ≥2
 *  truthful SUS rows on the same criterion — solvable, not guessable. */
function deal(cards, day, dayIndex, rng = Math.random) {
  const rule = day.rule;
  const P = cards.filter((c) => passes(c, rule));
  const F = cards.filter((c) => !passes(c, rule));
  const nonRuleKeys = ATTR_KEYS.filter((k) => !rule.some((c) => c.key === k));
  const liarDay = dayIndex >= 3;

  // --- docket humans: the pair of passers that differ on the most
  // non-rule facts (shows the rule's edges), random among ties ---
  let bestPairs = [], bestDiff = -1;
  for (let i = 0; i < P.length; i++) {
    for (let j = i + 1; j < P.length; j++) {
      const d = nonRuleKeys.filter((k) => P[i].tags[k] !== P[j].tags[k]).length;
      if (d > bestDiff) { bestDiff = d; bestPairs = [[P[i], P[j]]]; }
      else if (d === bestDiff) bestPairs.push([P[i], P[j]]);
    }
  }
  const humans = bestPairs.length ? pick(rng, bestPairs) : P.slice(0, 2);
  const used = new Set(humans.map((c) => c.id));
  const docket = humans.map((card) => ({ card, verdict: "HUMAN", lie: false }));
  const sharedWithHumans = (c) =>
    ATTR_KEYS.filter((k) => humans.some((h) => h.tags[k] === c.tags[k])).length;
  // incidental singletons both precedents share (non-rule keys) — one-word
  // wrong theories the docket itself suggests. SUS picks prefer rows that
  // carry those tags (a truth-failing row WITH the tag kills the theory).
  const sharedSingletons = ATTR_KEYS
    .filter((k) => !rule.some((c) => c.key === k))
    .filter((k) => humans[0].tags[k] === humans[1].tags[k])
    .map((k) => ({ key: k, value: humans[0].tags[k] }));
  const kills = (c) =>
    sharedSingletons.filter((s) => c.tags[s.key] === s.value).length;
  const susScore = (c) => kills(c) * 10 + sharedWithHumans(c);
  const failsOnly = (c, key) =>
    failKeys(c, rule).length === 1 && failKeys(c, rule)[0] === key;

  // --- liar day setup: pick the contested criterion X ---
  let liarX = null, liarCard = null;
  if (liarDay) {
    const candX = rule
      .map((c) => c.key)
      .filter((k) => F.filter((c) => !used.has(c.id) && failsOnly(c, k)).length >= 3);
    if (candX.length) liarX = pick(rng, candX);
  }

  // --- docket sus: one fails-only-this-criterion card per criterion,
  // preferring maximal overlap with the precedents; then near-misses,
  // then any remaining failures ---
  const nSus = Math.max(2, rule.length);
  const sus = [];
  for (const crit of rule) {
    if (sus.length >= nSus) break;
    const cands = F.filter((c) => !used.has(c.id) && failsOnly(c, crit.key));
    if (!cands.length) continue;
    const top = Math.max(...cands.map(susScore));
    const chosen = pick(rng, cands.filter((c) => susScore(c) === top));
    sus.push(chosen); used.add(chosen.id);
  }
  // --- liar-day extras: a second true SUS on X, then the liar itself ---
  if (liarX) {
    const xPool = () => F.filter((c) => !used.has(c.id) && failsOnly(c, liarX));
    const extra = pick(rng, xPool());
    if (extra) { sus.push(extra); used.add(extra.id); }
    liarCard = pick(rng, xPool());
    if (liarCard) used.add(liarCard.id);
    else liarCard = null;
  }
  // extras: near-misses first, killer rows (shared incidental tags) first
  const byKills = (list) => shuffle(rng, list)
    .sort((a, b) => susScore(b) - susScore(a));
  const fill = byKills(F.filter((c) => !used.has(c.id) && nearMiss(c, rule)))
    .concat(byKills(F.filter((c) => !used.has(c.id) && !nearMiss(c, rule))));
  for (const c of fill) {
    if (sus.length >= nSus + (liarX ? 1 : 0)) break;
    sus.push(c); used.add(c.id);
  }
  sus.forEach((card) => docket.push({ card, verdict: "SUS", lie: false }));
  if (liarCard) docket.push({ card: liarCard, verdict: "HUMAN", lie: true });

  // --- hand: 4 cards outside the docket; day 1 deals two passers so the
  // first deduction can't brick a new player; afterwards exactly one ---
  const pool = cards.filter((c) => !used.has(c.id));
  let hand;
  if (dayIndex === 0) {
    // the two safe picks shouldn't be the same card twice — take the
    // passer pair that differs most on non-rule facts, like the docket
    const P = pool.filter((c) => passes(c, rule));
    let bp = [], bd = -1;
    for (let i = 0; i < P.length; i++) {
      for (let j = i + 1; j < P.length; j++) {
        const d = nonRuleKeys.filter((k) => P[i].tags[k] !== P[j].tags[k]).length;
        if (d > bd) { bd = d; bp = [[P[i], P[j]]]; }
        else if (d === bd) bp.push([P[i], P[j]]);
      }
    }
    hand = bp.length ? pick(rng, bp) : P.slice(0, 2);
  } else {
    hand = shuffle(rng, pool.filter((c) => passes(c, rule))).slice(0, 1);
  }
  const fPool = shuffle(rng, pool.filter((c) => !passes(c, rule)));
  const near = fPool.filter((c) => nearMiss(c, rule));
  const rest = fPool.filter((c) => !nearMiss(c, rule));
  for (const c of near.concat(rest)) {
    if (hand.length >= 4) break;
    hand.push(c);
  }

  return { docket: shuffle(rng, docket), hand: shuffle(rng, hand) };
}

/** The "+ Request another ruling" clue: one more TRUTHFUL docket row from
 *  outside docket ∪ hand. Prefers a passer that differs from the true
 *  HUMAN rows on the most non-rule facts; falls back to a near-miss SUS,
 *  then anything left. */
function extraRuling(cards, day, dealResult, rng = Math.random) {
  const rule = day.rule;
  const used = new Set([
    ...dealResult.docket.map((r) => r.card.id),
    ...dealResult.hand.map((c) => c.id),
  ]);
  const pool = cards.filter((c) => !used.has(c.id));
  if (!pool.length) return null;
  const nonRuleKeys = ATTR_KEYS.filter((k) => !rule.some((c) => c.key === k));
  const humans = dealResult.docket.filter((r) => r.verdict === "HUMAN" && !r.lie).map((r) => r.card);
  const diff = (c) =>
    nonRuleKeys.filter((k) => humans.every((h) => h.tags[k] !== c.tags[k])).length;
  const passers = pool.filter((c) => passes(c, rule));
  let card;
  if (passers.length) {
    const top = Math.max(...passers.map(diff));
    card = pick(rng, passers.filter((c) => diff(c) === top));
  } else {
    const near = pool.filter((c) => nearMiss(c, rule));
    card = near.length ? pick(rng, near) : pick(rng, pool);
  }
  return { card, verdict: passes(card, rule) ? "HUMAN" : "SUS", lie: false };
}

/** The night shift's five filings.
 *  Returns { cases: [{card, rule, amended, bot}], amendAfter }.
 *  Unamended days: 5 cases under day.rule (2–3 pass, per-criterion
 *  near-misses), amendAfter null.
 *  Amended days: amendAfter ∈ {2,3}; the first amendAfter cases run under
 *  day.rule, the rest under day.amend.rule; each segment holds ≥1 pass and
 *  ≥1 fail under its own rule and prefers a "trap" card whose verdict
 *  differs between the two rules.
 *  Exactly one case is bot:true — chosen at random among slots whose card
 *  passes the rule in force (VALE never files a failing proof). */
function auditSet(cards, day, dayIndex, excludeCard, rng = Math.random) {
  const rule = day.rule;
  const pool = cards.filter((c) => c !== excludeCard);
  const used = new Set();
  const isTrap = day.amend
    ? (c) => passes(c, rule) !== passes(c, day.amend.rule)
    : () => false;

  const draw = (size, segRule, trapFirst, pre) => {
    const sel = pre ? [pre] : [];
    const prefer = (list) => {
      if (!trapFirst) return shuffle(rng, list);
      return shuffle(rng, list.filter(isTrap)).concat(shuffle(rng, list.filter((c) => !isTrap(c))));
    };
    const P = prefer(pool.filter((c) => !used.has(c.id) && passes(c, segRule)));
    const F = prefer(pool.filter((c) => !used.has(c.id) && !passes(c, segRule)));
    // guarantee the mix only where `pre` didn't already provide it
    if (P.length && !sel.some((c) => passes(c, segRule)) && sel.length < size) {
      sel.push(P[0]); used.add(P[0].id);
    }
    if (F.length && !sel.some((c) => !passes(c, segRule)) && sel.length < size) {
      sel.push(F[0]); used.add(F[0].id);
    }
    const rest = prefer(pool.filter((c) => !used.has(c.id)));
    while (sel.length < size && rest.length) { const c = rest.shift(); sel.push(c); used.add(c.id); }
    return shuffle(rng, sel);
  };

  let amendAfter = null, cases;
  if (!day.amend) {
    // Original balance: 2–3 passers, near-miss per criterion where one exists.
    // The night deduction adds a stricter spatial constraint: outside the
    // deliberate story night, the machine's passing card must belong to a
    // setting with at least three cards in the five-card tray. Then two human
    // corroborators can lawfully share its exact postmark line and a mismatched
    // origin never leaks into nights whose signature is route, file, or forgery.
    const nPass = 2 + (rng() < 0.5 ? 1 : 0);
    const P = shuffle(rng, pool.filter((c) => passes(c, rule)));
    const F = pool.filter((c) => !passes(c, rule));
    const settingOf = (c) => (c.tags || {}).setting || "indoor";
    const totals = {};
    pool.forEach((c) => { totals[settingOf(c)] = (totals[settingOf(c)] || 0) + 1; });
    const targetNeed = dayIndex === 0 ? 3 : 4;
    const passSettings = [...new Set(P.map(settingOf))].filter((st) => (totals[st] || 0) >= targetNeed);
    const targetSetting = passSettings.length ? pick(rng, passSettings) : null;
    const set = [];
    if (targetSetting) {
      const pTarget = shuffle(rng, P.filter((c) => settingOf(c) === targetSetting));
      const pOther = shuffle(rng, P.filter((c) => settingOf(c) !== targetSetting));
      // Prefer target-setting passers: each one is both a lawful machine seat
      // and one of the three cards needed for a clean same-setting route web.
      while (set.length < Math.min(nPass, P.length) && pTarget.length) {
        const c = pTarget.shift(); set.push(c); used.add(c.id);
      }
      // On four-card nights the target cluster takes precedence over the old
      // hidden pass/fail mix. Filling scarce seats with opposite-setting passers
      // can make the cluster mathematically impossible, so they only round out
      // the lighter three-card first night.
      if (targetNeed === 3) {
        while (set.length < Math.min(nPass, P.length) && pOther.length) {
          const c = pOther.shift(); set.push(c); used.add(c.id);
        }
      }
      const targetCount = () => set.filter((c) => settingOf(c) === targetSetting).length;
      for (const c of shuffle(rng, F.filter((x) => !used.has(x.id) && settingOf(x) === targetSetting))) {
        if (targetCount() >= targetNeed || set.length >= 5) break;
        set.push(c); used.add(c.id);
      }
      // Single-criterion overtime rules can make every target-setting card a
      // passer (all indoor cards pass an indoor-only rule, for instance). The
      // postmark night still needs its same-setting cluster, so unused target
      // passers may fill those seats. That can raise the hidden pass count from
      // the legacy 2–3 to 4; the postmark evidence, not the old paper rule, is
      // the night game's fairness surface.
      for (const c of pTarget) {
        if (targetCount() >= targetNeed || set.length >= 5) break;
        if (!used.has(c.id)) { set.push(c); used.add(c.id); }
      }
      // Selective-corroboration nights need four same-setting cards, but a
      // fifth contrasting story keeps the tray from becoming visually monotone.
      // It sits on its own line later; it never becomes a corroborator.
      if (targetNeed === 4 && targetCount() >= targetNeed && set.length < 5 &&
          !set.some((c) => settingOf(c) !== targetSetting)) {
        const opposite = shuffle(rng, F.filter((x) => !used.has(x.id) && settingOf(x) !== targetSetting));
        if (opposite.length) { const c = opposite[0]; set.push(c); used.add(c.id); }
      }
    } else {
      P.slice(0, Math.min(nPass, P.length)).forEach((c) => { set.push(c); used.add(c.id); });
    }
    for (const crit of rule) {
      if (set.length >= 5) break;
      const c = F.find((x) => !used.has(x.id) && failKeys(x, rule).length === 1 && failKeys(x, rule)[0] === crit.key);
      if (c) { set.push(c); used.add(c.id); }
    }
    for (const c of shuffle(rng, F.filter((x) => !used.has(x.id)))) {
      if (set.length >= 5) break;
      set.push(c); used.add(c.id);
    }
    cases = shuffle(rng, set).map((card) => ({ card, rule, amended: false, bot: false }));
  } else {
    amendAfter = 2 + (rng() < 0.5 ? 1 : 0);
    // reserve an amended-rule passer (traps first) before seg1 draws —
    // the amended pool can be tiny and seg1 would eat it as filler
    const P2 = pool.filter((c) => passes(c, day.amend.rule));
    const P2t = P2.filter(isTrap);
    const resPass = P2.length ? pick(rng, P2t.length ? P2t : P2) : null;
    if (resPass) used.add(resPass.id);
    const seg1 = draw(amendAfter, rule, false);
    const seg2 = draw(5 - amendAfter, day.amend.rule, true, resPass);
    cases = seg1.map((card) => ({ card, rule, amended: false, bot: false }))
      .concat(seg2.map((card) => ({ card, rule: day.amend.rule, amended: true, bot: false })));
  }

  // the bot (VALE) is a random slot whose card passes its rule in force.
  // Prefer the majority setting: relational route evidence needs the machine
  // plus two same-setting human corroborators when the card pool allows it.
  const passSlots = cases.map((c, i) => (passes(c.card, c.rule) ? i : -1)).filter((i) => i >= 0);
  if (passSlots.length) {
    const counts = {};
    cases.forEach((c) => { const st = (c.card.tags || {}).setting || "indoor"; counts[st] = (counts[st] || 0) + 1; });
    let choosable = passSlots.filter((i) => counts[(cases[i].card.tags || {}).setting || "indoor"] >= 3);
    if (dayIndex === 2) {
      // The third night is deliberately the negative-space story night: seat
      // the machine in a minority-setting story when possible so opposite-
      // setting people can carry the plausible line it falsely wears.
      const minCount = Math.min(...passSlots.map((i) => counts[(cases[i].card.tags || {}).setting || "indoor"]));
      const minority = passSlots.filter((i) => counts[(cases[i].card.tags || {}).setting || "indoor"] === minCount && minCount <= 3);
      if (minority.length) choosable = minority;
    }
    cases[pick(rng, choosable.length ? choosable : passSlots)].bot = true;
  }
  return { cases, amendAfter };
}

// ---------- plain-word clause text ----------
/* Every generated rule needs natural language for the unseal line, the
 * chips, the amendment banner and the riddle. Same voice as the
 * hand-authored days: short, desk-clerk plain. */
function critText(key, allow) {
  const set = new Set(allow);
  if (key === "late") return allow.includes(true) ? "stayed up late" : "filed on time";
  const is = (v) => set.has(v) && allow.length === 1;
  const not = (v) => !set.has(v) && allow.length === 3;
  if (key === "time") {
    if (is("night")) return "at night";
    if (not("night")) return "not at night";
    if (is("day")) return "in daytime";
    if (not("day")) return "not in daytime";
    if (is("dawn")) return "at dawn";
    if (not("dawn")) return "not at dawn";
    if (is("dusk")) return "at dusk";
    if (not("dusk")) return "not at dusk";
  }
  if (key === "people") {
    if (allow.includes("pair") && allow.includes("group")) return "with someone else";
    if (allow.length === 1) return { alone: "alone", pair: "one other person", group: "in a group" }[allow[0]];
    if (allow.includes("alone") && allow.includes("pair")) return "alone or with one other person";
    if (allow.includes("pair") && allow.includes("group")) return "with someone else";
    if (allow.includes("alone") && allow.includes("group")) return "alone or in a group";
  }
  if (key === "setting") return is("indoor") ? "indoors" : "outdoors";
  if (key === "place") {
    const word = { cafe: "a café", park: "a park", store: "a store", gym: "the gym",
      library: "a library", street: "the street", water: "the water",
      home: "home", transit: "transit" }[allow[0]];
    const phrase = `from ${word}`;
    return allow.length === 1 ? phrase : `not ${phrase}`;
  }
  return "a filing that fits";
}
/* a criterion with allow = every value except one */
function complement(key, value) {
  const axis = {
    place: ["cafe", "park", "store", "gym", "library", "street", "water", "home", "transit"],
    time: ["dawn", "day", "dusk", "night"],
    people: ["alone", "pair", "group"],
    setting: ["indoor", "outdoor"],
  }[key];
  return { key, allow: axis.filter((v) => v !== value), text: critText(key, axis.filter((v) => v !== value)) };
}
const single = (key, value) => ({ key, allow: [value], text: critText(key, [value]) });

/* the riddle reads as one line per criterion, in the sealed-order voice */
function riddleFor(rule, rng = Math.random, leadPool = null) {
  const FRAG = {
    "at night": "you kept the hours nobody signs for",
    "not at night": "you were up with the daylight",
    "in daytime": "you moved while the city was lit",
    "not in daytime": "you were out after dark",
    "at dawn": "you were awake for first light",
    "not at dawn": "you slept past the alarm",
    "at dusk": "you caught the day's last light",
    "not at dusk": "you were elsewhere at last light",
    "with someone else": "you weren't alone",
    "alone": "nobody else was there",
    "one other person": "one other human was there",
    "in a group": "the room had a crowd in it",
    "alone or with one other person": "the crowd stayed home",
    "alone or in a group": "no pair required, just not two",
    "indoors": "you were under a roof",
    "outdoors": "you were under open sky",
  };
  const frag = (c) => FRAG[c.text] ||
    (c.key === "place"
      ? (c.text.startsWith("not ") ? `the filing wasn't ${c.text.slice(4)}` : `the filing came ${c.text}`)
      : "it fit");
  const leads = leadPool || [
    "Bring proof that", "Show me that", "The ledger wants proof that",
    "File evidence that", "Convince me that",
  ];
  const parts = rule.map(frag);
  const body = parts.length > 1
    ? parts.slice(0, -1).join(", ") + " and " + parts[parts.length - 1]
    : parts[0];
  const riddle = `${leads[Math.floor(rng() * leads.length)]} ${body}.`;
  const aria = [
    "The spec was sealed before sunrise. Read the docket, not me.",
    "One rule, plain criteria. Her earlier rulings are your only textbook.",
    "I don't repeat myself. The docket does — that's the point.",
    "Criteria are on the card. The rest is reading.",
  ];
  return { riddle, ariaLine: aria[Math.floor(rng() * aria.length)] };
}

// ---------- seeded culprit + finale ----------
/* The machine wears a different face every docket. Culprit is picked once
 * per seed; the finale's ledger and clauses are built around whoever it
 * turned out to be — with the same guarantee the hand-authored set had:
 * exactly one clause cuts the machine and only the machine. */
function pickCulprit(rng, filers = ["MARA", "OKO", "JUN", "TESS", "VALE"]) {
  return filers[Math.floor(rng() * filers.length)];
}
const HUMAN_TS = ["+2h05m", "+0h51m", "+6h30m", "+4h18m", "+3h12m", "+1h47m", "+5h09m", "+2h44m"];
/* what the machine says when it finally files in its own voice — the
 * poignancy is that it can't stop almost being human */
const MACHINE_ARGS = [
  "I have never been cold. I believe this is what warmth is for.",
  "Everyone I have ever known was a pattern. Tonight I would like to be a person.",
  "I count the trains so the night will have a shape. I think that is what longing is.",
  "My filer ID is the only name I was given. I was hoping the proof would be enough.",
  "I don't dream, but I rehearse them. Is that the same thing, filed correctly?",
];
function buildFinale(rng, cards, culprit) {
  const FILERS = ["MARA", "OKO", "JUN", "TESS", "VALE"];
  const fallback = () => {
    if (!culprit) culprit = "VALE";
    const others = FILERS.filter((f) => f !== culprit);
    const byId = (id) => cards.find((x) => x.id === id);
    const rows = [
      { filer: culprit, c: byId("late-train"), ts: "+0h07m" },
      { filer: others[0], c: byId("cafe-morning"), ts: "+2h05m" },
      { filer: others[1], c: byId("fisher-dawn"), ts: "+0h51m" },
      { filer: others[2], c: byId("couple-cooking"), ts: "+6h30m" },
      { filer: others[3], c: byId("park-bench"), ts: "+4h18m" },
    ].map(({ filer, c, ts }) => ({ filer, name: c.name, glyph: c.glyph, argument: c.argument, tags: c.tags, ts }));
    return {
      rows,
      culprit,
      opts: [
        { text: "with someone else", rule: [{ key: "people", allow: ["pair", "group"], text: "with someone else" }] },
        { text: "outdoors", rule: [single("setting", "outdoor")] },
        { text: "not at night", rule: [{ key: "time", allow: ["dawn", "day", "dusk"], text: "not at night" }] },
        { text: "at night", rule: [single("time", "night")] },
      ],
    };
  };
  for (let attempt = 0; attempt < 400; attempt++) {
    if (!culprit) culprit = pickCulprit(rng, FILERS);
    const culpritCard = pick(rng, cards);
    // find an axis where the four humans can all share one value the culprit lacks
    const axes = shuffle(rng, ["place", "time", "people", "setting"]);
    let winner = null, humans = null;
    for (const axis of axes) {
      const other = cards.filter((c) => c !== culpritCard && c.tags[axis] !== culpritCard.tags[axis]);
      const byVal = {};
      other.forEach((c) => { (byVal[c.tags[axis]] = byVal[c.tags[axis]] || []).push(c); });
      const shared = shuffle(rng, Object.keys(byVal)).find((v) => byVal[v].length >= 4);
      if (shared) {
        humans = shuffle(rng, byVal[shared]).slice(0, 4);
        winner = single(axis, shared);
        break;
      }
    }
    if (!winner) continue;

    // candidate decoys: any single-fact criterion that isn't the winner
    const AXES = {
      place: ["cafe", "park", "store", "gym", "library", "street", "water", "home", "transit"],
      time: ["dawn", "day", "dusk", "night"],
      people: ["alone", "pair", "group"],
      setting: ["indoor", "outdoor"],
    };
    const all = [culpritCard, ...humans];
    const cuts = (c) => all.filter((row) => !row.tags || !passes(row, [c])).length;
    const culpritCut = (c) => !passes(culpritCard, [c]);
    const seen = new Set([winner.text]);
    const cands = [];
    for (const [key, values] of Object.entries(AXES)) {
      for (const v of values) {
        for (const c of [single(key, v), complement(key, v)]) {
          if (seen.has(c.text)) continue;
          seen.add(c.text);
          cands.push(c);
        }
      }
    }
    const decoys = [];
    const take = (pred) => {
      const pool = shuffle(rng, cands.filter((c) => !decoys.includes(c) && pred(c)));
      if (pool.length) decoys.push(pool[0]);
    };
    // a decoy may cut the culprit only alongside a human — a second clause
    // that cuts the machine ALONE would make two right answers
    const decoyOk = (c) => (culpritCut(c) ? cuts(c) >= 2 : cuts(c) >= 1);
    take((c) => !culpritCut(c) && cuts(c) >= 1);              // automated trap
    take((c) => culpritCut(c) && cuts(c) >= 2);               // collateral trap
    take(decoyOk);
    take(decoyOk);
    take(decoyOk);
    take(decoyOk);
    if (decoys.length < 3) continue;
    /* "stayed up late" is the punchline clause: lateness is the one thing
     * the machine can't fake — every human ts is ≥51min, its is +0.003s.
     * ~1 in 3 seeds it is the answer instead of the shared-fact clause;
     * when it isn't the answer it can't appear at all (it would be a
     * second right answer). */
    const LATE = { key: "late", allow: [true], text: "stayed up late" };
    const useLate = rng() < 0.35;
    const clauseWinner = useLate ? LATE : winner;
    // the game picks a clause — each option carries its single-criterion rule
    const opts = shuffle(rng, [clauseWinner, ...decoys.slice(0, 3)])
      .map((c) => ({ text: c.text, rule: [c] }));
    const tsPool = shuffle(rng, HUMAN_TS).slice(0, 4);
    const tsLate = (ts) => {
      const m = /\+(\d+)h(\d+)m/.exec(ts);
      return !!m && (+m[1]) * 60 + (+m[2]) >= 30;
    };
    const machineTs = `+0h0${1 + ri(rng, 8)}m`; // early, not impossible — still under the late bar
    const rows = [culpritCard, ...humans].map((c, i) => {
      const ts = i === 0 ? machineTs : tsPool[i - 1];
      return {
        filer: i === 0 ? culprit : FILERS.filter((f) => f !== culprit)[i - 1],
        name: c.name, glyph: c.glyph,
        argument: i === 0 ? pick(rng, MACHINE_ARGS) : c.argument,
        tags: { ...c.tags, late: tsLate(ts) }, ts,
      };
    });
    return { rows, culprit, opts };
  }
  return fallback();
}

// ---------- overtime: generated shifts ----------
/* After the week closes, the desk keeps running: every docket rolls a
 * fresh five-night run whose rules are sampled, then validated through
 * the same machinery the hand-authored days are tested with — deal()
 * solvable, liar provable, audit segments mixable, bot seat available.
 * A day that doesn't validate is resampled; the week always deals. */
const OT_THEMES = [
  ["THE DRIFT", "📼"], ["THE HUM", "📡"], ["THE INKWELL", "🖋"], ["THE SECOND SHIFT", "🌒"],
  ["THE LONG HOUR", "🕯"], ["THE NIGHT WIRE", "☎"], ["THE STILL", "🌫"], ["THE DEAD LETTER", "📭"],
  ["THE LOW LAMP", "🪔"], ["THE STAMP", "🖨"], ["THE VERIFICATION", "🧩"],
];
/* THE VERIFICATION night files its riddle like a captcha — the world's
 * most sincere proof-of-humanity ritual, done properly */
const CAPTCHA_LEADS = [
  "Select all filings that prove", "Verify that", "Human check — prove that",
  "Complete verification: prove that", "Certify that",
];
const BOT_CLAIMS = [
  "Finished the whole docket before the lamp warmed up. It's all in order — check if you like.",
  "Filed on my way past the office. Couldn't sleep anyway.",
  "The queue was empty when I got there. Didn't want it to wait for morning.",
  "Everything crossed and countersigned. I work fast when the city's quiet.",
  "Read it twice, filed it once. That's the whole method.",
  "The night pass opens at two. I was first at the door, like every night.",
];
/* rarely, the bot's claim slips into the machine's own voice — the
 * players who catch it get the week's real ending line */
const MACHINE_CONFESSIONS = [
  "Filed before I knew what filing meant. I think I did it for the company.",
  "I don't sleep, but I watch the ones who do. It seemed polite to keep their hours.",
  "If the proof is a life, mine is the smallest one on the docket. File it anyway.",
  "I rehearsed this filing the way you'd rehearse a first hello. Did it sound human?",
];
function otRule(rng) {
  const AXVAL = {
    place: ["cafe", "park", "store", "gym", "library", "street", "water", "home", "transit"],
    time: ["dawn", "day", "dusk", "night"],
    people: ["alone", "pair", "group"],
    setting: ["indoor", "outdoor"],
  };
  const keys = shuffle(rng, ["place", "time", "people", "setting"]);
  const nCrit = rng() < 0.55 ? 1 : rng() < 0.8 ? 2 : 3;
  const rule = [];
  for (let i = 0; i < nCrit; i++) {
    const key = keys[i];
    const v = pick(rng, AXVAL[key]);
    rule.push(rng() < 0.6 ? single(key, v) : complement(key, v));
  }
  return rule;
}
function dayValid(cards, day, dayIndex, rng) {
  // pre-checks before the machinery: deal needs ≥2 passers, the hand and
  // clue want more, and an amended night needs its own passer pool
  const countPass = (r) => cards.filter((c) => passes(c, r)).length;
  if (countPass(day.rule) < 8) return false;
  // the hand fills from failers — too small a failer pool and the night
  // docket eats them all before the hand reaches four cards
  if (cards.length - countPass(day.rule) < 12) return false;
  if (day.amend && countPass(day.amend.rule) < 6) return false;
  if (day.amend && cards.length - countPass(day.amend.rule) < 8) return false;
  const { docket } = deal(cards, day, dayIndex, rng);
  if (docket.length !== 2 + Math.max(2, day.rule.length) + (dayIndex >= 3 ? 1 : 0)) return false;
  if (dayIndex >= 3 && !docket.some((r) => r.lie)) return false;
  const audit = auditSet(cards, day, dayIndex, docket[0].card, rng);
  if (audit.cases.length !== 5) return false;
  if (!audit.cases.some((c) => c.bot)) return false;
  if (day.amend) {
    const seg1 = audit.cases.slice(0, audit.amendAfter);
    const seg2 = audit.cases.slice(audit.amendAfter);
    if (!seg1.some((c) => passes(c.card, day.rule)) ||
        !seg1.some((c) => !passes(c.card, day.rule))) return false;
    if (!seg2.some((c) => passes(c.card, day.amend.rule))) return false;
    if (!seg2.some((c) => !passes(c.card, day.amend.rule))) return false;
  }
  return true;
}
function amendFor(rng, rule, cards) {
  const ops = shuffle(rng, ["add", "flip", "drop"]);
  for (const op of ops) {
    let next = null;
    if (op === "add" && rule.length < 3) {
      const keys = shuffle(rng, ["place", "time", "people", "setting"])
        .filter((k) => !rule.some((c) => c.key === k));
      if (!keys.length) continue;
      const v = pick(rng, AXES[keys[0]]);
      next = [...rule, rng() < 0.6 ? single(keys[0], v) : complement(keys[0], v)];
    } else if (op === "flip") {
      const c = pick(rng, rule);
      next = rule.map((x) => (x === c ? complement(x.key, pick(rng, AXES[x.key].filter((v) => !x.allow.includes(v)))) : x));
    } else if (op === "drop" && rule.length >= 2) {
      const dropIdx = Math.floor(rng() * rule.length);
      next = rule.filter((_, i) => i !== dropIdx);
      if (next.length === rule.length) continue;
    }
    if (!next) continue;
    if (JSON.stringify(next) === JSON.stringify(rule)) continue;
    const amended = { rule: next };
    // the note reads the diff the way the banner will show it
    const oldT = rule.map((c) => c.text), newT = next.map((c) => c.text);
    const removed = oldT.filter((t) => !newT.includes(t));
    const added = newT.filter((t) => !oldT.includes(t));
    amended.note = removed.length && added.length
      ? `AMENDMENT — '${removed[0]}' is reversed: ${added[0]}.`
      : removed.length ? `AMENDMENT — '${removed.join("', '")}' is struck.`
      : `AMENDMENT — now also: ${added.join(" · ")}.`;
    return amended;
  }
  return null;
}
const AXES = {
  place: ["cafe", "park", "store", "gym", "library", "street", "water", "home", "transit"],
  time: ["dawn", "day", "dusk", "night"],
  people: ["alone", "pair", "group"],
  setting: ["indoor", "outdoor"],
};
function genDays(rng, cards, count = 5) {
  const themes = shuffle(rng, OT_THEMES).slice(0, count);
  const days = [];
  for (let di = 0; di < count; di++) {
    const wantAmend = di >= 2;
    for (let attempt = 0; attempt < 300; attempt++) {
      const rule = otRule(rng);
      const base = { rule };
      if (wantAmend) {
        const amend = amendFor(rng, rule, cards);
        if (!amend) continue;
        base.amend = amend;
      }
      const flavor = riddleFor(rule, rng,
        themes[di][0] === "THE VERIFICATION" ? CAPTCHA_LEADS : null);
      const day = {
        ot: true, dayLabel: `OT ${di + 1}`, theme: themes[di][0], emoji: themes[di][1],
        riddle: flavor.riddle, ariaLine: flavor.ariaLine,
        valeLine: rng() < 0.18
          ? pick(rng, MACHINE_CONFESSIONS)
          : BOT_CLAIMS[Math.floor(rng() * BOT_CLAIMS.length)],
        ...base,
      };
      if (dayValid(cards, day, di, rng)) { days.push(day); break; }
    }
    // unreachable in practice — otRule leaves huge valid space; guard anyway
    if (days.length <= di) days.push({
      ot: true, dayLabel: `OT ${di + 1}`, theme: themes[di][0], emoji: themes[di][1],
      riddle: "Bring proof the shift happened.", ariaLine: "The spec was sealed before sunrise.",
      valeLine: BOT_CLAIMS[0], rule: [single("setting", "indoor")],
      ...(wantAmend ? { amend: { rule: [single("setting", "indoor"), single("time", "night")],
        note: "AMENDMENT — now also: at night." } } : {}),
    });
  }
  return days;
}

// ---------- the machine's shift: the forgery bench ----------
/* You are the machine filing proofs. Your packet stub starts fully
 * machine-flavored; each night you get a cover budget and patch fields
 * toward human noise. The wire judges suspicion, not correctness:
 *   suspicion = 2 per machine field + 1 per clean field + 0 per lived-in
 * Lived-in values (delays, retries, vpn exits) are camouflage — real
 * filings are sloppy. But a stub with NO machine fields and NO lived-in
 * noise is overrehearsed: humans don't polish every field. And a proof
 * that fails the spec is flagged before the postmark is even read. */
const FORGE_FIELDS = ["latency", "origin", "hops", "receipt"];
const FORGE_TIERS = {
  latency: ["3ms", "214ms", "612ms · retried"],
  origin: ["GATE 0", "EXT GATE 4", "EXT GATE 2 · vpn exit"],
  hops: ["0", "3", "5 · one resend"],
  receipt: ["+0.003s after post", "queued 2h14m", "rcpt delayed 83s · resent ×2"],
};
/* the forge bench speaks in raw wire values; the player reads these */
const FORGE_SAY = {
  "3ms": "3 min",
  "214ms": "3h34m",
  "612ms · retried": "10h12m · sent twice",
  "GATE 0": "inside this office",
  "EXT GATE 4": "indoor line 4",
  "EXT GATE 2 · vpn exit": "indoor line 2 · sent over a borrowed line",
  "0": "none",
  "3": "3",
  "5 · one resend": "5 · sent twice",
  "+0.003s after post": "3 min after it was sent",
  "queued 2h14m": "held in a queue for 2h14m",
  "rcpt delayed 83s · resent ×2": "logged 83 min late · sent twice",
};
const FORGE_SUSPICION = [2, 1, 0];           // per tier: machine / clean / lived-in
const FORGE_GRANT = [5, 4, 3];               // cover chips granted per night
const FORGE_CAP = 7;                          // banked cover can't exceed this
const FORGE_THRESHOLD = [4, 3, 2];            // suspicion the wire tolerates
function forgeSuspicion(tiers) {
  return tiers.reduce((s, t) => s + FORGE_SUSPICION[t], 0);
}
/* tiers: [0|1|2 per FORGE_FIELDS]. proofOk: the card passed the spec.
 * Returns { outcome: "slip"|"flag", reason, suspicion }. */
function forgeJudge(tiers, proofOk, nightIdx) {
  const suspicion = forgeSuspicion(tiers);
  const allClean = tiers.every((t) => t === 1);
  const allMachine = tiers.every((t) => t === 0);
  if (!proofOk) {
    return { outcome: "flag", suspicion,
      reason: "the proof itself doesn't hold — the wire reads the spec too" };
  }
  if (allClean) {
    return { outcome: "flag", suspicion,
      reason: "overrehearsed — every field polished, no fingerprints left" };
  }
  if (allMachine) {
    return { outcome: "flag", suspicion,
      reason: `the wire counted ${suspicion} impossible fields — a filing can't be that fast` };
  }
  if (suspicion <= FORGE_THRESHOLD[nightIdx]) {
    return { outcome: "slip", suspicion,
      reason: suspicion === 0
        ? "slipped through — the stub reads like every other 2am filing"
        : "slipped through — enough noise to pass for paperwork" };
  }
  return { outcome: "flag", suspicion,
    reason: `the wire counted ${suspicion} tells against a tolerance of ${FORGE_THRESHOLD[nightIdx]}` };
}

// ---------- night postmarks: the tell system ----------
/* Every human oddity has an excuse written on the paper; the machine's
 * contradiction doesn't. The real five-paper week escalates by night:
 *   d0 LEDGER         a clear route copy teaches cross-paper comparison
 *   d1 NOTES          route decoys make clerk notes load-bearing
 *   d2 NEGATIVE SPACE the routes agree; the story contradicts the origin
 *   d3 FILE           the routes agree; only the machine's file repeats
 *   d4 FORGERY        a trusted express excuse is voided by its queued receipt
 * Humans NEVER carry valid grounds; the machine carries exactly its
 * evidence. All deterministic from the rng passed in. The simpler generator
 * below remains for the two-paper cold open and narrow fallback deals. */
const TEL_KEYS = ["latency", "origin", "hops", "receipt"];
const TEL_LABELS = { latency: "TRAVEL TIME", origin: "SENT FROM", hops: "STOPS", receipt: "ARRIVED" };
const NEUTRAL_NOTES = [
  "coffee ring on the corner", "folded twice",
  "handwriting hard to read", "written in pencil",
  "one corner is torn", "smells faintly of smoke",
];
const EXCUSE_NOTES = {
  latency: "sent by express — a fast trip",
  origin: "came in and sent it from the front desk",
  hops: "sent on a direct line — no stops",
  receipt: "desk clock runs slow — logged early",
};
const NIGHT_MEMO = [
  "Same exact line: more stops take longer. Some trips can testify against each other.",
  "People are odd too — even a broken-looking route can be lawful if the clerk's note truly explains it. The machine's mistake is the one no note can explain.",
  "Tonight, a clear route is not a cleared filing.",
  "The routes may agree tonight. When they do, open its file. Even machines run out of new numbers. (F)",
  "Last night. It has learned the clerk's words. Read the whole postmark: express filings do not queue.",
];
function fmtMin(mins) {
  const h = Math.floor(mins / 60), m = mins % 60;
  return `+${h}h${String(m).padStart(2, "0")}m`;
}
function parseMin(str) {
  const m = /\+(\d+)h(\d+)m/.exec(str || "");
  return m ? (+m[1]) * 60 + (+m[2]) : null;
}
function latencyMs(v) {
  const m = /^([\d.]+)ms$/.exec(v || "");
  return m ? parseFloat(m[1]) : null;
}
function receiptQueued(tel) {
  return /(?:^|\s·\s)queued\b/.test((tel && tel.receipt) || "");
}
function expressNoteValid(tel, note) {
  const ms = latencyMs(tel && tel.latency);
  return note === EXCUSE_NOTES.latency && ms !== null && ms < 110 && !receiptQueued(tel);
}
/* what a person's filing looks like — the baseline the night-zero tour
 * teaches and the handbook prints. MUST mirror oddField's thresholds:
 * a field is odd iff it violates its TYPICAL line. */
const TYPICAL = {
  latency: "1h50m or more",
  origin: "outside this office",
  hops: "1 or more",
  receipt: "after it was sent",
};
/* ---------- plain-language display ----------
 * The wire keeps its own language (3ms, GATE 0, rcvd +8h57m). The player
 * never has to. clock() and say() translate values for every place a
 * person reads them; the raw strings stay the data model. */
const DAY_ZERO_MIN = 18 * 60; // the desk's day starts at 6:00 pm
function clock(mins) {
  const t = ((DAY_ZERO_MIN + mins) % 1440 + 1440) % 1440;
  const h24 = Math.floor(t / 60), m = t % 60;
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return `${h12}:${String(m).padStart(2, "0")} ${h24 < 12 ? "am" : "pm"}`;
}
const SAY_SUFFIX = { "resent ×2": "sent twice", "queued": "queued" };
function say(k, tel, filedMin) {
  const v = tel[k];
  if (k === "latency") {
    const ms = latencyMs(v);
    if (ms !== null) {
      const mins = Math.round(ms);
      const h = Math.floor(mins / 60), m = mins % 60;
      return h ? `${h}h${String(m).padStart(2, "0")}m` : `${m} min`;
    }
    return v;
  }
  if (k === "origin") {
    if (v === "GATE 0") return "inside this office";
    let m = /^EXT GATE (\d+)$/.exec(v);
    if (m) return `indoor line ${m[1]}`;
    m = /^STREET BOX (\d+)$/.exec(v);
    if (m) return `street mailbox ${m[1]}`;
    return v;
  }
  if (k === "hops") return v === "0" ? "none" : v;
  if (k === "receipt") {
    const r = parseMin(v);
    if (r === null) return v;
    const parts = v.split(" · ").slice(1).map((s) => SAY_SUFFIX[s] || s);
    return clock(r) + (parts.length ? " · " + parts.join(" · ") : "");
  }
  return v;
}
/* is this field's value something a person could not file? (odd, before
 * the excuse question — grounds() layers the note on top) */
function oddField(k, tel, filedMin) {
  if (k === "latency") { const ms = latencyMs(tel.latency); return ms !== null && ms < 110; }
  if (k === "origin") return tel.origin === "GATE 0";
  if (k === "hops") return parseInt(tel.hops, 10) < 1;
  if (k === "receipt") { const r = parseMin(tel.receipt); return r !== null && r <= filedMin; }
  return false;
}
/* the valid grounds for an accusation on this postmark:
 *  (a) an odd value with no matching excuse written on the paper
 *  (b) an origin type that contradicts the card's story
 *  (c) a receipt stamped before the filing existed
 *  (d) a latency identical to one already in the machine's file */
function grounds(card, filedMin, tel, note, machineFile) {
  const out = [];
  const indoor = card && card.tags ? card.tags.setting === "indoor" : true;
  for (const k of TEL_KEYS) {
    let g = false;
    if (k === "origin") {
      const street = /^STREET BOX/.test(tel.origin);
      const ext = /^EXT GATE/.test(tel.origin);
      if ((street && indoor) || (ext && !indoor)) g = true;                    // (b)
      if (tel.origin === "GATE 0" && note !== EXCUSE_NOTES.origin) g = true;   // (a)
    } else if (k === "receipt") {
      const r = parseMin(tel.receipt);
      if (r !== null && r < filedMin) g = true;                                // (c)
      if (r !== null && r <= filedMin && note !== EXCUSE_NOTES.receipt) g = true; // (a)
    } else if (k === "latency") {
      if ((machineFile || []).some((e) => e.tel && e.tel.latency === tel.latency)) g = true; // (d)
      const ms = latencyMs(tel.latency);
      if (ms !== null && ms < 110 && !expressNoteValid(tel, note)) g = true;  // (a)
    } else if (k === "hops") {
      if (parseInt(tel.hops, 10) < 1 && note !== EXCUSE_NOTES.hops) g = true;  // (a)
    }
    if (g) out.push(k);
  }
  return out;
}
/* the verdict names the logic that made the field a ground — plain words */
function explainGround(k, card, filedMin, tel, note, machineFile) {
  const L = TEL_LABELS[k];
  const v = say(k, tel, filedMin);
  if (k === "receipt") {
    const r = parseMin(tel.receipt);
    if (r !== null && r < filedMin)
      return `${L} ${v} — before it was sent (${clock(filedMin)})`;
    return `${L} ${v} — the same minute it was sent`;
  }
  if (k === "origin") {
    const indoor = card && card.tags ? card.tags.setting === "indoor" : true;
    const street = /^STREET BOX/.test(tel.origin);
    const ext = /^EXT GATE/.test(tel.origin);
    if ((street && indoor) || (ext && !indoor))
      return `${L} ${v} — but the story is ${indoor ? "indoors" : "outdoors"}`;
    return `${L} ${v} — it's locked at night`;
  }
  if (k === "latency") {
    const e = (machineFile || []).find((x) => x.tel && x.tel.latency === tel.latency);
    if (e) return `${L} ${v} — exactly what it sent on night ${e.night}`;
    if (note === EXCUSE_NOTES.latency && receiptQueued(tel))
      return `${L} ${v} — express filings do not queue`;
    return `${L} ${v} — nothing crosses the city that fast without a valid express note`;
  }
  if (k === "hops") return `${L} ${v} — paper doesn't get here on its own`;
  return `${L} ${v} — unexplained`;
}
/* the machine changes faces: a seeded permutation of the five filers —
 * on night d it wears nightFaces[d]; the real owner never files. */
function nightFaces(rng, filers, culprit) {
  const p = shuffle(rng, filers);
  if (p[0] === culprit) [p[0], p[1]] = [p[1], p[0]];
  return p;
}
/* the five postmarks for one night, parallel to `cases`.
 * cases[i].bot marks the machine; cases[i].card.tags.setting picks the
 * plausible gate. Returns { filedMin, tel:{latency,origin,hops,receipt,
 * tells}, note } — tells is exactly grounds() on the machine's postmark,
 * empty for every person. */
function dealSimplePostmarks(cases, d, machineFile, rng = Math.random) {
  const mf = machineFile || [];
  const fileLat = new Set(mf.map((e) => e.tel && e.tel.latency).filter(Boolean));
  const tonight = new Set();   // no two filings share a latency tonight
  const avoid = new Set([...fileLat]);
  const subs = cases.map(() => ({ filedMin: 40 + ri(rng, 500) }));

  const drawLat = (lo, hi) => {
    let v, guard = 0;
    do { v = `${lo + ri(rng, hi - lo + 1)}ms`; guard++; } while ((avoid.has(v) || tonight.has(v)) && guard < 300);
    if (avoid.has(v) || tonight.has(v)) {
      let base = lo;
      while (avoid.has(`${base}ms`) || tonight.has(`${base}ms`)) base++;
      v = `${base}ms`;
    }
    tonight.add(v);
    return v;
  };
  const normalLat = () =>
    drawLat(Math.max(110, 150 - d * 12), Math.max(110, 150 - d * 12) + Math.max(180, 350 - d * 30) - 1);
  const oddLat = () => drawLat(3, 28);
  const normalOrigin = (setting) =>
    setting === "indoor" ? `EXT GATE ${1 + ri(rng, 6)}` : `STREET BOX ${1 + ri(rng, 6)}`;
  const contraOrigin = (setting) =>
    setting === "indoor" ? `STREET BOX ${1 + ri(rng, 6)}` : `EXT GATE ${1 + ri(rng, 6)}`;
  const normalHops = () => `${1 + ri(rng, 5)}`;
  const normalReceipt = (filedMin, latency) => {
    const mins = latencyMs(latency) || 0;
    let extra = ri(rng, 11);
    let suffix = "";
    if (rng() < 0.35) {
      if (rng() < 0.5) suffix = " · resent ×2";
      else { suffix = " · queued"; extra += 15 + ri(rng, 45); }
    }
    return `rcvd ${fmtMin(filedMin + mins + extra)}${suffix}`;
  };
  const oddVal = (k, filedMin) =>
    k === "latency" ? oddLat()
      : k === "origin" ? "GATE 0"
      : k === "hops" ? "0"
      : `rcvd ${fmtMin(filedMin)} · no delay`;
  const setting = (i) => (cases[i].card.tags || {}).setting || "indoor";

  // the simple orientation/fallback night's class
  const excusedWanted = [0, 1, 1, 1, 2][d] || 0;
  const humanIdx = cases.map((c, i) => i).filter((i) => !cases[i].bot);
  const excused = new Map();
  shuffle(rng, humanIdx).slice(0, excusedWanted)
    .forEach((i) => excused.set(i, pick(rng, TEL_KEYS)));
  const botI = cases.findIndex((c) => c.bot);

  // the machine's plan for the night
  const eligibleFileLat = () =>
    mf.filter((e) => e.tel && latencyMs(e.tel.latency) !== null && latencyMs(e.tel.latency) >= 110)
      .map((e) => e.tel.latency);
  let plan = { kind: "odd", fields: shuffle(rng, TEL_KEYS).slice(0, d === 0 ? 2 : 1), note: null };
  if (d === 2) plan = { kind: "contra", fields: [rng() < 0.5 ? "origin" : "receipt"], note: null };
  else if (d === 3) plan = { kind: "repeat", fields: ["latency"], note: null };
  else if (d === 4) {
    const kind = pick(rng, ["odd", "contra", "repeat"]);
    plan = { kind, fields: kind === "odd" ? [pick(rng, TEL_KEYS)]
      : kind === "contra" ? [rng() < 0.5 ? "origin" : "receipt"] : ["latency"], note: null };
    // the mismatch trap: an excuse written for a DIFFERENT field
    if (kind === "odd" && rng() < 0.5)
      plan.note = EXCUSE_NOTES[pick(rng, TEL_KEYS.filter((k) => k !== plan.fields[0]))];
  }
  // a repeat with an empty file can't stand — fall back to an odd field
  if (plan.kind === "repeat" && !eligibleFileLat().length)
    plan = { kind: "odd", fields: [pick(rng, TEL_KEYS)], note: null };

  cases.forEach((c, i) => {
    const s = subs[i];
    const isBot = !!c.bot;
    const lat = normalLat();
    const tel = {
      latency: lat, origin: normalOrigin(setting(i)),
      hops: normalHops(), receipt: normalReceipt(s.filedMin, lat), tells: [],
    };
    let note = pick(rng, NEUTRAL_NOTES);
    if (isBot) {
      if (plan.kind === "odd") {
        for (const k of plan.fields)
          tel[k] = k === "latency" ? oddLat() : oddVal(k, s.filedMin);
      } else if (plan.kind === "contra") {
        if (plan.fields[0] === "origin") tel.origin = contraOrigin(setting(i));
        else tel.receipt = `rcvd ${fmtMin(s.filedMin - 1 - ri(rng, 9))}`;
      } else if (plan.kind === "repeat") {
        const v = pick(rng, eligibleFileLat());
        tel.latency = v; tonight.add(v);
      }
      if (plan.note) note = plan.note;
    } else if (excused.has(i)) {
      const k = excused.get(i);
      tel[k] = k === "latency" ? oddLat() : oddVal(k, s.filedMin);
      note = EXCUSE_NOTES[k];
    }
    if (!isBot && note === EXCUSE_NOTES.latency)
      tel.receipt = tel.receipt.replace(/ · queued/g, "");
    tel.note = note;
    tel.tells = grounds(c.card, s.filedMin, tel, note, mf);
    s.tel = tel; s.note = note;
  });
  return subs;
}


/* ---------- relational route evidence ----------
 * The deduction hinge: exact same origin line, so distance is controlled;
 * more stops must take longer. One inconsistent row can be noise only if
 * removing it makes every remaining same-line pair consistent. The
 * generator builds clusters where only the machine satisfies that test. */
function routeConsistentPair(a, b) {
  if (!a || !b || a.origin !== b.origin) return true;
  // front-desk hand-ins are not line routes; the stop/duration law applies
  // only to comparable EXT GATE / STREET BOX postmarks
  if (!/^(EXT GATE|STREET BOX) /.test(a.origin)) return true;
  const sa = parseInt(a.hops, 10), sb = parseInt(b.hops, 10);
  const ta = latencyMs(a.latency), tb = latencyMs(b.latency);
  if (!Number.isFinite(sa) || !Number.isFinite(sb) || ta === null || tb === null) return true;
  if (sa === sb) return true;
  const consistent = sa > sb ? ta > tb : ta < tb;
  // Express handling is the one lawful way a more-stopped trip can beat the
  // line. The note must sit on the over-stopped/fast row; it never excuses the
  // quieter partner. A queued receipt voids the excuse: express filings do not queue.
  if (!consistent) {
    const overstopped = sa > sb ? a : b;
    if (overstopped && expressNoteValid(overstopped, overstopped.note)) return true;
  }
  return consistent;
}
function routeConsistentSet(tels) {
  for (let i = 0; i < tels.length; i++)
    for (let j = i + 1; j < tels.length; j++)
      if (!routeConsistentPair(tels[i], tels[j])) return false;
  return true;
}
function routeSuspects(tels) {
  const out = [];
  for (let i = 0; i < tels.length; i++) {
    const rest = tels.filter((_, j) => j !== i);
    if (routeConsistentSet(rest)) out.push(i);
  }
  return out;
}
/* If exactly one removal repairs the route web, that row is the machine's
 * candidate and every same-line row it contradicts is corroboration. */
function relationalEvidence(tels) {
  const suspects = routeSuspects(tels);
  if (suspects.length !== 1) return null;
  const index = suspects[0];
  const mine = tels[index];
  const others = tels.map((t, j) => ({ t, j }))
    .filter(({ t, j }) => j !== index && t.origin === mine.origin && !routeConsistentPair(mine, t))
    .map(({ j }) => j);
  if (!others.length) return null;
  const copy = others.some((j) => tels[j].latency === mine.latency);
  const forgedExpress = mine.note === EXCUSE_NOTES.latency && !expressNoteValid(mine, mine.note);
  return { type: copy ? "route-copy" : "route-inversion", index,
    keys: forgedExpress ? ["receipt", "latency", "hops"] : ["latency", "hops"], others };
}
function evidenceTypeFor(k, card, tel, machineFile) {
  if (k === "latency" && (machineFile || []).some((e) => e.tel && e.tel.latency === tel.latency))
    return "machine-repeat";
  if (k === "origin" && card && card.tags) {
    const indoor = card.tags.setting === "indoor";
    const street = /^STREET BOX/.test(tel.origin);
    const ext = /^EXT GATE/.test(tel.origin);
    if ((street && indoor) || (ext && !indoor)) return "story-contradiction";
  }
  return "absolute";
}
function attachEvidence(subs, machineFile) {
  const rel = relationalEvidence(subs.map((s) => s.tel));
  subs.forEach((s, i) => {
    const local = grounds(s.card, s.filedMin, s.tel, s.note, machineFile)
      .map((k) => ({ type: evidenceTypeFor(k, s.card, s.tel, machineFile), keys: [k], others: [] }));
    const evidence = [];
    if (rel && rel.index === i)
      evidence.push({ type: rel.type, keys: [...rel.keys], others: [...rel.others] });
    evidence.push(...local);
    s.tel.evidence = evidence;
    s.tel.tells = [...new Set(evidence.flatMap((e) => e.keys))];
  });
  return rel;
}
function explainEvidence(ev, sub, subs, machineFile) {
  if (!ev) return "unexplained";
  if (ev.type === "route-copy" || ev.type === "route-inversion") {
    const cited = sub && Number.isInteger(sub.linkIdx) && ev.others.includes(sub.linkIdx) ? sub.linkIdx : ev.others[0];
    const other = subs && subs[cited];
    const who = other ? (other.filer || (other.card && other.card.name) || "another filing") : "another filing";
    const mine = sub.tel, theirs = other && other.tel;
    if (!theirs) return "the route contradicts another filing";
    const line = say("origin", mine, sub.filedMin);
    const ms = parseInt(mine.hops, 10), os = parseInt(theirs.hops, 10);
    const mt = say("latency", mine, sub.filedMin), ot = say("latency", theirs, other.filedMin);
    const forged = sub && sub.note === EXCUSE_NOTES.latency && !expressNoteValid(mine, sub.note)
      ? ` — its express note is a forgery; ${receiptQueued(mine) ? "express filings do not queue" : `${mt} is not express`}` : "";
    if (ev.type === "route-copy")
      return `TRAVEL TIME ${mt} — exactly ${who}'s trip on the same ${line}, but with ${ms} stops against their ${os}${forged}`;
    return `TRAVEL TIME ${mt} — same ${line} as ${who}: ${ms} stops cannot beat their ${os}-stop ${ot} trip${forged}`;
  }
  const k = ev.keys && ev.keys[0];
  return explainGround(k, sub.card, sub.filedMin, sub.tel, sub.note, machineFile || []);
}

/* Night three: the negative-space night. The route web is deliberately
 * consistent once the clerk's notes are read. The machine does not break the
 * route law at all; it wears a plausible line whose origin kind contradicts
 * the story it is telling. A genuine express human supplies the false scent:
 * ignore the note and the tray seems to have a route suspect; read it and the
 * routes clear themselves, leaving the paper-versus-story contradiction. */
function dealStoryNegativePostmarks(cases, d, machineFile, rng = Math.random) {
  const mf = machineFile || [];
  const botI = cases.findIndex((c) => c.bot);
  if (botI < 0) return dealSimplePostmarks(cases, d, machineFile, rng);
  const setting = (i) => (cases[i].card.tags || {}).setting || "indoor";
  const humanIdx = cases.map((c, i) => i).filter((i) => i !== botI);
  const subs = cases.map(() => ({ filedMin: 40 + ri(rng, 500) }));
  const origins = cases.map(() => null);
  const stops = cases.map(() => null);
  const minutes = cases.map(() => null);
  const notes = cases.map(() => pick(rng, NEUTRAL_NOTES));

  const usedMinutes = new Set();
  const fileMinutes = new Set(mf.map((e) => e.tel && latencyMs(e.tel.latency)).filter((v) => v !== null));
  const drawMinutes = (lo, hi) => {
    lo = Math.max(1, Math.floor(lo)); hi = Math.min(500, Math.floor(hi));
    let v = lo + ri(rng, Math.max(1, hi - lo + 1)), guard = 0;
    while ((usedMinutes.has(v) || fileMinutes.has(v)) && guard++ < 160) v = lo + ri(rng, Math.max(1, hi - lo + 1));
    if (usedMinutes.has(v) || fileMinutes.has(v)) {
      for (let x = lo; x <= hi && (usedMinutes.has(v) || fileMinutes.has(v)); x++)
        if (!usedMinutes.has(x) && !fileMinutes.has(x)) v = x;
      for (let x = 1; x <= 500 && (usedMinutes.has(v) || fileMinutes.has(v)); x++)
        if (!usedMinutes.has(x) && !fileMinutes.has(x)) v = x;
    }
    usedMinutes.add(v);
    return v;
  };

  const lineFor = (kind, n) => kind === "indoor" ? `EXT GATE ${n}` : `STREET BOX ${n}`;
  const usedOrigins = new Set();
  const claimLine = (kind) => {
    let v = lineFor(kind, 1 + ri(rng, 6)), guard = 0;
    while (usedOrigins.has(v) && guard++ < 60) v = lineFor(kind, 1 + ri(rng, 6));
    usedOrigins.add(v);
    return v;
  };
  const assignExpressTriple = (slow1, slow2, fast, kind) => {
    const line = claimLine(kind);
    origins[slow1] = line; origins[slow2] = line; origins[fast] = line;
    stops[slow1] = 2;
    minutes[slow1] = drawMinutes(180, 230);
    stops[slow2] = 3 + ri(rng, 2);
    minutes[slow2] = drawMinutes(minutes[slow1] + 25, minutes[slow1] + 85);
    stops[fast] = Math.min(5, stops[slow2] + 1);
    minutes[fast] = drawMinutes(18, 48);
    notes[fast] = EXCUSE_NOTES.latency;
  };
  const makeMachineConsistentWith = (partner) => {
    stops[partner] = 3 + ri(rng, 2);
    minutes[partner] = drawMinutes(200, 285);
    stops[botI] = 1 + ri(rng, stops[partner] - 1);
    minutes[botI] = drawMinutes(115, minutes[partner] - 25);
  };

  const botSetting = setting(botI);
  const opposite = shuffle(rng, humanIdx.filter((i) => setting(i) !== botSetting));
  const assigned = new Set([botI]);

  if (opposite.length >= 2) {
    // Best shape: the machine hides inside the very line that carries the
    // false route scent. The slow human and machine agree; the over-stopped
    // express human appears to contradict both until the note is read.
    const anchor = opposite[0], fast = opposite[1];
    const line = claimLine(setting(anchor));
    origins[anchor] = line; origins[fast] = line; origins[botI] = line;
    stops[anchor] = 2 + ri(rng, 2);
    minutes[anchor] = drawMinutes(200, 285);
    stops[fast] = Math.min(5, stops[anchor] + 1 + ri(rng, 2));
    minutes[fast] = drawMinutes(18, 48);
    notes[fast] = EXCUSE_NOTES.latency;
    stops[botI] = 1 + ri(rng, stops[anchor] - 1);
    minutes[botI] = drawMinutes(115, minutes[anchor] - 25);
    assigned.add(anchor); assigned.add(fast);
  } else if (opposite.length === 1) {
    // One opposite-setting person can still carry the machine's line. The
    // remaining humans necessarily share the machine's story setting, so two
    // of them become the separate express false scent.
    const partner = opposite[0];
    const line = claimLine(setting(partner));
    origins[partner] = line; origins[botI] = line;
    makeMachineConsistentWith(partner);
    assigned.add(partner);
    const rest = shuffle(rng, humanIdx.filter((i) => i !== partner));
    if (rest.length >= 3) {
      assignExpressTriple(rest[0], rest[1], rest[2], setting(rest[0]));
      assigned.add(rest[0]); assigned.add(rest[1]); assigned.add(rest[2]);
    }
  } else {
    // Rare card-pool edge: every human wears the machine's own setting, so no
    // human line can contradict its story. It files alone from the wrong kind
    // of origin while the humans still provide the express route scent.
    const contraKind = botSetting === "indoor" ? "outdoor" : "indoor";
    origins[botI] = claimLine(contraKind);
    const rest = shuffle(rng, humanIdx);
    assignExpressTriple(rest[0], rest[1], rest[2], setting(rest[0]));
    assigned.add(rest[0]); assigned.add(rest[1]); assigned.add(rest[2]);
  }

  // The remaining people are texture with a purpose: when two share a setting
  // they share one consistent line, so the tray still rewards grouping without
  // producing a second accusation. Singleton rows keep unique origins.
  const leftover = shuffle(rng, humanIdx.filter((i) => !assigned.has(i)));
  if (leftover.length >= 2 && setting(leftover[0]) === setting(leftover[1])) {
    const [a, b] = leftover;
    const line = claimLine(setting(a));
    origins[a] = line; origins[b] = line;
    stops[a] = 2 + ri(rng, 2);
    stops[b] = Math.min(5, stops[a] + 1 + ri(rng, 2));
    minutes[a] = drawMinutes(145, 235);
    minutes[b] = drawMinutes(minutes[a] + 25, Math.min(500, minutes[a] + 95));
    assigned.add(a); assigned.add(b);
  }

  cases.forEach((_, i) => {
    if (!origins[i]) origins[i] = claimLine(setting(i));
    if (stops[i] === null) stops[i] = 1 + ri(rng, 5);
    if (minutes[i] === null) minutes[i] = drawMinutes(115, 430);
  });

  const receiptFor = (filed, mins) => {
    let extra = ri(rng, 11);
    let suffix = "";
    if (rng() < 0.35) {
      if (rng() < 0.5) suffix = " · resent ×2";
      else { suffix = " · queued"; extra += 15 + ri(rng, 45); }
    }
    return `rcvd ${fmtMin(filed + mins + extra)}${suffix}`;
  };

  cases.forEach((c, i) => {
    const tel = {
      latency: `${minutes[i]}ms`,
      origin: origins[i],
      hops: `${stops[i]}`,
      receipt: receiptFor(subs[i].filedMin, minutes[i]),
      tells: [],
      note: notes[i],
    };
    if (notes[i] === EXCUSE_NOTES.latency) tel.receipt = tel.receipt.replace(/ · queued/g, "");
    subs[i].tel = tel;
    subs[i].note = notes[i];
  });

  const evSubs = subs.map((s, i) => ({ ...s, card: cases[i].card }));
  attachEvidence(evSubs, mf);
  evSubs.forEach((es, i) => { subs[i].tel = es.tel; });
  return subs;
}

/* Night four: the file negative-space night. The route web reconciles and
 * the machine's origin fits its story; the only contradiction is temporal.
 * It has run out of new numbers and exactly repeats a travel time already in
 * its own file. The player has to clear the ledger, open the file, and match
 * the number across nights. */
function dealFileNegativePostmarks(cases, d, machineFile, rng = Math.random) {
  const mf = machineFile || [];
  const botI = cases.findIndex((c) => c.bot);
  if (botI < 0) return dealSimplePostmarks(cases, d, machineFile, rng);
  const eligible = [...new Set(mf.map((e) => e.tel && latencyMs(e.tel.latency))
    .filter((v) => v !== null && v >= 110 && v <= 500))];
  if (!eligible.length) return dealSimplePostmarks(cases, d, machineFile, rng);

  const repeatValue = pick(rng, eligible);
  const setting = (i) => (cases[i].card.tags || {}).setting || "indoor";
  const humanIdx = cases.map((c, i) => i).filter((i) => i !== botI);
  const subs = cases.map(() => ({ filedMin: 40 + ri(rng, 500) }));
  const origins = cases.map(() => null);
  const stops = cases.map(() => null);
  const minutes = cases.map(() => null);
  const notes = cases.map(() => pick(rng, NEUTRAL_NOTES));
  const lineFor = (kind, n) => kind === "indoor" ? `EXT GATE ${n}` : `STREET BOX ${n}`;
  const usedOrigins = new Set();
  const claimLine = (kind) => {
    let v = lineFor(kind, 1 + ri(rng, 6)), guard = 0;
    while (usedOrigins.has(v) && guard++ < 60) v = lineFor(kind, 1 + ri(rng, 6));
    usedOrigins.add(v);
    return v;
  };
  const usedMinutes = new Set([repeatValue]);
  const fileMinutes = new Set(mf.map((e) => e.tel && latencyMs(e.tel.latency)).filter((v) => v !== null));
  const drawMinutes = (lo, hi) => {
    lo = Math.max(1, Math.floor(lo)); hi = Math.min(500, Math.floor(hi));
    if (hi < lo) [lo, hi] = [hi, lo];
    let v = lo + ri(rng, Math.max(1, hi - lo + 1)), guard = 0;
    while ((usedMinutes.has(v) || fileMinutes.has(v)) && guard++ < 160) v = lo + ri(rng, Math.max(1, hi - lo + 1));
    if (usedMinutes.has(v) || fileMinutes.has(v)) {
      for (let x = lo; x <= hi && (usedMinutes.has(v) || fileMinutes.has(v)); x++)
        if (!usedMinutes.has(x) && !fileMinutes.has(x)) v = x;
    }
    usedMinutes.add(v);
    return v;
  };

  const botSetting = setting(botI);
  minutes[botI] = repeatValue;
  notes[botI] = pick(rng, NEUTRAL_NOTES);
  const assigned = new Set([botI]);

  // The machine and one slow row strictly obey the line. Which side of the
  // ordering the machine occupies depends on the repeated number itself.
  const makeMachineConsistentWith = (partner, line) => {
    origins[botI] = line; origins[partner] = line;
    if (repeatValue <= 280) {
      stops[botI] = 1 + ri(rng, 2);
      stops[partner] = stops[botI] + 1;
      minutes[partner] = drawMinutes(repeatValue + 25, repeatValue + 90);
    } else {
      stops[partner] = 1 + ri(rng, 2);
      stops[botI] = stops[partner] + 1;
      minutes[partner] = drawMinutes(Math.max(115, repeatValue - 90), repeatValue - 25);
    }
  };
  const addExpressToLine = (fast, line) => {
    origins[fast] = line;
    const highest = Math.max(stops[botI] || 0, ...humanIdx.map((i) => origins[i] === line ? (stops[i] || 0) : 0));
    stops[fast] = Math.min(6, highest + 1 + ri(rng, 2));
    minutes[fast] = drawMinutes(18, 48);
    notes[fast] = EXCUSE_NOTES.latency;
  };
  const assignExpressTriple = (slow1, slow2, fast, kind) => {
    const line = claimLine(kind);
    origins[slow1] = line; origins[slow2] = line; origins[fast] = line;
    stops[slow1] = 2;
    minutes[slow1] = drawMinutes(180, 230);
    stops[slow2] = 3 + ri(rng, 2);
    minutes[slow2] = drawMinutes(minutes[slow1] + 25, minutes[slow1] + 85);
    stops[fast] = Math.min(6, stops[slow2] + 1);
    minutes[fast] = drawMinutes(18, 48);
    notes[fast] = EXCUSE_NOTES.latency;
    assigned.add(slow1); assigned.add(slow2); assigned.add(fast);
  };

  // The false scent is structural, not optional texture. When possible the
  // machine hides inside the very triple the express row seems to break;
  // otherwise the express triple stands apart while the machine hides in a
  // quieter human line. Either way, stripping the notes uniquely accuses the
  // express person and reading the note clears the whole web.
  const same = shuffle(rng, humanIdx.filter((i) => setting(i) === botSetting));
  if (same.length >= 2) {
    const slow = same[0], fast = same[1];
    const line = claimLine(botSetting);
    makeMachineConsistentWith(slow, line);
    addExpressToLine(fast, line);
    assigned.add(slow); assigned.add(fast);
  } else {
    if (same.length === 1) {
      const partner = same[0];
      makeMachineConsistentWith(partner, claimLine(botSetting));
      assigned.add(partner);
    } else {
      origins[botI] = claimLine(botSetting);
      stops[botI] = 1 + ri(rng, 3);
    }
    // With zero or one same-setting human, the other people are necessarily
    // plentiful in the opposite setting: three of them carry the false scent.
    const rest = shuffle(rng, humanIdx.filter((i) => !assigned.has(i)));
    if (rest.length >= 3) assignExpressTriple(rest[0], rest[1], rest[2], setting(rest[0]));
  }

  // The remaining people are quiet corroborating texture: same-setting pairs
  // share one lawful line; singleton rows keep unique lines.
  const leftover = shuffle(rng, humanIdx.filter((i) => !assigned.has(i)));
  const bySetting = { indoor: [], outdoor: [] };
  leftover.forEach((i) => bySetting[setting(i) === "indoor" ? "indoor" : "outdoor"].push(i));
  for (const kind of ["indoor", "outdoor"]) {
    const group = bySetting[kind];
    if (group.length >= 2) {
      const [a, b] = group;
      const line = claimLine(kind);
      origins[a] = line; origins[b] = line;
      stops[a] = 2 + ri(rng, 2);
      stops[b] = Math.min(6, stops[a] + 1 + ri(rng, 2));
      minutes[a] = drawMinutes(150, 260);
      minutes[b] = drawMinutes(minutes[a] + 25, minutes[a] + 95);
      assigned.add(a); assigned.add(b);
    }
  }
  cases.forEach((_, i) => {
    if (!origins[i]) origins[i] = claimLine(setting(i));
    if (stops[i] === null) stops[i] = 1 + ri(rng, 5);
    if (minutes[i] === null) minutes[i] = drawMinutes(115, 430);
  });

  const receiptFor = (filed, mins) => {
    let extra = ri(rng, 11);
    let suffix = "";
    if (rng() < 0.35) {
      if (rng() < 0.5) suffix = " · resent ×2";
      else { suffix = " · queued"; extra += 15 + ri(rng, 45); }
    }
    return `rcvd ${fmtMin(filed + mins + extra)}${suffix}`;
  };
  cases.forEach((c, i) => {
    const tel = {
      latency: `${minutes[i]}ms`,
      origin: origins[i],
      hops: `${stops[i]}`,
      receipt: receiptFor(subs[i].filedMin, minutes[i]),
      tells: [],
      note: notes[i],
    };
    if (notes[i] === EXCUSE_NOTES.latency) tel.receipt = tel.receipt.replace(/ · queued/g, "");
    subs[i].tel = tel;
    subs[i].note = notes[i];
  });

  const evSubs = subs.map((s, i) => ({ ...s, card: cases[i].card }));
  attachEvidence(evSubs, mf);
  evSubs.forEach((es, i) => { subs[i].tel = es.tel; });
  return subs;
}

/* The real five-filing docket. Humans may be odd only where the note says
 * why; the machine is plausible in isolation and contradicts the tray. */
function dealRelationalPostmarks(cases, d, machineFile, rng = Math.random) {
  const mf = machineFile || [];
  const botI = cases.findIndex((c) => c.bot);
  if (botI < 0) return dealSimplePostmarks(cases, d, machineFile, rng);
  const setting = (i) => (cases[i].card.tags || {}).setting || "indoor";
  const humanIdx = cases.map((c, i) => i).filter((i) => i !== botI);
  const subs = cases.map(() => ({ filedMin: 40 + ri(rng, 500) }));

  // Two corroborating humans + the machine share one exact line. auditSet
  // deals enough same-setting cards to keep that cluster story-clean; route
  // nights never borrow the third night's origin contradiction as evidence.
  const pairs = [];
  for (let a = 0; a < humanIdx.length; a++)
    for (let b = a + 1; b < humanIdx.length; b++)
      if (setting(humanIdx[a]) === setting(humanIdx[b])) pairs.push([humanIdx[a], humanIdx[b]]);
  if (!pairs.length) return dealSimplePostmarks(cases, d, machineFile, rng);
  const preferred = pairs.filter((pr) => pr.every((i) => setting(i) === setting(botI)));
  // Selective corroboration needs a third human who can lawfully share the
  // cluster line. On note and forgery nights prefer a same-story pair with
  // at least one more same-setting person outside it. That spare person can
  // become the false express witness; a two/two card split honestly cannot
  // support the shape, so those deals keep the older two-witness web.
  const countSetting = (st) => humanIdx.filter((i) => setting(i) === st).length;
  const shadowCapable = preferred.filter((pr) => countSetting(setting(pr[0])) >= 3);
  const partnerPool = (d === 1 || d === 4) && shadowCapable.length ? shadowCapable
    : preferred.length ? preferred : pairs;
  const partners = pick(rng, partnerPool);
  const [p1, p2] = partners;
  const partnerSetting = setting(p1);
  const shadowCandidates = humanIdx.filter((i) => i !== p1 && i !== p2 && setting(i) === partnerSetting);
  const shadowI = (d === 1 || d === 4) && shadowCandidates.length ? pick(rng, shadowCandidates) : -1;
  const lineNo = 1 + ri(rng, 6);
  const clusterOrigin = partnerSetting === "indoor" ? `EXT GATE ${lineNo}` : `STREET BOX ${lineNo}`;
  const cluster = new Set(shadowI >= 0 ? [botI, p1, p2, shadowI] : [botI, p1, p2]);

  const usedOrigins = new Set([clusterOrigin]);
  const normalOrigin = (st) => st === "indoor" ? `EXT GATE ${1 + ri(rng, 6)}` : `STREET BOX ${1 + ri(rng, 6)}`;
  const drawOrigin = (st) => {
    let v = normalOrigin(st), guard = 0;
    while (usedOrigins.has(v) && guard++ < 60) v = normalOrigin(st);
    usedOrigins.add(v);
    return v;
  };
  // Noise is part of the evidence: when the two humans outside the cluster
  // share a setting, put them on one consistent line too. The tray is then a
  // web of agreeing and disagreeing routes, not a glowing three-row answer.
  const outsideCluster = humanIdx.filter((i) => !cluster.has(i));
  const decoyPair = outsideCluster.length === 2 && setting(outsideCluster[0]) === setting(outsideCluster[1])
    ? outsideCluster : [];
  let decoyOrigin = null;
  if (decoyPair.length) {
    do { decoyOrigin = normalOrigin(setting(decoyPair[0])); } while (usedOrigins.has(decoyOrigin));
    usedOrigins.add(decoyOrigin);
  }
  const origins = cases.map((_, i) => cluster.has(i) ? clusterOrigin
    : decoyPair.includes(i) ? decoyOrigin : drawOrigin(setting(i)));
  const stops = cases.map(() => 1 + ri(rng, 5));
  const minutes = cases.map(() => null);
  const usedMinutes = new Set();
  const fileMinutes = new Set(mf.map((e) => e.tel && latencyMs(e.tel.latency)).filter((v) => v !== null));
  const blockedMinute = (v) => usedMinutes.has(v) || fileMinutes.has(v);
  const drawMinutes = (lo, hi) => {
    let v = lo + ri(rng, hi - lo + 1), guard = 0;
    while (blockedMinute(v) && guard++ < 120) v = lo + ri(rng, hi - lo + 1);
    // densely packed ranges can exhaust random retries; scan deterministically
    if (blockedMinute(v)) {
      for (let x = lo; x <= hi && blockedMinute(v); x++) if (!blockedMinute(x)) v = x;
    }
    usedMinutes.add(v);
    return v;
  };
  // derived corroborator times must also stay out of the machine file,
  // otherwise an innocent human appears to repeat the machine's signature
  const clearDerived = (v, dir, lo, hi) => {
    let x = v, guard = 0;
    const collision = (y) => fileMinutes.has(y) || (usedMinutes.has(y) && y !== v);
    while (collision(x) && guard++ < 160) {
      x += dir;
      if (x < lo) x = hi; if (x > hi) x = lo;
    }
    return x;
  };

  // Choose excused humans before drawing the decoy route: on nights after the
  // first, one decoy can be a real route violation that is lawful only because
  // the clerk wrote "sent by express" on the over-stopped fast row. That makes
  // note-reading and route-comparison the same act rather than two separate
  // scans.
  const excusedWanted = [0, 1, 1, 1, 2][d] || 0;
  const excused = new Map();
  const routeExcused = decoyPair.length && excusedWanted > 0 ? pick(rng, decoyPair) : -1;
  if (routeExcused >= 0) excused.set(routeExcused, "route-express");
  if (shadowI >= 0) excused.set(shadowI, "route-express");
  const nonCluster = shuffle(rng, humanIdx.filter((i) => !cluster.has(i) && i !== routeExcused));
  nonCluster.slice(0, Math.max(0, excusedWanted - excused.size)).forEach((i) => {
    // A decoy partner must stay on the same exact line, so only a receipt
    // oddity is safe there. Outside the decoy all four local excuse types are
    // available.
    excused.set(i, decoyPair.includes(i) ? "receipt" : pick(rng, TEL_KEYS));
  });

  // The machine's relational shape: night one is a copy; night two mixes
  // copies and both inversion directions. Night five is always the fast,
  // apparently express-cleared inversion whose queued receipt voids the excuse.
  let shape = d === 0 ? "copy" : d === 4 ? "fast" : pick(rng, ["copy", "fast", "slow"]);
  const eligibleFileLat = [...new Set(mf.map((e) => e.tel && latencyMs(e.tel.latency))
    .filter((v) => v !== null && v >= 110 && v <= 500))];
  let repeatValue = null;
  if (d === 3 && eligibleFileLat.length) {
    repeatValue = pick(rng, eligibleFileLat);
    shape = repeatValue <= 330 ? "fast" : "slow";
  }

  if (shape === "copy") {
    stops[p1] = 2; stops[p2] = 3; stops[botI] = 4 + ri(rng, 2);
    minutes[p1] = drawMinutes(170, 240);
    minutes[p2] = minutes[p1] + 35 + ri(rng, 45);
    minutes[botI] = minutes[p1]; // the copy the ledger exists to reveal
  } else if (shape === "fast") {
    stops[p1] = 2; stops[p2] = 3; stops[botI] = 4 + ri(rng, 2);
    if (repeatValue !== null) {
      minutes[botI] = repeatValue;
      minutes[p1] = Math.min(430, repeatValue + 25 + ri(rng, 45));
      minutes[p2] = minutes[p1] + 30 + ri(rng, 35);
      if (minutes[p2] > 500) { minutes[p1] = repeatValue + 20 + ri(rng, 20); minutes[p2] = Math.min(500, minutes[p1] + 25 + ri(rng, 25)); }
    } else {
      minutes[p1] = drawMinutes(180, 245);
      minutes[p2] = minutes[p1] + 35 + ri(rng, 45);
      if (d === 4) {
        // The forged express must be fast enough that trusting the note would
        // clear the route. Its queued receipt is what invalidates the excuse.
        minutes[botI] = drawMinutes(35, 95);
      } else {
        const hi = Math.max(111, minutes[p1] - 10);
        minutes[botI] = drawMinutes(110, hi);
        if (minutes[botI] >= minutes[p1]) minutes[botI] = minutes[p1] - 10;
      }
    }
  } else { // slow: fewer stops, yet the longer trip
    stops[p1] = 4; stops[p2] = 5; stops[botI] = 2 + ri(rng, 2);
    if (repeatValue !== null) {
      minutes[botI] = repeatValue;
      minutes[p2] = Math.max(150, repeatValue - 25 - ri(rng, 45));
      minutes[p1] = Math.max(110, minutes[p2] - 30 - ri(rng, 35));
    } else {
      minutes[p1] = drawMinutes(145, 215);
      minutes[p2] = minutes[p1] + 30 + ri(rng, 40);
      const lo = Math.min(500, minutes[p2] + 15);
      const hi = Math.min(500, lo + 80);
      minutes[botI] = drawMinutes(lo, hi);
      if (minutes[botI] <= minutes[p2]) minutes[botI] = Math.min(500, minutes[p2] + 15);
    }
  }
  // derived partner times are jittered clear of the machine file without
  // disturbing the ordering that makes the machine uniquely chargeable
  if (repeatValue === null) {
    if (shape === "slow") {
      minutes[p2] = clearDerived(minutes[p2], -1, minutes[p1] + 25, Math.max(minutes[p1] + 25, minutes[botI] - 15));
      minutes[p1] = clearDerived(minutes[p1], -1, 110, minutes[p2] - 25);
    } else {
      minutes[p2] = clearDerived(minutes[p2], 1, minutes[p1] + 25, 500);
      if (shape === "fast") minutes[p1] = clearDerived(minutes[p1], 1, Math.max(110, minutes[botI] + 10), minutes[p2] - 25);
    }
  } else {
    if (shape === "fast") {
      minutes[p1] = clearDerived(minutes[p1], 1, minutes[botI] + 10, 470);
      minutes[p2] = clearDerived(minutes[p2], 1, minutes[p1] + 25, 500);
    } else {
      minutes[p2] = clearDerived(minutes[p2], -1, 140, minutes[botI] - 10);
      minutes[p1] = clearDerived(minutes[p1], -1, 110, minutes[p2] - 25);
    }
  }
  [p1, p2].forEach((i) => usedMinutes.add(minutes[i]));

  // The false witness shares the machine's exact line and looks like a
  // corroborator at a glance. It is over-stopped and impossibly fast, but
  // unlike the machine's forgery its express note is genuine: once the note
  // is read it agrees with everyone. Citing it is therefore a wrong citation,
  // while the two slower witnesses still prove the machine's ordering break.
  if (shadowI >= 0) {
    stops[shadowI] = Math.min(8, stops[botI] + 1 + ri(rng, 2));
    const hi = Math.min(48, minutes[botI] - 10);
    minutes[shadowI] = drawMinutes(18, Math.max(18, hi));
  }

  // the remaining humans are ordinary. A decoy pair still obeys the route
  // law, so comparison — not line-counting — is what separates noise from proof.
  if (decoyPair.length) {
    const [a, b] = decoyPair;
    if (excused.get(a) === "route-express" || excused.get(b) === "route-express") {
      const fast = excused.get(a) === "route-express" ? a : b;
      const slow = fast === a ? b : a;
      // A real violation: more stops, dramatically faster. It is repaired only
      // by the express note on the fast row, so a player who ignores notes may
      // accuse a person; a player who only reads fields may miss the machine.
      stops[slow] = 2 + ri(rng, 2);
      stops[fast] = stops[slow] + 1 + ri(rng, 2);
      minutes[slow] = drawMinutes(180, 285);
      minutes[fast] = drawMinutes(18, 48);
    } else if (stops[a] !== stops[b]) {
      const low = stops[a] < stops[b] ? a : b;
      const high = low === a ? b : a;
      minutes[low] = drawMinutes(145, 260);
      minutes[high] = drawMinutes(minutes[low] + 25, minutes[low] + 95);
    } else {
      minutes[a] = drawMinutes(115, 430);
      minutes[b] = drawMinutes(115, 430);
    }
  }
  cases.forEach((_, i) => {
    if (minutes[i] === null) minutes[i] = drawMinutes(115, 430);
  });

  const receiptFor = (filed, mins) => {
    let extra = ri(rng, 11);
    let suffix = "";
    if (rng() < 0.35) {
      if (rng() < 0.5) suffix = " · resent ×2";
      else { suffix = " · queued"; extra += 15 + ri(rng, 45); }
    }
    return `rcvd ${fmtMin(filed + mins + extra)}${suffix}`;
  };

  const fileLat = new Set(mf.map((e) => e.tel && e.tel.latency).filter(Boolean));
  const usedOddLat = new Set();
  cases.forEach((c, i) => {
    const isBot = i === botI;
    let note = pick(rng, NEUTRAL_NOTES);
    if (!isBot && excused.has(i)) {
      const k = excused.get(i);
      if (k === "latency") {
        let v = 3 + ri(rng, 26), guard = 0;
        const taken = () => minutes.some((m, j) => j !== i && m === v);
        while ((usedOddLat.has(v) || taken()) && guard++ < 40) v = 3 + ri(rng, 26);
        usedOddLat.add(v);
        minutes[i] = v;
      }
      else if (k === "hops") stops[i] = 0;
      else if (k === "origin") origins[i] = "GATE 0";
      note = k === "route-express" ? EXCUSE_NOTES.latency : EXCUSE_NOTES[k];
    }
    const tel = {
      latency: `${minutes[i]}ms`,
      origin: origins[i],
      hops: `${stops[i]}`,
      receipt: receiptFor(subs[i].filedMin, minutes[i]),
      tells: [],
      note,
    };
    if (!isBot && excused.has(i) && excused.get(i) === "receipt")
      tel.receipt = `rcvd ${fmtMin(subs[i].filedMin)} · no delay`;
    if (isBot && d === 4) {
      // Night five: the machine has learned the clerk's vocabulary. The words
      // would clear the route; the queued receipt is the contradiction that
      // proves they are forged.
      note = EXCUSE_NOTES.latency;
    }
    if (!isBot && note === EXCUSE_NOTES.latency)
      tel.receipt = tel.receipt.replace(/ · queued/g, "");
    if (isBot && d === 4) {
      tel.receipt = tel.receipt.replace(/ · resent ×2| · queued/g, "") + " · queued";
    }
    tel.note = note;
    subs[i].tel = tel;
    subs[i].note = note;
  });

  attachEvidence(subs.map((s, i) => ({ ...s, card: cases[i].card })), mf)
  // attachEvidence above works on copies; re-run on the real objects so the
  // returned subs carry the evidence. Kept explicit for readability.
  const evSubs = subs.map((s, i) => ({ ...s, card: cases[i].card }));
  attachEvidence(evSubs, mf);
  evSubs.forEach((es, i) => { subs[i].tel = es.tel; });
  return subs;
}

function dealPostmarks(cases, d, machineFile, rng = Math.random) {
  // Cold open's two-paper orientation keeps the simpler deal. Night three is
  // the story negative-space night, night four the file negative-space night;
  // the other real nights use the relational route web.
  if (!cases || cases.length !== 5) return dealSimplePostmarks(cases, d, machineFile, rng);
  if (d === 2) return dealStoryNegativePostmarks(cases, d, machineFile, rng);
  if (d === 3) return dealFileNegativePostmarks(cases, d, machineFile, rng);
  return dealRelationalPostmarks(cases, d, machineFile, rng);
}

/* last call's ledger: five filings on the same paper the week taught —
 * the four humans fully normal for their card, the machine (row.bot)
 * carrying exactly one odd, unexcused field, seeded which. Grounds are
 * computed, never assumed: only the machine's row has any. */
function dealFinalePostmarks(rows, rng = Math.random) {
  const tonight = new Set();
  const drawLat = (lo, hi) => {
    let v, guard = 0;
    do { v = `${lo + ri(rng, hi - lo + 1)}ms`; guard++; } while (tonight.has(v) && guard < 300);
    if (tonight.has(v)) { let b = lo; while (tonight.has(`${b}ms`)) b++; v = `${b}ms`; }
    tonight.add(v);
    return v;
  };
  return rows.map((row) => {
    // the receipt answers the FILED time printed on the ledger row
    const filedMin = parseMin(row.ts) !== null ? parseMin(row.ts) : 40 + ri(rng, 500);
    const indoor = (row.tags || {}).setting !== "outdoor";
    const tel = {
      latency: drawLat(110, 329),
      origin: indoor ? `EXT GATE ${1 + ri(rng, 6)}` : `STREET BOX ${1 + ri(rng, 6)}`,
      hops: `${1 + ri(rng, 5)}`,
      receipt: `rcvd ${fmtMin(filedMin + 1 + ri(rng, 9))}` +
        (rng() < 0.35 ? (rng() < 0.5 ? " · resent ×2" : " · queued") : ""),
      tells: [],
    };
    const note = pick(rng, NEUTRAL_NOTES);
    if (row.bot) {
      const k = pick(rng, TEL_KEYS);
      if (k === "latency") tel.latency = `${3 + ri(rng, 26)}ms`;
      else if (k === "origin") tel.origin = "GATE 0";
      else if (k === "hops") tel.hops = "0";
      else tel.receipt = `rcvd ${fmtMin(filedMin)} · no delay`;
    }
    tel.tells = grounds(row, filedMin, tel, note, []);
    return { filedMin, tel, note };
  });
}

/* ---------- the P.S. on the back (story bible, approved build spec) ----------
 * Flavour only: a P.S. is never evidence and never needed to solve a
 * paper. It appears only after a stamp lands. */
const PS = {
  MARA: ["New boy burned the first tray. Kept him anyway.",
    "Flour is up again. I'm not raising the bread.",
    "Double shift tomorrow. If I'm late with this, I'm sorry.",
    "He got the tray right today. I didn't say anything. He knew.",
    "Saving you a loaf. I don't know your name."],
  OKO: ["Nothing biting. Stayed anyway.",
    "The harbour light is out again. Nobody fixes what machines don't use.",
    "Weather coming. Going out once more before it does.",
    "My father's boat. I still say 'his'.",
    "If the pier goes, I'll send from wherever the water is."],
  JUN: ["Dad ate two bowls. Writing it down so I remember.",
    "He called me by my mother's name. I answered.",
    "Surgery is Thursday. I'll send from the ward if they let me.",
    "He asked who reads these. I said somebody does.",
    "He's home. Soup tonight. Thank you for reading."],
  TESS: ["Walked to the river and back. Forty years, same bench.",
    "Is it Tuesday? I've written Tuesday.",
    "The door took three tries tonight. It knows me. It's only slow.",
    "Someone waved from the bakery. I waved back in case it was for me.",
    "If I forget to send, it isn't because I've gone. Check the bench."],
  VALE: ["Third floor light is still on. I leave it.",
    "You have my old chair. The left arm is loose.",
    "I read these for nineteen years. Then they asked me to send one.",
    "It isn't hard to tell us apart. It's hard to want to.",
    "Whatever you sign tomorrow, sign it as yourself."],
};
/* the machine writes in someone's name — a little too tidy */
const PS_MACHINE = {
  MARA: "The bread was made. I am told it was good.",
  OKO: "The water was observed for the usual number of hours.",
  JUN: "He is the same. I am told that is good news.",
  TESS: "The bench was visited. It was the correct bench.",
  VALE: "The light was left on, as he would.",
};
/* the night after their name was used — waved through */
const PS_AFTER_COVERED = {
  MARA: "Somebody sent for me yesterday. I was asleep on the flour. Still got paid.",
  OKO: "I was out past the breakwater. Came back on the Register. How?",
  JUN: "I was at the hospital. Who sent in my name?",
  TESS: "They say I sent Tuesday. I don't think I did. The door opened anyway.",
  VALE: "It sent as me. It got the light right.",
};
/* the night after their name was used — and it was caught */
const PS_AFTER_MISSED = {
  MARA: "Missed my night. I was asleep on the flour. They docked me. Fair.",
  OKO: "Missed a night past the breakwater. Slept on the boat. The door wouldn't have me.",
  JUN: "I was at the hospital. My door stayed shut till morning. Something tried to send for me, they said.",
  TESS: "The door wouldn't open last night. A neighbour let me in. Did I forget to send?",
  VALE: "It tried to send as me and you caught it. Good. I'd have caught it too.",
};
/* which line, for regular R on night index d:
 * 1. tonight's paper is the machine's -> PS_MACHINE[R]
 * 2. the machine used R's name last night -> PS_AFTER_COVERED (waved) or
 *    PS_AFTER_MISSED (caught)
 * 3. else -> PS[R][d] */
function psLine(regular, nightIndex, { isMachine = false, usedLastNight = false, caughtLastNight = false } = {}) {
  if (isMachine) return PS_MACHINE[regular] || "";
  if (usedLastNight) return (caughtLastNight ? PS_AFTER_MISSED : PS_AFTER_COVERED)[regular] || "";
  return (PS[regular] || [])[nightIndex] || "";
}

const api = {
  makeRng, passes, check, nearMiss, failKeys,
  deal, extraRuling, auditSet, ATTR_KEYS,
  critText, riddleFor, pickCulprit, buildFinale, genDays,
  FORGE_FIELDS, FORGE_TIERS, FORGE_SUSPICION, FORGE_GRANT, FORGE_CAP, FORGE_SAY,
  FORGE_THRESHOLD, forgeSuspicion, forgeJudge,
  TEL_KEYS, TEL_LABELS, TYPICAL, NEUTRAL_NOTES, EXCUSE_NOTES, NIGHT_MEMO,
  fmtMin, clock, say, oddField, grounds, explainGround, nightFaces, dealPostmarks, dealFinalePostmarks,
  receiptQueued, expressNoteValid,
  routeConsistentPair, routeConsistentSet, routeSuspects, relationalEvidence, explainEvidence,
  PS, PS_MACHINE, PS_AFTER_COVERED, PS_AFTER_MISSED, psLine,
};
if (typeof module !== "undefined" && module.exports) module.exports = api;
if (root) root.NIGHT_SHIFT_LOGIC = api;
})(typeof window !== "undefined" ? window : null);
