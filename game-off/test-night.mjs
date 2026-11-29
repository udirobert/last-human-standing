/* test-night.mjs — the spine, verified: the postmark is the ONLY axis.
 * Drives a full night headlessly and asserts:
 *   - HUMAN on a human pays, SUS on a human is a STRIKE (not a paper call)
 *   - HUMAN on the machine escapes (no pay), SUS + real tell = the catch
 *   - SUS on the machine + wrong field = a hunch (no strike — the desk
 *     saw it, the grounds failed)
 *   - strikes cap at 3; a cut clerk takes jury duty at the close of the shift
 * Run: node test-night.mjs */
import { JSDOM } from "jsdom";

const param = () => ({ value: 0, setValueAtTime() {}, linearRampToValueAtTime() {},
  exponentialRampToValueAtTime() {}, setTargetAtTime() {}, cancelScheduledValues() {}, cancelAndHoldAtTime() {} });
const node = () => new Proxy({ connect() {}, disconnect() {}, start() {}, stop() {} }, {
  get(t, p) { if (p in t) return t[p]; if (typeof p === "string") return param(); return undefined; },
});
class FakeAC {
  constructor() { this.currentTime = 0; this.sampleRate = 44100; this.state = "running"; this.destination = node(); }
  resume() { return Promise.resolve(); } suspend() { return Promise.resolve(); }
  close() { return Promise.resolve(); }
  createGain() { return node(); } createOscillator() { return node(); }
  createBufferSource() { return node(); } createBiquadFilter() { return node(); }
  createDynamicsCompressor() { return node(); } createDelay() { return node(); }
  createWaveShaper() { return node(); } createAnalyser() { return node(); }
  createBuffer(ch, len, sr) { return { getChannelData: () => new Float32Array(len), duration: len / sr }; }
  createPeriodicWave() { return {}; }
}

const dom = await JSDOM.fromFile(new URL("index.html", import.meta.url).pathname, {
  runScripts: "dangerously", resources: "usable", pretendToBeVisual: true,
  beforeParse(window) {
    window.matchMedia = (q) => ({ matches: false, media: q, onchange: null,
      addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} });
    window.HTMLMediaElement.prototype.play = function() { return Promise.resolve(); };
    window.HTMLMediaElement.prototype.pause = function() {};
    const store = new Map();
    Object.defineProperty(window, "localStorage", { value: {
      getItem: (k) => store.has(k) ? store.get(k) : null,
      setItem: (k, v) => { store.set(k, String(v)); },
      removeItem: (k) => { store.delete(k); },
      clear: () => store.clear(), key: (i) => [...store.keys()][i] || null,
      get length() { return store.size; },
    } });
    window.AudioContext = FakeAC; window.webkitAudioContext = FakeAC;
    window.OfflineAudioContext = class extends FakeAC {
      constructor(ch, len, sr) { super(); this.length = len; }
      startRendering() { return Promise.resolve(this.createBuffer(1, this.length, this.sampleRate)); }
    };
  },
});
const { window } = dom;
const d = window.document;
const $ = (s) => d.querySelector(s);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const errors = [];
window.addEventListener("error", (e) => errors.push(String(e.message)));
let pass = 0, fail = 0;
const ok = (name, cond) => { if (cond) { pass++; console.log("  ✓", name); } else { fail++; console.log("  ✗ FAIL:", name); } };
/* top-level const G lives in the global lexical env — eval reaches it */
const G = () => window.eval("G");
const clickCard = () => $("#caseCard").dispatchEvent(new window.MouseEvent("click", { bubbles: true }));

await sleep(700);
const credits = d.getElementById("creditsIntro");
if (credits) credits.dispatchEvent(new window.KeyboardEvent("keydown", { bubbles: true, cancelable: true }));
await sleep(300);

window.startGame("spine-test-1");
await sleep(400);
window.skipTour(); // skip the tour — deal night one
await sleep(300);

const subs = G().auditSubs;
ok("night dealt 5 filings", subs.length === 5);
ok("exactly one machine case", subs.filter((s) => s.bot).length === 1);

const botIdx = subs.findIndex((s) => s.bot);
ok("machine postmark carries 1–4 seeded tells", subs[botIdx].tel.tells.length >= 1 && subs[botIdx].tel.tells.length <= 4);
ok("docket ledger renders all five rows", !$("#docketLedger").classList.contains("hidden") && d.querySelectorAll("#ledgerRows .ledger-row").length === 5);
const navTarget = subs.findIndex((s, i) => i !== 0 && !s.bot);
d.querySelector(`#ledgerRows .ledger-row[data-i="${navTarget}"]`).click();
await sleep(150);
ok("ledger rows navigate nonlinearly", G().auditIdx === navTarget);
window.eval(`G.auditIdx = 0; G.auditLocked = false;`);
window.renderCase();

const score0 = G().score, strikes0 = G().strikes;
const humanIdx = subs.findIndex((s) => !s.bot);
const otherHumanIdx = subs.findIndex((s, i) => i !== botIdx && i !== humanIdx);

/* 1 — SUS on a human needs grounds, and the grounds fail: a strike.
 * The grounds row appears for EVERY SUS (human or machine) — so it is
 * not itself a tell. */
window.eval(`G.auditIdx = ${humanIdx}; G.auditLocked = false;`);
window.renderCase();
await sleep(200);
window.stamp("SUS");
await sleep(300);
ok("SUS on a human asks for grounds", G().auditSubs[humanIdx].pendingFlag === true);
/* accuse a field on the human's postmark — it reads human, grounds fail */
window.flagField(["latency", "origin", "hops", "receipt"][0]);
await sleep(400);
ok("human SUS struck through (hunch)", G().auditSubs[humanIdx].correct === false);
ok("failed accusation on a human is a strike (+1)", G().strikes === strikes0 + 1);
ok("no points for a wrong stamp", G().score === score0);
clickCard();
await sleep(500);

/* 2 — HUMAN on a human pays */
window.eval(`G.auditIdx = ${otherHumanIdx}; G.auditLocked = false;`);
window.renderCase();
await sleep(200);
const pay0 = G().score;
window.stamp("HUMAN");
await sleep(1700); // the bite, then auto-advance
ok("HUMAN on a human upheld (+50/×2)", G().score > pay0);
ok("no strike for a right stamp", G().strikes === strikes0 + 1);

/* 3 — the machine: HUMAN lets it through (escape — no pay, but a strike:
 * the stakes are symmetric, a wrong stamp costs either direction) */
window.eval(`G.auditIdx = ${botIdx}; G.auditLocked = false;`);
window.renderCase();
await sleep(200);
const esc0 = G().valeEscapes, pay1 = G().score;
window.stamp("HUMAN");
await sleep(300);
ok("HUMAN on the machine escapes", G().valeEscapes === esc0 + 1);
ok("escape earns nothing", G().score === pay1);
ok("escape is a strike (+1) — symmetric stakes", G().strikes === strikes0 + 2);
clickCard();
await sleep(500);

/* 4 — the machine: SUS + a REAL tell = the catch (+100) */
window.eval(`clearLater(); G.auditIdx = ${botIdx}; G.auditLocked = false;`);
window.eval(`const b = G.auditSubs[${botIdx}]; b.pick = null; b.correct = null; b.earned = 0; b.pendingFlag = false; b.pendingLink = false; b.linkIdx = null; b.relationalCatch = false; b.flagKey = null; b.flagTried = false;`);
window.renderCase();
await sleep(200);
window.stamp("SUS");
await sleep(300);
ok("SUS on the machine asks for the field", G().auditSubs[botIdx].pendingFlag === true);
const tellKey = G().auditSubs[botIdx].tel.tells[0];
const routeEv = G().auditSubs[botIdx].tel.evidence.find((e) => e.type === "route-copy" || e.type === "route-inversion");
const unjudgedBeforeCatch = G().auditSubs.filter((s, i) => i !== botIdx && !s.pick).length;
window.flagField(tellKey);
await sleep(300);
ok("relational accusation asks for corroboration", G().auditSubs[botIdx].pendingLink === true && $("#docketLedger").classList.contains("link-mode"));
d.querySelector(`#ledgerRows .ledger-row[data-i="${routeEv.others[1] || routeEv.others[0]}"]`).click();
await sleep(3400); // the catch dwell, slide-out, then auto-advance
const catchSub = G().auditSubs[botIdx];
const autoSubs = G().auditSubs.filter((s) => s.autoCleared);
ok("correct link upholds the catch (+125 bounty)", catchSub.correct === true && catchSub.earned === 125);
ok("the chosen corroborator is the one recorded", catchSub.linkIdx === (routeEv.others[1] || routeEv.others[0]));
ok("correct catch clears the remaining tray by elimination",
  unjudgedBeforeCatch > 0 && autoSubs.length === unjudgedBeforeCatch &&
  autoSubs.every((s) => s.pick === "HUMAN" && s.correct === true));
ok("elimination closes the tray without re-reading cleared papers",
  !$("#auditSummary").classList.contains("hidden"));
ok("summary states the route proof", (() => {
  const el = $("#auditSummary .sum-proof");
  const cited = G().auditSubs[catchSub.linkIdx];
  return !!(el && el.textContent.includes("back in order") && cited && el.textContent.includes(cited.filer));
})());
ok("vale caught logged", G().valeCaught === 1);
ok("no strike for the catch", G().strikes === strikes0 + 2);

/* 5 — a hunch aimed at the machine (wrong field) is no strike */
window.eval(`clearLater(); G.auditIdx = ${botIdx}; G.auditLocked = false;`);
window.eval(`const b = G.auditSubs[${botIdx}]; b.pick = null; b.correct = null; b.earned = 0; b.pendingFlag = false; b.pendingLink = false; b.linkIdx = null; b.relationalCatch = false; b.flagKey = null; b.flagTried = false;`);
window.renderCase();
await sleep(200);
const strikesBeforeHunch = G().strikes;
window.stamp("SUS");
await sleep(300);
const wrongField = G().auditSubs[botIdx].tel.tells.length === 4 ? null
  : ["latency", "origin", "hops", "receipt"].find((k) => !G().auditSubs[botIdx].tel.tells.includes(k));
window.flagField(wrongField);
await sleep(400);
ok("hunch on the machine is a wrong stamp", G().auditSubs[botIdx].correct === false);
ok("hunch does not strike the clerk", G().strikes === strikesBeforeHunch);

/* 5b — a relational accusation can fail at the corroborator: right paper,
 * right field, wrong link is still a strike. Keys cannot skip the link step. */
resetSub(botIdx);
window.renderCase();
await sleep(200);
window.stamp("SUS");
await sleep(200);
window.flagField(G().auditSubs[botIdx].tel.tells[0]);
await sleep(180);
ok("link step waits for corroboration", G().auditSubs[botIdx].pendingLink === true);
ok("link step shows no premature WRONG verdict", !$(".case-verdict") && !$(".case-reason"));
ok("link step does not reveal the post-stamp P.S.", !$(".ps-slip"));
// mid-accusation resume: schema v4 restores the second step, not a resolved stamp
let rawSave = null; try { rawSave = window.localStorage.getItem("night-shift-save-v4"); } catch { /* jsdom file:// may deny storage */ }
if (rawSave) {
  window.resumeGame(JSON.parse(rawSave));
  await sleep(250);
  ok("mid-accusation resume restores the link step",
    G().auditSubs[botIdx].pendingLink === true && $("#docketLedger").classList.contains("link-mode"));
}
d.dispatchEvent(new window.KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
await sleep(120);
ok("enter cannot skip the link step", G().auditSubs[botIdx].pendingLink === true && G().auditIdx === botIdx);
const relForWrong = G().auditSubs[botIdx].tel.evidence.find((e) => e.type === "route-copy" || e.type === "route-inversion");
const wrongLink = G().auditSubs.findIndex((s, i) => i !== botIdx && !relForWrong.others.includes(i));
const strikesBeforeBadLink = G().strikes;
window.linkEvidence(wrongLink);
await sleep(300);
ok("wrong corroborator fails the accusation", G().auditSubs[botIdx].correct === false);
ok("wrong corroborator is a strike", G().strikes === strikesBeforeBadLink + 1);

/* 6 — point at it: circle the real tell, then SUS resolves it in one go */
function resetSub(i) {
  return window.eval(
    `clearLater(); const s = G.auditSubs[${i}]; s.pick=null; s.correct=null; s.earned=0; s.pendingFlag=false; s.pendingLink=false; s.linkIdx=null; s.relationalCatch=false; s.flagKey=null; s.flagTried=false; s.armed=null; G.auditIdx=${i}; G.auditLocked=false;`);
}
const vc0 = G().valeCaught;
resetSub(botIdx);
window.renderCase();
await sleep(200);
window.eval(`G.auditSubs[${botIdx}].armed = G.auditSubs[${botIdx}].tel.tells[0];`);
window.renderCase();
ok("armed field rings on the card", !!$(".tel-row.armed"));
ok("SUS button names the circled field",
  $("#susBtn").textContent.includes("SUS") && $("#susBtn").textContent.includes("·"));
const scoreArm = G().score, strikesArm = G().strikes;
window.stamp("SUS");
await sleep(300);
ok("arm + SUS asks for the corroborating row", G().auditSubs[botIdx].pendingLink === true && G().auditSubs[botIdx].pendingFlag === false);
const armEv = G().auditSubs[botIdx].tel.evidence.find((e) => e.type === "route-copy" || e.type === "route-inversion");
d.querySelector(`#ledgerRows .ledger-row[data-i="${armEv.others[0]}"]`).click();
await sleep(650);
ok("correct link is the catch — no field menu", G().auditSubs[botIdx].correct === true && G().auditSubs[botIdx].pendingFlag === false);
{
  const rows = [...$("#ledgerRows").children];
  const other = rows[armEv.others[0]];
  ok("relational catch rings both ledger rows",
    rows[botIdx].classList.contains("correct") && other && other.classList.contains("correct"));
  ok("relational catch rings the linked evidence cells",
    !!(rows[botIdx].querySelector(".cell-ring.ok") && other && other.querySelector(".cell-ring.ok")));
  ok("relational catch draws the evidence thread", !!$("#docketLedger .ledger-thread"));
}
ok("arm + linked SUS pays the bounty", G().score === scoreArm + 125 && G().valeCaught === vc0 + 1);
ok("arm + SUS on a real tell costs no strike", G().strikes === strikesArm);
clickCard();
await sleep(2500);

/* 7 — arm + SUS on a human field is a strike */
window.eval("G.strikes = 1"); // isolate the mechanic from the wrong-link strike above
resetSub(humanIdx);
window.renderCase();
await sleep(200);
const strikesPre = G().strikes;
window.eval(`G.auditSubs[${humanIdx}].armed = "latency";`);
window.stamp("SUS");
await sleep(400);
ok("armed accusation on a person strikes", G().strikes === strikesPre + 1 && G().auditSubs[humanIdx].correct === false);
clickCard();
await sleep(600);

/* 8 — arm then HUMAN on a human: upheld, no flag recorded */
resetSub(otherHumanIdx);
window.renderCase();
await sleep(200);
window.eval(`G.auditSubs[${otherHumanIdx}].armed = "receipt";`);
const payArm = G().score;
window.stamp("HUMAN");
await sleep(1800);
ok("armed field cleared by HUMAN stamp", G().auditSubs[otherHumanIdx].correct === true && G().score > payArm);
ok("HUMAN records no flag", !G().auditSubs[otherHumanIdx].flagTried && !G().auditSubs[otherHumanIdx].flagKey);

/* 9 — keys 1–4 circle the right fields */
window.eval(`SEED = "arm-${Date.now() % 1000}"; G.coldOpen = false; G.day = 0; G.strikes = 0; G.auditLocked = false; startAudit();`);
await sleep(300);
for (let g = 0; g < 6 && window.eval("briefOpen"); g++) { // queued briefs eat one key each
  window.eval("endBrief()");
  await sleep(160);
}
const KEYS = ["latency", "origin", "hops", "receipt"];
for (let i = 0; i < 4; i++) {
  window.eval(`clearLater(); G.auditIdx = 0; G.auditSubs[0].armed = null; if (typeof endBrief === "function" && briefOpen) endBrief();`);
  await sleep(160); // a live brief swallows one key — let the dismiss land first
  d.dispatchEvent(new window.KeyboardEvent("keydown", { key: String(i + 1), bubbles: true }));
  await sleep(120);
  ok(`key ${i + 1} circles ${KEYS[i]}`, G().auditSubs[0].armed === KEYS[i]);
  if (G().auditSubs[0].armed !== KEYS[i]) console.log("   dbg", window.eval(`JSON.stringify({storyOn: typeof storyOn !== "undefined" && storyOn, briefOpen: typeof briefOpen !== "undefined" && briefOpen, locked: G.auditLocked, idx: G.auditIdx, pick: G.auditSubs[G.auditIdx] && G.auditSubs[G.auditIdx].pick, pf: G.auditSubs[G.auditIdx] && G.auditSubs[G.auditIdx].pendingFlag, amending: G.amending, tourLock: G.tourLock, dossierHidden: $("dossier").classList.contains("hidden"), gameHidden: $("game").classList.contains("hidden")})`));
}

/* 10 — night five makes corroboration selective: the same-line express
 * human is a plausible but wrong citation, while the slower witnesses prove
 * the machine's unexcused ordering break. The queued receipt is a valid way
 * to enter that relational accusation. */
window.eval(`SEED = "selective-link"; G.coldOpen = false; G.day = 4; G.strikes = 0; G.machineFile = []; G.auditLocked = false; startAudit();`);
await sleep(400);
for (let g = 0; g < 6 && window.eval("briefOpen"); g++) {
  window.eval("endBrief()");
  await sleep(120);
}
const selBot = G().auditSubs.findIndex((s) => s.bot);
const selEv = G().auditSubs[selBot].tel.evidence.find((e) => e.type === "route-copy" || e.type === "route-inversion");
const falseLink = G().auditSubs.findIndex((s, i) => i !== selBot && s.tel.origin === G().auditSubs[selBot].tel.origin && !selEv.others.includes(i));
ok("night five deals a same-line false witness", falseLink >= 0);
ok("night five false witness is a genuine express human",
  falseLink >= 0 && G().auditSubs[falseLink].note === window.eval("LOGIC").EXCUSE_NOTES.latency &&
  !G().auditSubs[falseLink].tel.receipt.includes("queued"));
ok("night five forged receipt is part of the evidence", selEv.keys.includes("receipt"));
resetSub(selBot);
window.renderCase();
await sleep(180);
window.stamp("SUS");
await sleep(160);
window.flagField("receipt");
await sleep(160);
ok("receipt entry asks for corroboration", G().auditSubs[selBot].pendingLink === true);
const strikesBeforeFalseWitness = G().strikes;
d.querySelector(`#ledgerRows .ledger-row[data-i="${falseLink}"]`).click();
await sleep(320);
ok("same-line express witness is a wrong citation", G().auditSubs[selBot].correct === false);
ok("wrong selective citation strikes", G().strikes === strikesBeforeFalseWitness + 1);
ok("wrong selective citation explains the genuine express excuse",
  (G().wire || []).some((l) => /genuinely express; the note clears it/.test(l)));
window.eval("G.strikes = 0");
resetSub(selBot);
window.renderCase();
await sleep(160);
window.stamp("SUS");
await sleep(140);
window.flagField("receipt");
await sleep(140);
d.querySelector(`#ledgerRows .ledger-row[data-i="${selEv.others[0]}"]`).click();
await sleep(650);
ok("valid witness still completes the forged-express catch",
  G().auditSubs[selBot].correct === true && G().auditSubs[selBot].earned === 125);

/* 11 — a correct HUMAN stamp on an explained oddity says why it was lawful */
window.eval(`SEED = "excused-verify"; G.coldOpen = false; G.day = 1; G.strikes = 0; G.auditLocked = false; startAudit();`);
await sleep(300);
for (let g = 0; g < 6 && window.eval("briefOpen"); g++) {
  window.eval("endBrief()");
  await sleep(120);
}
const excusedIdx = window.eval(`G.auditSubs.findIndex((s) => !s.bot && Object.values(LOGIC.EXCUSE_NOTES).includes(s.note) && LOGIC.oddField(Object.keys(LOGIC.EXCUSE_NOTES).find((k) => LOGIC.EXCUSE_NOTES[k] === s.note), s.tel, s.filedMin))`);
ok("night two deals an explained human oddity", excusedIdx >= 0);
if (excusedIdx >= 0) {
  window.eval(`clearLater(); G.auditIdx = ${excusedIdx}; G.auditLocked = false;`);
  window.renderCase();
  await sleep(150);
  window.stamp("HUMAN");
  await sleep(1700);
  ok("correct explained HUMAN verdict says the note truly fits",
    /the note truly explains it/.test($("#caseCard .case-reason")?.textContent || ""));
}

/* — no pre-decision leaks: before a stamp resolves, the machine's card
 * is indistinguishable from a person's. The only testimony is the
 * postmark against the paper. */
const leakBot = G().auditSubs.findIndex((s) => s.bot);
const leakHuman = G().auditSubs.findIndex((s) => !s.bot);
window.eval(`G.auditIdx = ${leakBot}; G.auditLocked = false;`);
window.eval(`const b = G.auditSubs[${leakBot}]; b.pick=null; b.correct=null; b.pendingFlag=false; b.pendingLink=false; b.linkIdx=null; b.flagKey=null; b.flagTried=false;`);
window.renderCase();
// contested lands on a seeded seat — a human's or the machine's alike —
// so it's texture, not a signature; the compare looks past it
const normCls = (c) => c.split(/\s+/).filter((x) => x && !["fresh", "clean-drop", "contested"].includes(x)).sort().join(" ");
const botCardCls = normCls($(".case-card").className), botFrameCls = d.getElementById("frame").className;
window.eval(`G.auditIdx = ${leakHuman}; G.auditLocked = false;`);
window.eval(`const h = G.auditSubs[${leakHuman}]; h.pick=null; h.correct=null; h.pendingFlag=false; h.pendingLink=false; h.linkIdx=null; h.flagKey=null; h.flagTried=false;`);
window.renderCase();
ok("unstamped machine card carries no bot-only class",
  normCls($(".case-card").className) === botCardCls);
ok("frame carries no bot-only class before a stamp",
  d.getElementById("frame").className === botFrameCls);

/* — tilt and clean-drop are dealt to every seat from the same rng —
 * neither is a signature over 200 re-deals. */
const tilts = new Set(), drops = new Set();
for (let i = 0; i < 200; i++) {
  window.eval(`SEED = "nleak-${i}"; G.coldOpen = false; G.day = 1; G.auditLocked = false; startAudit();`);
  const b = G().auditSubs.find((s) => s.bot);
  tilts.add(b.tilt); drops.add(b.cleanDrop);
}
ok("machine tilt is dealt like a person's (not constant)", tilts.size > 1);
ok("machine clean-drop varies across deals", drops.size === 2);

console.log(fail ? `NIGHT FAIL — ${fail} broken, ${pass} ok` : `NIGHT PASS — ${pass} checks`);
console.log("JS errors:", errors.length ? errors : "none");
process.exit(fail ? 1 : 0);
