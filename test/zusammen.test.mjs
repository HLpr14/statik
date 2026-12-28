import test from "node:test";
import assert from "node:assert/strict";
import { bauePlan, verteile, aendern, pruefeEinrichtung } from "../freunde.js";
import { plusTage, skillStand, tagesplan, streak, zeile, ausblick, offeneVideos, klimmzugFrage, ueberspringen, testReicht } from "../regeln.js";

const BEGINN = "2027-01-04"; // Montag
const SPLITS = {
  ul: { 0: "Upper", 1: "Lower", 3: "Upper", 4: "Lower" },
  ppl: { 0: "Push", 1: "Pull", 2: "Beine", 3: "Push", 4: "Pull", 5: "Beine" },
  gk: { 0: "Ganzkörper", 2: "Ganzkörper", 4: "Ganzkörper" },
  own: { 5: "Samstag", 6: "Sonntag" },
  none: { 0: "", 2: "", 4: "" },
};
const KOMBIS = [["Front Lever"], ["Planche"], ["Handstand"], ["Front Lever", "Planche"], ["Front Lever", "Handstand"], ["Planche", "Handstand"], ["Front Lever", "Planche", "Handstand"],
  ["L-Sit"], ["Ellenbogenhebel"], ["Back Lever"], ["Human Flag"], ["Back Lever", "Human Flag", "L-Sit"], ["Front Lever", "Back Lever", "Ellenbogenhebel"]];

const belegen = (skills, tage) => verteile(skills, Object.entries(tage).map(([tag, name]) => ({ tag: +tag, name }))).plan;
const einrichtung = (skills, split, klimmzuege = null) => pruefeEinrichtung({
  version: 1, beginn: BEGINN, skills, split, tage: SPLITS[split], belegung: belegen(skills, SPLITS[split]),
  stand: { klimmzuege, liegestuetze: null, dips: null },
});

let saat = 1;
const z = () => (saat = (saat * 48271) % 2147483647) / 2147483647, ja = p => z() < p;

// werte: testSek(schritt), satzSek(schritt), schmerz, aus (Satz fehlt), haken (Video bestanden), klimmzuege()
function trainiere(plan, datum, trainings, werte) {
  const p = tagesplan(plan, trainings, datum, datum);
  if (p.frei) return;
  const namen = p.schritte.map(s => s.art + " " + s.name);
  assert.equal(new Set(namen).size, namen.length, "doppelter Schritt: " + datum + " " + namen.join(", "));
  const saetze = [];
  let weh = false;
  for (const [i, s] of p.schritte.entries()) {
    if (weh || s.art === "aufwaermen") continue;
    const satz = (art, nr, ziel, sekunden) => {
      weh = ja(werte.schmerz);
      saetze.push({ uebung: s.name, skill: s.skill, stufe: s.stufe, leichter: !!s.leichter, art, nr, ziel, sekunden, sauber: true, schmerz: weh });
    };
    if (s.art === "test") {
      if (ueberspringen(plan, p.schritte, i, saetze) || ja(werte.aus)) continue;
      assert.ok(s.versuche >= 1 && s.skala > 0 && s.name && s.stufe, datum);
      for (let nr = 1; nr <= s.versuche && !weh; nr++) {
        const sek = werte.testSek(s);
        satz("test", nr, null, sek);
        if (testReicht(plan, s, sek)) break;
      }
    } else {
      assert.ok(Number.isInteger(s.ziel) && s.ziel >= 1 && s.ziel <= s.grenze, `${datum} ${s.name}: Ziel ${s.ziel}, Grenze ${s.grenze}`);
      for (let nr = 1; nr <= s.saetze && !weh; nr++) if (!ja(werte.aus)) satz("satz", nr, s.ziel, werte.satzSek(s));
    }
  }
  const t = { datum, art: p.art, ende: saetze.length ? weh ? "schmerz" : "fertig" : null, saetze };
  for (const s of p.schritte) if (s.filmen && saetze.some(x => x.uebung === s.name) && ja(.9))
    (t.videos ??= {})[s.name] = { haken: [true, true, ja(werte.haken)], sauber_bis: null };
  const zuege = werte.klimmzuege();
  if (zuege != null) t.klimmzuege = zuege;
  if (saetze.length || zuege != null) trainings.push(t);
  return p;
}

// Beim Einstieg nur Stufe 1, den Wechseltest besteht er.
const GUT = { testSek: s => s.wechsel ? 9 : 7, satzSek: s => s.ziel, schmerz: 0, aus: 0, haken: 1, klimmzuege: () => null };

// Nach dem Einstieg geht es höchstens eine Stufe nach der anderen und nie zurück.
function verfolge(plan, trainings, datum, stufen) {
  for (const skill of Object.keys(plan.pfade)) {
    const stand = skillStand(plan, trainings, skill, plusTage(datum, 1));
    assert.ok(stand.nr >= 1 && stand.nr <= stand.von, datum);
    if (stand.einstieg) continue;
    const davor = stufen[skill];
    assert.ok(!davor || stand.nr === davor || stand.nr === davor + 1, `${datum} ${skill}: Stufe ${davor} -> ${stand.nr}`);
    stufen[skill] = stand.nr;
    zeile(skill, stand, plusTage(datum, 1));
    ausblick(stand);
  }
}

test("alle Kombinationen und Splits: 26 zufällige Wochen ohne Ausnahme", () => {
  let lauf = 0;
  for (const skills of KOMBIS) for (const split of Object.keys(SPLITS)) {
    saat = ++lauf * 7919;
    const plan = bauePlan(einrichtung(skills, split, lauf % 3 ? 9 : null));
    const stark = lauf % 2 === 0, trainings = [], stufen = {};
    const werte = {
      testSek: () => stark ? 8 + Math.floor(z() * 30) : Math.floor(z() * 20),
      satzSek: s => Math.max(0, s.ziel - (ja(stark ? .05 : .35) ? 3 : 0)),
      schmerz: stark ? .002 : .02, aus: stark ? .02 : .15, haken: stark ? .97 : .7,
      klimmzuege: () => ja(.03) ? Math.floor(z() * 12) : null,
    };
    for (let i = 0; i < 182; i++) {
      const d = plusTage(BEGINN, i);
      if (ja(.005)) trainings.push({ datum: d, art: "training", ende: null, saetze: [], krank: { fieber: d } });
      else if (trainiere(plan, d, trainings, werte)) verfolge(plan, trainings, d, stufen);
      if (i % 45 === 44) {
        streak(plan, trainings, d);
        offeneVideos(plan, trainings, d);
        klimmzugFrage(plan, trainings, d);
      }
    }
  }
});

test("gute Werte: jede Stufe wird nacheinander bis ganz oben erreicht", () => {
  for (const [skills, split] of [[["Front Lever"], "ul"], [["Planche"], "ppl"], [["Handstand"], "gk"], [["Front Lever", "Planche", "Handstand"], "none"],
    [["L-Sit"], "ul"], [["Ellenbogenhebel"], "ul"], [["Back Lever"], "ppl"], [["Human Flag"], "gk"]]) {
    const plan = bauePlan(einrichtung(skills, split, 10)), trainings = [], stufen = {};
    const erreicht = Object.fromEntries(skills.map(s => [s, new Set()]));
    const oben = () => skills.every(s => stufen[s] === plan.pfade[s].stufen.length);
    saat = 1;
    for (let i = 0; i < 100 * 7 && !oben(); i++) {
      const d = plusTage(BEGINN, i);
      if (!trainiere(plan, d, trainings, GUT)) continue;
      verfolge(plan, trainings, d, stufen);
      for (const s of skills) if (stufen[s]) erreicht[s].add(stufen[s]);
    }
    // Beim Ellenbogenhebel reichen die 7 s des Einstiegs schon für Stufe 2.
    for (const s of skills) assert.deepEqual([...erreicht[s]], plan.pfade[s].stufen.map((_, i) => i + 1).slice(s === "Ellenbogenhebel"), s);
  }
});

test("schlechte Werte: in die Kraftform und mit dem neuen Test wieder heraus", () => {
  for (const skill of ["Front Lever", "Planche", "Handstand", "L-Sit", "Ellenbogenhebel", "Back Lever", "Human Flag"]) {
    const plan = bauePlan(einrichtung([skill], "ul")), trainings = [];
    let tag = 0, sek = 3;
    const werte = { ...GUT, testSek: () => sek };
    const bis = fertig => {
      for (; tag < 300; tag++) {
        if (!trainiere(plan, plusTage(BEGINN, tag), trainings, werte)) continue;
        const stand = skillStand(plan, trainings, skill, plusTage(BEGINN, tag + 1));
        if (fertig(stand)) { tag++; return stand; }
      }
      assert.fail(skill + " hängt fest");
    };
    assert.equal(bis(s => !s.einstieg).kraft, true, skill);
    assert.equal(bis(s => s.nachtest).ziel, 10, skill);
    assert.equal(bis(s => !s.nachtest).kraft, true, skill + ": Test nicht bestanden");
    bis(s => s.nachtest);
    sek = 6;
    const raus = bis(s => !s.kraft);
    assert.deepEqual([raus.nr, raus.ziel, raus.leichter], [1, 4, false], skill);
  }
});

test("frueher: alte Tage und die Streak bis zur Änderung bleiben", () => {
  const alt = einrichtung(["Front Lever", "Handstand"], "ul", 9), plan = bauePlan(alt), trainings = [];
  saat = 5;
  const werte = { ...GUT, testSek: () => 12, aus: .1, haken: .9 };
  for (let i = 0; i < 60; i++) if (i % 13) trainiere(plan, plusTage(BEGINN, i), trainings, werte);
  const wechsel = plusTage(BEGINN, 60);
  const neu = aendern(alt, { skills: ["Planche"], split: "ppl", tage: SPLITS.ppl, belegung: belegen(["Planche"], SPLITS.ppl) }, wechsel);
  const spaeter = bauePlan(neu);
  for (let i = 0; i < 60; i++) {
    const d = plusTage(BEGINN, i);
    assert.deepEqual(tagesplan(spaeter, trainings, d, d), tagesplan(plan, trainings, d, d), d);
    if (i % 10 === 9) assert.deepEqual(streak(spaeter, trainings, d), streak(plan, trainings, d), d);
  }
  assert.ok(Array.from({ length: 7 }, (_, i) => tagesplan(spaeter, trainings, plusTage(wechsel, i), wechsel))
    .some(p => p.skill === "Planche"));
});
