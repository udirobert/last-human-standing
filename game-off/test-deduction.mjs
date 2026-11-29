/* test-deduction.mjs — the tell system is a deduction, not a lookup.
 * Plain node, no jsdom. Hammers the relational docket generator over
 * 2000 seeds x 5 nights with the machine's file accumulating night to night.
 *
 * Proves:
 *  (i)    route nights have a unique route suspect and it is the machine
 *  (ii)   every relational accusation has at least two valid human corroborators
 *  (iii)  selective corroboration is real: night five always adds a same-line
 *         human express witness that looks citable but does not prove the break
 *  (iv)   no human filing carries chargeable evidence
 *  (v)    a reconciling reader using routes, notes, stories and the file catches 5/5
 *  (vi)   night three is story-only negative space
 *  (vii)  night four is file-only negative space: consistent routes, no story
 *         contradiction, exactly one machine-repeat ground
 *  (viii) night-five forged express is necessary: trusting the note clears the
 *         machine, while validating it against the queued receipt exposes it
 *  (ix)   an isolated absolute-value scanner never catches a machine
 * Run: node test-deduction.mjs */
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const dir = dirname(fileURLToPath(import.meta.url));
globalThis.window = {};
const run = (f) => new Function("window", "module", readFileSync(join(dir, f), "utf8"));
run("riddles.js")(globalThis.window, { exports: {} });
const mod = { exports: {} };
new Function("window", "module", readFileSync(join(dir, "logic.js"), "utf8"))
  (globalThis.window, mod);
const LOGIC = mod.exports;
const { CARDS, DAYS } = globalThis.window.NIGHT_SHIFT_DATA;

const N = 2000;
const KEYS = ["latency", "origin", "hops", "receipt"];
const EXCUSES = new Set(Object.values(LOGIC.EXCUSE_NOTES));
let failures = 0;
const assert = (cond, msg) => { if (!cond) { failures++; if (failures < 15) console.error("FAIL:", msg); } };
const latMs = (v) => {
  const m = /^([\d.]+)ms$/.exec(v || "");
  return m ? parseFloat(m[1]) : null;
};
const originMatchesStory = (card, origin) => {
  const indoor = !card || !card.tags || card.tags.setting !== "outdoor";
  return indoor ? /^EXT GATE /.test(origin) : /^STREET BOX /.test(origin);
};
const stripQueued = (tels) => tels.map((t) => ({ ...t, receipt: (t.receipt || "").replace(/ · queued/g, "") }));

let readerPerfect = 0, scannerPerfect = 0, scannerCut = 0, scannerMisses = 0, machines = 0;
let alwaysHumanCut = 0;
const excusedCounts = [0, 0, 0, 0, 0];
const routeTypes = { "route-copy": 0, "route-inversion": 0 };
const firstEvidenceTypes = [[], [], [], [], []];
const seats = [0, 0, 0, 0, 0];
const corroboratorCounts = [];
let repeatN = 0, repeatOK = 0, copyN = 0, copyExact = 0;
let routeDecoyN = 0, blindDecoySolves = 0, forgedExpressN = 0;
let routeOnlyCaught = 0, routeOnlyNegativeMisses = 0;
let trustNoteCaught = 0, trustNoteNight5Misses = 0;
let fileBlindNight4Misses = 0;

let storyConsistentN = 0, storyEvidenceN = 0, storyExpressDecoyN = 0, storySharedLineN = 0, storyBlindExpressN = 0;
let fileConsistentN = 0, fileOnlyEvidenceN = 0, fileExpressDecoyN = 0, fileSharedLineN = 0, fileBlindExpressN = 0, fileStoryCleanN = 0;
let selectiveN = 0, selectiveValidN = 0;
const selectiveByNight = [0, 0, 0, 0, 0];
let night5QueuedMachineN = 0, night5FastMachineN = 0, night5ReceiptKeyN = 0, night5HumanQueuedExpressN = 0;

for (let seed = 0; seed < N; seed++) {
  const machineFile = [];
  let readerCaught = 0, readerStrikes = 0;
  let scannerStrikes = 0, scannerCaught = 0;
  let ahStrikes = 0, ahCutNight = -1;

  for (let d = 0; d < 5; d++) {
    const day = DAYS[d].amend ? { ...DAYS[d], amend: null } : DAYS[d];
    const { cases } = LOGIC.auditSet(CARDS, day, d, null, LOGIC.makeRng(`t${seed}|${d}|audit`));
    const marks = LOGIC.dealPostmarks(cases, d, machineFile, LOGIC.makeRng(`t${seed}|${d}|times`));
    assert(marks.length === cases.length, `s${seed} d${d}: marks/cases length`);

    const botI = cases.findIndex((c) => c.bot);
    seats[botI]++;
    machines++;
    const tels = marks.map((m) => m.tel);
    const rel = LOGIC.relationalEvidence(tels);
    const suspects = LOGIC.routeSuspects(tels);
    const stripped = tels.map((t) => ({ ...t, note: undefined }));
    const noteTrustingTels = stripQueued(tels);
    const noteTrustingRel = LOGIC.relationalEvidence(noteTrustingTels);
    const botEvidence = marks[botI].tel.evidence || [];
    firstEvidenceTypes[d].push(botEvidence[0] ? botEvidence[0].type : "none");

    // (i)/(vi)/(vii) the weekly signatures are distinct. Nights one, two and
    // five are route nights. Night three and night four are negative-space
    // nights: the whole route web agrees once valid notes are read.
    if (d === 0 || d === 1 || d === 4) {
      assert(rel, `s${seed} d${d}: no relational evidence`);
      assert(suspects.length === 1 && suspects[0] === botI,
        `s${seed} d${d}: route suspects ${suspects}, bot ${botI}`);
      assert(rel && rel.index === botI, `s${seed} d${d}: relational evidence does not charge bot`);
      if (d === 0)
        assert(botEvidence.length === 1 && botEvidence[0].type === "route-copy",
          `s${seed} d${d}: night-one evidence is not exactly route-copy: ${JSON.stringify(botEvidence)}`);
      if (d === 1)
        assert(botEvidence.length === 1 && (botEvidence[0].type === "route-copy" || botEvidence[0].type === "route-inversion"),
          `s${seed} d${d}: night-two evidence is not exactly route evidence: ${JSON.stringify(botEvidence)}`);
      if (d === 4)
        assert(botEvidence.length === 2 && botEvidence[0].type === "route-inversion" &&
          botEvidence[0].keys.join(",") === "receipt,latency,hops" && botEvidence[1].type === "absolute",
          `s${seed} d${d}: night-five evidence is not exactly forged route + fast latency: ${JSON.stringify(botEvidence)}`);
    } else {
      assert(!rel, `s${seed} d${d}: negative-space night unexpectedly has relational evidence`);
      assert(LOGIC.routeConsistentSet(tels), `s${seed} d${d}: negative-space route web is not consistent`);
    }

    if (d === 2) {
      const ev = botEvidence;
      assert(ev.length === 1 && ev[0].type === "story-contradiction" && ev[0].keys.join(",") === "origin",
        `s${seed} d${d}: night-three machine evidence is not exactly story/origin: ${JSON.stringify(ev)}`);
      if (LOGIC.routeConsistentSet(tels)) storyConsistentN++;
      if (ev.length === 1 && ev[0].type === "story-contradiction") storyEvidenceN++;
      if (marks.some((m, i) => !cases[i].bot && m.tel.origin === tels[botI].origin)) storySharedLineN++;
    }

    if (d === 3) {
      repeatN++;
      const ev = botEvidence;
      const repeatInFile = machineFile.some((e) => e.tel.latency === marks[botI].tel.latency);
      if (repeatInFile) repeatOK++;
      assert(repeatInFile, `s${seed} d${d}: machine-repeat is not genuinely in the file`);
      assert(ev.length === 1 && ev[0].type === "machine-repeat" && ev[0].keys.join(",") === "latency",
        `s${seed} d${d}: night-four evidence is not exactly machine-repeat: ${JSON.stringify(ev)}`);
      assert(originMatchesStory(cases[botI].card, tels[botI].origin),
        `s${seed} d${d}: night-four machine origin contradicts its story`);
      if (LOGIC.routeConsistentSet(tels)) fileConsistentN++;
      if (ev.length === 1 && ev[0].type === "machine-repeat") fileOnlyEvidenceN++;
      if (originMatchesStory(cases[botI].card, tels[botI].origin)) fileStoryCleanN++;
      if (marks.some((m, i) => !cases[i].bot && m.tel.origin === tels[botI].origin)) fileSharedLineN++;
    }

    // (ii)/(iii) corroboration is both sufficient and selective. The valid
    // witnesses are mutually consistent humans that contradict the machine.
    // A same-line express human may look citable, but its valid note means it
    // does not contradict the machine and is therefore a wrong citation.
    if (rel) {
      routeTypes[rel.type]++;
      corroboratorCounts.push(rel.others.length);
      assert(rel.others.length >= 2, `s${seed} d${d}: only ${rel.others.length} corroborators`);
      rel.others.forEach((j) => {
        assert(!cases[j].bot, `s${seed} d${d}: corroborator ${j} is the machine`);
        assert(tels[j].origin === tels[botI].origin, `s${seed} d${d}: corroborator line differs`);
        assert(!LOGIC.routeConsistentPair(tels[botI], tels[j]),
          `s${seed} d${d}: corroborator ${j} does not contradict machine`);
      });
      for (let a = 0; a < rel.others.length; a++)
        for (let b = a + 1; b < rel.others.length; b++)
          assert(LOGIC.routeConsistentPair(tels[rel.others[a]], tels[rel.others[b]]),
            `s${seed} d${d}: corroborators contradict each other`);
      if (rel.type === "route-copy") {
        copyN++;
        if (rel.others.some((j) => tels[j].latency === tels[botI].latency)) copyExact++;
      }

      const falseWitnesses = marks.map((m, i) => ({ m, i }))
        .filter(({ m, i }) => !cases[i].bot && tels[i].origin === tels[botI].origin && !rel.others.includes(i))
        .map(({ i }) => i);
      if ((d === 1 || d === 4) && falseWitnesses.length !== 1)
        assert.fail(`s${seed} d${d}: selective night has ${falseWitnesses.length} false witnesses`);
      if (falseWitnesses.length) {
        selectiveN++;
        selectiveByNight[d]++;
        assert(falseWitnesses.length === 1, `s${seed} d${d}: ${falseWitnesses.length} false witnesses`);
        const j = falseWitnesses[0];
        const validShape = marks[j].note === LOGIC.EXCUSE_NOTES.latency &&
          latMs(tels[j].latency) < 110 &&
          !LOGIC.receiptQueued(tels[j]) &&
          LOGIC.routeConsistentPair(tels[botI], tels[j]) &&
          !LOGIC.routeConsistentPair(stripped[botI], stripped[j]);
        assert(validShape, `s${seed} d${d}: false witness ${j} is not a genuine express same-line decoy`);
        if (validShape) selectiveValidN++;
      }
    }

    // field-level oddity mirror remains coherent for absolute baselines
    const typOdd = {
      latency: (t) => { const x = /^([\d.]+)ms$/.exec(t.latency); return !!x && +x[1] < 110; },
      origin: (t) => t.origin === "GATE 0",
      hops: (t) => parseInt(t.hops, 10) < 1,
      receipt: (t, f) => { const x = /\+(\d+)h(\d+)m/.exec(t.receipt); return !!x && (+x[1]) * 60 + (+x[2]) <= f; },
    };
    let excused = 0;
    const humanLat = new Set();
    marks.forEach((m, i) => {
      for (const k of KEYS)
        assert(typOdd[k](m.tel, m.filedMin) === LOGIC.oddField(k, m.tel, m.filedMin),
          `s${seed} d${d}: TYPICAL/oddField disagree on ${k}=${m.tel[k]}`);

      // (iv) all chargeable evidence belongs to the machine. Humans may be
      // odd only inside the excuse system, never chargeable.
      const hasEvidence = (m.tel.evidence || []).length > 0;
      assert(hasEvidence === !!cases[i].bot,
        `s${seed} d${d}: evidence on ${cases[i].bot ? "machine" : "human"} row ${i}`);
      if (!cases[i].bot) {
        assert(!machineFile.some((e) => e.tel.latency === m.tel.latency),
          `s${seed} d${d}: human latency ${m.tel.latency} repeats machine file`);
        assert(!humanLat.has(m.tel.latency), `s${seed} d${d}: two humans share exact latency`);
        humanLat.add(m.tel.latency);
      }
      if (!cases[i].bot && EXCUSES.has(m.note)) {
        excused++;
        const k = KEYS.find((kk) => m.note === LOGIC.EXCUSE_NOTES[kk]);
        assert(k && LOGIC.oddField(k, m.tel, m.filedMin),
          `s${seed} d${d}: excuse note '${m.note}' on a normal ${k} field`);
      }
    });
    excusedCounts[d] += excused;
    assert(excused === [0, 1, 1, 1, 2][d], `s${seed} d${d}: wrong excused count`);

    // Express route decoys are real traps: strip the notes and they break a
    // line. On the negative-space nights the blind read points at the person,
    // not the machine; reading the note is what clears the web.
    const routeDecoy = marks.some((m, i) => !cases[i].bot &&
      m.note === LOGIC.EXCUSE_NOTES.latency &&
      LOGIC.oddField("latency", m.tel, m.filedMin) &&
      marks.some((x, j) => j !== i && !cases[j].bot && x.tel.origin === m.tel.origin &&
        !LOGIC.routeConsistentPair(stripped[i], stripped[j])));
    if (routeDecoy) {
      routeDecoyN++;
      if (d === 2) storyExpressDecoyN++;
      if (d === 3) fileExpressDecoyN++;
      const blind = LOGIC.routeSuspects(stripped);
      if (blind.length === 1 && blind[0] === botI) blindDecoySolves++;
      if ((d === 2 || d === 3) && blind.length === 1 && !cases[blind[0]].bot && marks[blind[0]].note === LOGIC.EXCUSE_NOTES.latency) {
        if (d === 2) storyBlindExpressN++;
        else fileBlindExpressN++;
      }
    }

    // (viii) the final night's express words are fast enough to trust — and
    // false only because the receipt says the filing queued. No human ever
    // carries that combination.
    if (d === 4) {
      const bm = marks[botI];
      assert(bm.note === LOGIC.EXCUSE_NOTES.latency, `s${seed} d${d}: machine lacks forged express note`);
      assert(LOGIC.receiptQueued(bm.tel), `s${seed} d${d}: forged express receipt is not queued`);
      assert(latMs(bm.tel.latency) !== null && latMs(bm.tel.latency) < 110,
        `s${seed} d${d}: forged express is not fast enough to trust`);
      assert(rel && rel.keys.includes("receipt"), `s${seed} d${d}: forged receipt is not an accusation entry`);
      if (bm.note === LOGIC.EXCUSE_NOTES.latency) forgedExpressN++;
      if (LOGIC.receiptQueued(bm.tel)) night5QueuedMachineN++;
      if (latMs(bm.tel.latency) < 110) night5FastMachineN++;
      if (rel && rel.keys.includes("receipt")) night5ReceiptKeyN++;
      marks.forEach((m, i) => {
        if (!cases[i].bot && m.note === LOGIC.EXCUSE_NOTES.latency && LOGIC.receiptQueued(m.tel))
          night5HumanQueuedExpressN++;
      });
    }

    // Reader bots. The reconciling reader uses public laws, not the attached
    // evidence object: relational routes when they exist, story reconciliation
    // on night three, and exact file repetition on night four. The note-trusting
    // reader accepts express words without validating the receipt; it must
    // miss every night-five machine. The file-blind reader must miss night four.
    if (rel && rel.index === botI) {
      readerCaught++;
      routeOnlyCaught++;
    } else if (d === 2) {
      const storySuspects = marks.map((m, i) => ({ m, i })).filter(({ m, i }) =>
        !originMatchesStory(cases[i].card, m.tel.origin)).map(({ i }) => i);
      assert(storySuspects.length === 1 && storySuspects[0] === botI,
        `s${seed} d${d}: public story-law suspects ${storySuspects}, bot ${botI}`);
      if (storySuspects[0] === botI) readerCaught++;
      else readerStrikes++;
      routeOnlyNegativeMisses++;
    } else if (d === 3) {
      const fileLat = new Set(machineFile.map((e) => e.tel.latency));
      const repeatSuspects = marks.map((m, i) => fileLat.has(m.tel.latency) ? i : -1).filter((i) => i >= 0);
      assert(repeatSuspects.length === 1 && repeatSuspects[0] === botI,
        `s${seed} d${d}: public file-law suspects ${repeatSuspects}, bot ${botI}`);
      if (repeatSuspects[0] === botI) readerCaught++;
      else readerStrikes++;
      routeOnlyNegativeMisses++;
      fileBlindNight4Misses++;
    } else {
      readerStrikes++;
    }

    if (noteTrustingRel && noteTrustingRel.index === botI) trustNoteCaught++;
    else if (d === 4) trustNoteNight5Misses++;

    const absoluteGrounds = (m) => KEYS.filter((k) => {
      if (k === "origin") return m.tel.origin === "GATE 0" && m.note !== LOGIC.EXCUSE_NOTES.origin;
      if (k === "receipt") return LOGIC.oddField(k, m.tel, m.filedMin) && m.note !== LOGIC.EXCUSE_NOTES.receipt;
      if (k === "latency") return LOGIC.oddField(k, m.tel, m.filedMin) && m.note !== LOGIC.EXCUSE_NOTES.latency;
      return LOGIC.oddField(k, m.tel, m.filedMin) && m.note !== LOGIC.EXCUSE_NOTES.hops;
    });
    marks.forEach((m, i) => {
      const local = absoluteGrounds(m);
      const isBot = !!cases[i].bot;
      if (local.length) { if (isBot) scannerCaught++; else scannerStrikes++; }
      else if (isBot) { scannerStrikes++; scannerMisses++; }
      if (isBot) ahStrikes++;
    });
    if (ahCutNight < 0 && ahStrikes >= 3) ahCutNight = d;

    machineFile.push({ night: d + 1, face: "X", tel: marks[botI].tel });
  }

  // (v)
  if (readerCaught === 5 && readerStrikes === 0) readerPerfect++;
  else assert(false, `s${seed}: reconciling READER ${readerCaught}/5`);
  if (scannerCaught === 5 && scannerStrikes === 0) scannerPerfect++;
  if (scannerStrikes >= 3) scannerCut++;
  if (ahCutNight >= 0 && ahCutNight <= 2) alwaysHumanCut++;
  else assert(false, `s${seed}: ALWAYS-HUMAN cut on night ${ahCutNight + 1}`);
}

// Overtime rules are generated rather than hand-authored, including simple
// one-criterion rules where nearly every same-setting card passes. The night
// ladder must survive those card pools too: the hidden legacy pass count may
// stretch, but the public postmark evidence may not deform.
const OT_WEEKS = 25;
let overtimeSelective = 0;
for (let w = 0; w < OT_WEEKS; w++) {
  const days = LOGIC.genDays(LOGIC.makeRng(`otd${w}|days`), CARDS);
  const machineFile = [];
  for (let d = 0; d < 5; d++) {
    const day = days[d].amend ? { ...days[d], amend: null } : days[d];
    const { cases } = LOGIC.auditSet(CARDS, day, d, null, LOGIC.makeRng(`otd${w}|${d}|audit`));
    const marks = LOGIC.dealPostmarks(cases, d, machineFile, LOGIC.makeRng(`otd${w}|${d}|times`));
    const botI = cases.findIndex((c) => c.bot);
    const ev = marks[botI].tel.evidence || [];
    if (d === 0) assert(ev.length === 1 && ev[0].type === "route-copy", `ot${w} d${d}: bad night-one evidence ${JSON.stringify(ev)}`);
    if (d === 1) assert(ev.length === 1 && (ev[0].type === "route-copy" || ev[0].type === "route-inversion"), `ot${w} d${d}: bad night-two evidence ${JSON.stringify(ev)}`);
    if (d === 2) assert(ev.length === 1 && ev[0].type === "story-contradiction", `ot${w} d${d}: bad night-three evidence ${JSON.stringify(ev)}`);
    if (d === 3) {
      assert(ev.length === 1 && ev[0].type === "machine-repeat", `ot${w} d${d}: bad night-four evidence ${JSON.stringify(ev)}`);
      assert(machineFile.some((e) => e.tel.latency === marks[botI].tel.latency), `ot${w} d${d}: overtime repeat not in file`);
    }
    if (d === 4) {
      assert(ev.length === 2 && ev[0].type === "route-inversion" && ev[1].type === "absolute",
        `ot${w} d${d}: bad night-five evidence ${JSON.stringify(ev)}`);
      assert(marks[botI].note === LOGIC.EXCUSE_NOTES.latency && LOGIC.receiptQueued(marks[botI].tel),
        `ot${w} d${d}: overtime forged express is not queued`);
    }
    if ((d === 1 || d === 4) && ev[0]) {
      const rel = LOGIC.relationalEvidence(marks.map((m) => m.tel));
      const falseWitnesses = marks.filter((m, i) => !cases[i].bot && m.tel.origin === marks[botI].tel.origin && rel && !rel.others.includes(i));
      assert(falseWitnesses.length === 1, `ot${w} d${d}: overtime selective witness count ${falseWitnesses.length}`);
      overtimeSelective++;
    }
    marks.forEach((m, i) => {
      assert((m.tel.evidence || []).length === 0 || i === botI,
        `ot${w} d${d}: chargeable evidence on human row ${i}`);
    });
    machineFile.push({ night: d + 1, face: "X", tel: marks[botI].tel });
  }
}

const typeCount = (d, type) => firstEvidenceTypes[d].filter((t) => t === type).length;
console.log(`${N} seeds x 5 nights:`);
console.log(`  reconciling reader perfect weeks: ${readerPerfect}/${N}`);
console.log(`  weekly first-evidence signatures: n1 route-copy ${typeCount(0, "route-copy")}/${N} · n2 route ${typeCount(1, "route-copy") + typeCount(1, "route-inversion")}/${N} · n3 story ${typeCount(2, "story-contradiction")}/${N} · n4 file ${typeCount(3, "machine-repeat")}/${N} · n5 inversion ${typeCount(4, "route-inversion")}/${N}`);
console.log(`  night-three negative space: consistent ${storyConsistentN}/${N} · story-only evidence ${storyEvidenceN}/${N} · express scent ${storyExpressDecoyN}/${N} · machine shares a line ${storySharedLineN}/${N} · note-blind scent is the express human ${storyBlindExpressN}/${N}`);
console.log(`  night-four file-only space: consistent ${fileConsistentN}/${N} · repeat-only evidence ${fileOnlyEvidenceN}/${N} · repeat genuine ${repeatOK}/${repeatN} · story-clean ${fileStoryCleanN}/${N} · express scent ${fileExpressDecoyN}/${N} · machine shares a line ${fileSharedLineN}/${N} · note-blind scent is the express human ${fileBlindExpressN}/${N}`);
console.log(`  readers: route-only catches ${routeOnlyCaught}/${N * 5} · negative-space misses ${routeOnlyNegativeMisses}/${N * 2} · file-blind night-four misses ${fileBlindNight4Misses}/${N}`);
console.log(`  note-trusting reader: catches ${trustNoteCaught}/${N * 5} · night-five misses ${trustNoteNight5Misses}/${N}`);
console.log(`  night-five forgery: express ${forgedExpressN}/${N} · fast ${night5FastMachineN}/${N} · queued ${night5QueuedMachineN}/${N} · receipt-keyed ${night5ReceiptKeyN}/${N} · human queued-express ${night5HumanQueuedExpressN}`);
console.log(`  route split: copy ${routeTypes["route-copy"]} · inversion ${routeTypes["route-inversion"]}`);
console.log(`  corroborators/machine: min ${Math.min(...corroboratorCounts)} · avg ${(corroboratorCounts.reduce((a, b) => a + b, 0) / corroboratorCounts.length).toFixed(2)} · selective nights ${selectiveN} (${selectiveValidN} valid) · by night ${selectiveByNight.join("/")}`);
console.log(`  route-copy exact duplicate observed: ${copyExact}/${copyN}`);
console.log(`  excused humans/night ${excusedCounts.map((t) => (t / N).toFixed(2)).join(" ")}`);
console.log(`  express route decoys: ${routeDecoyN} · note-blind solves ${blindDecoySolves}`);
console.log(`  SCANNER perfect weeks: ${scannerPerfect}/${N}`);
console.log(`  SCANNER reaches 3 strikes: ${scannerCut}/${N}`);
console.log(`  SCANNER machines missed: ${scannerMisses}/${machines}`);
console.log(`  ALWAYS-HUMAN cut by night 3: ${alwaysHumanCut}/${N}`);
console.log(`  bot seat distribution: ${seats.map((n) => (n / (N * 5) * 100).toFixed(1) + "%").join(" ")}`);
console.log(`  overtime ladder: ${OT_WEEKS} generated weeks exact · selective witnesses ${overtimeSelective}/${OT_WEEKS * 2}`);

assert(readerPerfect === N, "reconciling reader must be perfect");
assert(scannerPerfect === 0, "single-card scanner had a perfect week");
assert(scannerCut / N > 0.9, "scanner should usually be cut by strike pressure");
assert(scannerMisses === machines, "isolated absolute scanner caught a machine");
assert(routeOnlyCaught === N * 3, "route-only reader should solve exactly nights one, two and five");
assert(routeOnlyNegativeMisses === N * 2, "route-only reader did not miss both negative-space nights");
assert(fileBlindNight4Misses === N, "file-blind reader did not miss every night-four machine");
assert(trustNoteCaught === N * 2, "note-trusting reader should solve only nights one and two");
assert(trustNoteNight5Misses === N, "note-trusting reader did not miss every night-five machine");
assert(typeCount(0, "route-copy") === N, "night one is not always route-copy first");
assert(typeCount(1, "route-copy") + typeCount(1, "route-inversion") === N, "night two is not always route-first");
assert(typeCount(2, "story-contradiction") === N, "night three is not always story-first");
assert(typeCount(3, "machine-repeat") === N, "night four is not always file-repeat first");
assert(typeCount(4, "route-inversion") === N, "night five is not always forged route-inversion first");
assert(storyConsistentN === N, "night-three route web is not always consistent");
assert(storyEvidenceN === N, "night-three machine is not always story-only evidence");
assert(storyExpressDecoyN === N, "night-three express scent is not guaranteed");
assert(storyBlindExpressN === N, "night-three note-blind reading does not point uniquely at the express human");
assert(storySharedLineN / N > 0.65, "night-three machine too rarely hides inside a human line");
assert(fileConsistentN === N, "night-four route web is not always consistent");
assert(fileOnlyEvidenceN === N, "night-four machine is not always repeat-only evidence");
assert(fileExpressDecoyN === N, "night-four express scent is not guaranteed");
assert(fileBlindExpressN === N, "night-four note-blind reading does not point uniquely at the express human");
assert(fileSharedLineN === N, "night-four machine does not always hide inside a human line");
assert(fileStoryCleanN === N, "night-four machine story does not always reconcile");
assert(repeatOK === repeatN, "night-four repetition is not always genuine");
assert(copyExact === copyN, "route-copy lacks an exact duplicate");
assert(routeDecoyN > N, "express route decoys are too rare to shape the week");
assert(blindDecoySolves === 0, "note-blind route reading still solves an express-decoy night");
assert(forgedExpressN === N, "night-five forged express is not guaranteed");
assert(night5FastMachineN === N, "night-five forged express is not fast enough to trust");
assert(night5QueuedMachineN === N, "night-five forged express receipt is not always queued");
assert(night5ReceiptKeyN === N, "night-five queued receipt cannot always be circled as evidence");
assert(night5HumanQueuedExpressN === 0, "a human carried the queued-express combination");
assert(selectiveValidN === selectiveN, "a selective same-line witness is malformed");
assert(selectiveByNight[4] === N, "night five does not always include a false same-line witness");
assert(selectiveByNight[1] === N, "night two does not always include a false same-line witness");
assert(overtimeSelective === OT_WEEKS * 2, "overtime selective witness count drifted");
assert(Math.min(...corroboratorCounts) >= 2, "a machine has fewer than two corroborators");
assert(seats.every((n) => n > N * 0.8 && n < N * 1.2), `bot seat distribution far from uniform: ${seats}`);

if (failures) {
  console.error(`${failures} FAILURES`);
  process.exit(1);
}
console.log("ALL PASS");
