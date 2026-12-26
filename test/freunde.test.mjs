import test from "node:test";
import assert from "node:assert/strict";
import * as inhalt from "../inhalt.js";
import { verteile, bauePlan, pruefeEinrichtung, aendern } from "../freunde.js";
import { plusTage, tagesplan, streak, skillStand } from "../regeln.js";

const SKILLS = ["Front Lever", "Planche", "Handstand"];
const SPLITS = {
  ul: { 0: "Upper", 1: "Lower", 3: "Upper", 4: "Lower" },
  ppl: { 0: "Push", 2: "Pull", 4: "Beine" },
  gk: { 0: "Ganzkörper", 2: "Ganzkörper", 4: "Ganzkörper" },
  own: { 5: "A", 6: "B" },
  none: { 1: "", 2: "" },
};
const KOMBIS = [[0], [1], [2], [0, 1], [0, 2], [1, 2], [0, 1, 2]].map(k => k.map(i => SKILLS[i]));

function einrichtung(split = "ul", skills = ["Front Lever", "Handstand"]) {
  const tage = { ...SPLITS[split] };
  const { plan } = verteile(skills, Object.entries(tage).map(([tag, name]) => ({ tag: Number(tag), name })));
  return { version: 1, beginn: "2026-12-26", skills, stand: { klimmzuege: 7, liegestuetze: null, dips: null }, split, tage, belegung: plan };
}

test("alle Splits und Skills: 56 Tage ohne Fehler", () => {
  for (const split of Object.keys(SPLITS)) for (const skills of KOMBIS) {
    const plan = bauePlan(pruefeEinrichtung(einrichtung(split, skills)));
    assert.equal(plan.start, "2026-12-21");
    assert.equal(plan.tage.length, 7);
    let training = 0;
    for (let i = 0; i < 56; i++) {
      const datum = plusTage(plan.beginn, i);
      const d = tagesplan(plan, [], datum, datum);
      streak(plan, [], datum);
      for (const s of d.schritte ?? []) if (s.skill) assert.ok(skills.includes(s.skill));
      training += !d.frei;
    }
    assert.ok(training > 0, split + " " + skills);
    for (const skill of SKILLS) skillStand(plan, [], skill, "2027-01-01");
  }
});

test("Tag mit allen Skills: Reihenfolge und Aufwärmen ohne Doppelte", () => {
  const e = { ...einrichtung("ul", SKILLS), belegung: Object.fromEntries(SKILLS.map(s => [s, [0]])) };
  const [mo, di, mi] = bauePlan(e).tage;
  assert.equal(mo.skill, "Handstand, Planche, Front Lever");
  assert.deepEqual(mo.schritte.map(s => s.name), ["Aufwärmen", "Frogstand", "Planche Lean", "Tuck Front Lever"]);
  const u = mo.schritte[0].uebungen;
  assert.equal(new Set(u).size, u.length);
  assert.equal(u.length, 6);
  assert.deepEqual(di, { tag: "Di", ruhetag: true, danach: "Lower" });
  assert.deepEqual(mi, { tag: "Mi", ruhetag: true });
});

test("Sätze, Sekunden und Klimmzüge wie in der Tabelle im Bauplan", () => {
  const tabelle = {
    "Front Lever": ["3 × 15", "3 × 10 ab 8", "3 × 10", "3 × 8", "3 × 5"],
    Planche: ["3 × 20", "3 × 15", "3 × 10", "3 × 8", "3 × 5"],
    Handstand: ["3 × 20", "3 × 30", "1 × 10", "1 × 30"],
  };
  const ist = Object.fromEntries(Object.entries(inhalt.PFADE).map(([skill, { stufen }]) =>
    [skill, stufen.map(s => `${s.aufstieg.saetze} × ${s.aufstieg.sekunden}` + (s.klimmzuege ? " ab " + s.klimmzuege : ""))]));
  assert.deepEqual(ist, tabelle);
});

test("Übungsnamen sind eindeutig, jeder hat Checkliste und Beschreibung", () => {
  const stufen = Object.values(inhalt.PFADE).flatMap(p => p.stufen);
  assert.equal(new Set(stufen.map(s => s.uebung)).size, stufen.length);
  for (const s of stufen) {
    assert.equal(inhalt.CHECKLISTEN[s.uebung]?.length, 3, s.uebung);
    assert.ok(inhalt.BESCHREIBUNGEN[s.figur], s.figur);
  }
  const namen = stufen.map(s => s.uebung);
  for (const k of [...Object.keys(inhalt.CHECKLISTEN), ...Object.keys(inhalt.HINWEISE), ...Object.keys(inhalt.LEICHTER)]) assert.ok(namen.includes(k), k);
});

test("kaputte Eingaben werfen, Unbekanntes fällt weg", () => {
  const gut = einrichtung();
  const kaputt = [
    null, [], "x", { ...gut, version: 2 }, { ...gut, beginn: "2026-02-30" }, { ...gut, beginn: "26.12.2026" },
    { ...gut, skills: [] }, { ...gut, skills: ["Flagge"] }, { ...gut, skills: ["Planche", "Planche"] },
    { ...gut, split: "xy" }, { ...gut, tage: { 7: "A" } }, { ...gut, tage: { 0: "x".repeat(15) } },
    { ...gut, tage: JSON.parse('{"__proto__":"A"}') }, { ...gut, belegung: { "Front Lever": [2] } },
    { ...gut, belegung: { "Front Lever": ["1"] } }, { ...gut, belegung: { Planche: [0] } },
    { ...gut, stand: { klimmzuege: 61, liegestuetze: null, dips: null } },
    { ...gut, stand: { klimmzuege: 1.5, liegestuetze: null, dips: null } }, { ...gut, stand: {} },
    { ...gut, frueher: {} }, { ...gut, frueher: [{ bis: "x", tage: {}, belegung: {} }] },
    { ...gut, frueher: Array(201).fill({ bis: "2027-01-01", tage: {}, belegung: {} }) },
  ];
  for (const x of kaputt) assert.throws(() => pruefeEinrichtung(x), JSON.stringify(x)?.slice(0, 200));
  const sauber = pruefeEinrichtung({ ...gut, extra: 1, stand: { ...gut.stand, extra: 2 } });
  assert.deepEqual(sauber, gut);
  assert.notEqual(sauber.tage, gut.tage);
});

test("aendern merkt sich die alte Aufteilung, je Tag nur einmal", () => {
  const alt = einrichtung();
  const b = einrichtung("gk");
  const neu = aendern(alt, { split: "gk", tage: b.tage, belegung: b.belegung }, "2027-02-01");
  const nochmal = aendern(neu, { split: "own", tage: { 5: "A" }, belegung: {} }, "2027-02-01");
  assert.deepEqual(nochmal.frueher, [{ bis: "2027-02-01", tage: alt.tage, belegung: alt.belegung }]);
  assert.equal(aendern(alt, { stand: { klimmzuege: 9, liegestuetze: null, dips: null } }, "2027-02-01").frueher.length, 0);
  assert.equal(bauePlan(neu).frueher[0].tage[1].danach, "Lower");
});
