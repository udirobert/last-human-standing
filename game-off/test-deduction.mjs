/* test-deduction.mjs — the tell system is a deduction, not a lookup.
 * Plain node, no jsdom. Hammers the relational docket generator over
 * 2000 seeds x 5 nights with the machine's file accumulating night to night.
 *
 * Proves:
 *  (i)   every night has a unique route suspect and it is the machine
 *  (ii)  every relational accusation has at least two human corroborators
 *  (iii) no human filing carries chargeable evidence
 *  (iv)  a comparative reader using public network laws catches 5/5
 *  (v)   a single-card scanner never has a perfect week and misses most
 *        machines outright
 *  (vi)  night-four exact repetitions are genuinely in the machine file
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

let readerPerfect = 0, scannerPerfect = 0, scannerCut = 0, scannerMisses = 0, machines = 0;
let alwaysHumanCut = 0;
const excusedCounts = [0, 0, 0, 0, 0];
const routeTypes = { "route-copy": 0, "route-inversion": 0 };
const seats = [0, 0, 0, 0, 0];
const corroboratorCounts = [];
let repeatN = 0, repeatOK = 0, copyN = 0, copyExact = 0;
let routeDecoyN = 0, blindDecoySolves = 0, forgedExpressN = 0;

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

    // (i) the route web itself must point at exactly one row: the machine
    assert(rel, `s${seed} d${d}: no relational evidence`);
    assert(suspects.length === 1 && suspects[0] === botI,
      `s${seed} d${d}: route suspects ${suspects}, bot ${botI}`);
    assert(rel && rel.index === botI, `s${seed} d${d}: relational evidence does not charge bot`);

    // (ii) the corroboration is real: at least two human rows, same exact line,
    // mutually consistent with each other, each inconsistent with the machine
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

      // (iii) all chargeable evidence belongs to the machine. Humans may be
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

    // (vi) night four repeats the file exactly, while still sitting inside the
    // route contradiction rather than replacing it
    if (d === 3) {
      repeatN++;
      if (machineFile.some((e) => e.tel.latency === marks[botI].tel.latency)) repeatOK++;
    }

    // The express decoy is a real trap, not noise: strip the notes and the
    // route web no longer has a unique solution. Reading the clerk is what
    // repairs the human violation while leaving the machine exposed.
    const stripped = tels.map((t) => ({ ...t, note: undefined }));
    const routeDecoy = marks.some((m, i) => !cases[i].bot &&
      m.note === LOGIC.EXCUSE_NOTES.latency &&
      LOGIC.oddField("latency", m.tel, m.filedMin) &&
      marks.some((x, j) => j !== i && !cases[j].bot && x.tel.origin === m.tel.origin &&
        !LOGIC.routeConsistentPair(stripped[i], stripped[j])));
    if (routeDecoy) {
      routeDecoyN++;
      const blind = LOGIC.routeSuspects(stripped);
      if (blind.length === 1 && blind[0] === botI) blindDecoySolves++;
    }
    if (d === 4 && marks[botI].note === LOGIC.EXCUSE_NOTES.latency) {
      forgedExpressN++;
      assert(!LOGIC.oddField("latency", marks[botI].tel, marks[botI].filedMin),
        `s${seed} d${d}: forged express machine is genuinely express-fast`);
    }

    // bots under the game's strike pressure
    const publicRel = LOGIC.relationalEvidence(tels);
    if (publicRel && publicRel.index === botI) readerCaught++;
    else readerStrikes++;

    marks.forEach((m, i) => {
      const local = LOGIC.grounds(cases[i].card, m.filedMin, m.tel, m.note, machineFile);
      const isBot = !!cases[i].bot;
      if (local.length) { if (isBot) scannerCaught++; else scannerStrikes++; }
      else if (isBot) { scannerStrikes++; scannerMisses++; }
      if (isBot) ahStrikes++;
    });
    if (ahCutNight < 0 && ahStrikes >= 3) ahCutNight = d;

    machineFile.push({ night: d + 1, face: "X", tel: marks[botI].tel });
  }

  // (iv)/(v)
  if (readerCaught === 5 && readerStrikes === 0) readerPerfect++;
  else assert(false, `s${seed}: comparative READER ${readerCaught}/5`);
  if (scannerCaught === 5 && scannerStrikes === 0) scannerPerfect++;
  if (scannerStrikes >= 3) scannerCut++;
  if (ahCutNight >= 0 && ahCutNight <= 2) alwaysHumanCut++;
  else assert(false, `s${seed}: ALWAYS-HUMAN cut on night ${ahCutNight + 1}`);
}

console.log(`${N} seeds x 5 nights:`);
console.log(`  unique route suspect is the machine: ${readerPerfect}/${N} perfect weeks`);
console.log(`  route split: copy ${routeTypes["route-copy"]} · inversion ${routeTypes["route-inversion"]}`);
console.log(`  corroborators/machine: min ${Math.min(...corroboratorCounts)} · avg ${(corroboratorCounts.reduce((a, b) => a + b, 0) / corroboratorCounts.length).toFixed(2)}`);
console.log(`  route-copy exact duplicate observed: ${copyExact}/${copyN}`);
console.log(`  excused humans/night ${excusedCounts.map((t) => (t / N).toFixed(2)).join(" ")}`);
console.log(`  night-four repeat in file: ${repeatOK}/${repeatN}`);
console.log(`  express route decoys: ${routeDecoyN} · note-blind solves ${blindDecoySolves}`);
console.log(`  night-five forged express notes: ${forgedExpressN}/${N}`);
console.log(`  SCANNER perfect weeks: ${scannerPerfect}/${N}`);
console.log(`  SCANNER reaches 3 strikes: ${scannerCut}/${N}`);
console.log(`  SCANNER machines missed: ${scannerMisses}/${machines}`);
console.log(`  ALWAYS-HUMAN cut by night 3: ${alwaysHumanCut}/${N}`);
console.log(`  bot seat distribution: ${seats.map((n) => (n / (N * 5) * 100).toFixed(1) + "%").join(" ")}`);

assert(readerPerfect === N, "comparative reader must be perfect");
assert(scannerPerfect === 0, "single-card scanner had a perfect week");
assert(scannerCut / N > 0.9, "scanner should usually be cut by strike pressure");
assert(scannerMisses / machines > 0.5, "scanner must miss most relational machines");
assert(repeatOK === repeatN, "night-four repetition is not always genuine");
assert(copyExact === copyN, "route-copy lacks an exact duplicate");
assert(routeDecoyN > N, "express route decoys are too rare to shape the week");
assert(blindDecoySolves === 0, "note-blind route reading still solves an express-decoy night");
assert(forgedExpressN > N * 0.35, "night-five forged express camouflage is too rare");
assert(Math.min(...corroboratorCounts) >= 2, "a machine has fewer than two corroborators");
assert(seats.every((n) => n > N * 0.8 && n < N * 1.2), `bot seat distribution far from uniform: ${seats}`);

console.log(failures === 0 ? "ALL PASS" : `${failures} FAILURES`);
process.exit(failures ? 1 : 0);
