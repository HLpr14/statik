import test from "node:test";
import assert from "node:assert/strict";
import { plusTage, skillStand, tagesplan, streak, zeile, ausblick, ueberspringen, testReicht, klimmzugFrage } from "../regeln.js";

// Eigener kleiner Plan mit den neuen Feldern. 2030-03-04 ist ein Montag.
const stufe = (name, figur, sekunden, extra, saetze = 3) => ({ name, figur, aufstieg: { saetze, sekunden }, ...extra });
const pfade = {
  "Front Lever": { aktuell: 0, einstieg: true, stufen: [stufe("Tuck", "tl", 15), stufe("Advanced Tuck", "atl", 10, { klimmzuege: 8 }), stufe("Ein Bein", "ol", 10)] },
  Planche: { aktuell: 0, einstieg: true, stufen: [
    stufe("Planche Lean", "lean", 20, { anfang: { wochen: 4, saetze: 2 }, wechseltest: { ab: 8, versuche: 2, sonst: 15 } }),
    stufe("Tuck", "tp", 15, { uebung: "Tuck Planche" }),
    stufe("Advanced Tuck", "atp", 10, { uebung: "Advanced Tuck Planche" }),
  ] },
  Handstand: { aktuell: 0, einstieg: true, stufen: [stufe("Frogstand", "frog", 20), stufe("Wand", "wall", 30), stufe("Frei 10", "hs", 10, {}, 1), stufe("Frei 30", "hs", 30, {}, 1)] },
};
const erste = { "Front Lever": "Tuck", Planche: "Planche Lean", Handstand: "Frogstand" };
const halten = skill => ({ art: "halten", name: erste[skill], skill, stufe: erste[skill], ab_minute: 5, saetze: 3 });
const tag = (...skills) => ({ tag: "T", skill: skills.join(", "), schritte: [{ art: "aufwaermen", name: "Warm", ab_minute: 0, uebungen: ["x"] }, ...skills.map(halten)] });
const neuerPlan = (skill, extra) => structuredClone({
  version: 1, start: "2030-03-04", beginn: "2030-03-04",
  tage: Array.from({ length: 7 }, () => tag(skill)),
  pfade, leichter: { Tuck: "Tuck abgestützt", "Planche Lean": "Lean leicht" },
  checklisten: Object.fromEntries(["Tuck", "Planche Lean", "Frei 10"].map(n => [n, ["a", "b", "c"]])),
  hinweise: { "Tuck Planche": "Nur Planche." },
  regeln: {
    startwert: { anteil_der_testzeit: 0.6, hoechstens: 12 },
    steigern: { alle_saetze_sauber: 1, nicht_geschafft_in_folge: 3, dann: -2 },
    pause: { ab_tagen: 10, faktor: 0.8, nach_fieber_tage: 2 },
    aufstieg: { trainings_in_folge: 2 },
    schmerz: { in_folge_bis_pause: 2, pause_tage: 7, wieder_hoch_nach_trainings: 2, wieder_hoch_faktor: 0.8, ziel_ohne_test: 5 },
    streak: { start: 0, auftauen_nach_tagen: 3 },
    einstieg: { anteil: 0.5, leichter_unter: 5, leichter_bis: 10, versuche: 2 },
  },
  ...extra,
});

const am = n => plusTage("2030-03-04", n);
const tr = (n, saetze, extra) => ({ datum: am(n), art: "training", ende: "fertig", saetze, ...extra });
const probe = (skill, stufe, sekunden, extra) => ({ art: "test", uebung: stufe, skill, stufe, nr: 1, sekunden, ziel: null, sauber: true, schmerz: false, ...extra });
const saetze = (skill, stufe, ziel, anzahl = 3, extra) => Array.from({ length: anzahl }, (_, i) =>
  ({ art: "satz", uebung: stufe, skill, stufe, nr: i + 1, sekunden: ziel, ziel, sauber: true, schmerz: false, ...extra }));
const video = stufe => ({ videos: { [stufe]: { haken: [true, true, true], sauber_bis: null } } });
const fl = (t, n, p = neuerPlan("Front Lever")) => skillStand(p, t, "Front Lever", am(n));
const hs = (t, n) => skillStand(neuerPlan("Handstand"), t, "Handstand", am(n));
const pl = (t, n) => skillStand(neuerPlan("Planche"), t, "Planche", am(n));
const F = (stufe, sek, extra) => probe("Front Lever", stufe, sek, extra);
const tests = (p, t, n) => tagesplan(p, t, am(n), am(n)).schritte.filter(s => s.art === "test");

test("Einstiegstag: ein Test je Stufe, keine Sätze, Advanced Tuck nur mit 8 Klimmzügen", () => {
  const tagesschritte = k => tagesplan(neuerPlan("Front Lever", { kraft: { klimmzuege: k } }), [], am(0), am(0));
  const acht = tagesschritte(8);
  assert.equal(acht.art, "starttest");
  assert.deepEqual(acht.schritte.map(s => [s.art, s.stufe, !!s.bedingt]),
    [["aufwaermen", undefined, false], ["test", "Tuck", false], ["test", "Advanced Tuck", true], ["test", "Ein Bein", true]]);
  assert.deepEqual(tagesschritte(7).schritte.filter(s => s.art === "test").map(s => s.stufe), ["Tuck"]);
  assert.equal(acht.satz, null);
  assert.equal(fl([], 0).einstieg, true);
});

test("Gleiche Figur bekommt keinen eigenen Test, das Ergebnis zählt für beide", () => {
  assert.deepEqual(tests(neuerPlan("Handstand"), [], 0).map(s => s.stufe), ["Frogstand", "Wand", "Frei 10"]);
  const t = frei => [tr(0, [probe("Handstand", "Frogstand", 20), probe("Handstand", "Wand", 20), probe("Handstand", "Frei 10", frei)])];
  assert.deepEqual([hs(t(15), 1).stufe, hs(t(15), 1).ziel], ["Frei 30", 9]);
  assert.equal(hs(t(14), 1).stufe, "Frei 10");
  assert.equal(hs(t(4), 1).stufe, "Wand");
});

test("Einstieg: halbe Zielzeit, 7 s und 8 s, Startziel 60 Prozent", () => {
  const p = neuerPlan("Front Lever", { kraft: { klimmzuege: 8 } });
  const nach = (tuck, adv) => fl([tr(0, [F("Tuck", tuck), F("Advanced Tuck", adv)])], 1, p);
  assert.deepEqual([nach(8, 5).stufe, nach(8, 5).ziel, nach(8, 5).einstieg], ["Advanced Tuck", 3, false]);
  assert.equal(nach(8, 4).stufe, "Tuck");
  // 7 s Tuck reicht nicht für die nächste Stufe, geübt wird trotzdem der Tuck.
  assert.deepEqual([nach(7, 9).stufe, nach(7, 9).ziel, nach(7, 9).kraft], ["Tuck", 4, false]);
  const ohne = fl([tr(0, [F("Tuck", 15), F("Advanced Tuck", 9)])], 1, neuerPlan("Front Lever", { kraft: { klimmzuege: 7 } }));
  assert.equal(ohne.stufe, "Tuck");
});

test("ueberspringen und testReicht", () => {
  const p = neuerPlan("Front Lever", { kraft: { klimmzuege: 8 } });
  const s = tagesplan(p, [], am(0), am(0)).schritte;
  assert.equal(testReicht(p, s[1], 8), true);
  assert.equal(testReicht(p, s[1], 7), false);
  assert.equal(ueberspringen(p, s, 1, []), false);
  assert.equal(ueberspringen(p, s, 2, [F("Tuck", 7), F("Tuck", 6)]), true);
  assert.equal(ueberspringen(p, s, 2, [F("Tuck", 8)]), false);
  assert.equal(ueberspringen(p, s, 2, []), true);
  assert.equal(ueberspringen(p, s, 3, [F("Tuck", 8), F("Advanced Tuck", 4)]), true);
  assert.equal(ueberspringen(p, s, 2, [F("Tuck", 9, { schmerz: true })]), true);
});

test("uebung: gleiche Stufennamen ergeben verschiedene Übungen, leichter ist die Stufe davor", () => {
  const beide = { kraft: { klimmzuege: 8 }, tage: Array.from({ length: 7 }, () => tag("Planche", "Front Lever")) };
  const p = neuerPlan("Planche", beide);
  p.pfade["Front Lever"].stufen[1].uebung = "Advanced Tuck Lever";
  const test0 = [tr(0, [
    probe("Planche", "Planche Lean", 20), probe("Planche", "Tuck", 15, { uebung: "Tuck Planche" }), probe("Planche", "Advanced Tuck", 8, { uebung: "Advanced Tuck Planche" }),
    F("Tuck", 15), F("Advanced Tuck", 8, { uebung: "Advanced Tuck Lever" }),
  ])];
  assert.deepEqual(tagesplan(p, [], am(0), am(0)).schritte.filter(s => s.stufe === "Advanced Tuck").map(s => s.name), ["Advanced Tuck Planche", "Advanced Tuck Lever"]);
  const h = tagesplan(p, test0, am(1), am(1)).schritte.filter(s => s.art === "halten");
  assert.deepEqual(h.map(s => [s.name, s.stufe]), [["Advanced Tuck Planche", "Advanced Tuck"], ["Advanced Tuck Lever", "Advanced Tuck"]]);
  // Schmerz auf der Tuck Planche: leichter ist der Planche Lean.
  const tuck = [tr(0, [probe("Planche", "Planche Lean", 20), probe("Planche", "Tuck", 10)])];
  const heil = tagesplan(neuerPlan("Planche"), tuck, am(1), am(1)).schritte[1];
  assert.deepEqual([heil.name, heil.hinweis], ["Tuck Planche", "Nur Planche."]);
  tuck.push(tr(1, saetze("Planche", "Tuck", 6, 1, { schmerz: true }), { ende: "schmerz" }));
  const leicht = tagesplan(neuerPlan("Planche"), tuck, am(2), am(2)).schritte[1];
  assert.deepEqual([leicht.name, leicht.figur, leicht.stufe], ["Planche Lean", "lean", "Tuck"]);
});

test("Freier Handstand: ein Versuch reicht erst ab der halben Zielzeit der 30 s", () => {
  const p = neuerPlan("Handstand");
  const [frog, wand, frei] = tests(p, [], 0);
  assert.deepEqual([testReicht(p, frei, 14), testReicht(p, frei, 15)], [false, true]);
  assert.deepEqual([testReicht(p, frog, 10), testReicht(p, wand, 15)], [true, true]);
});

const schwach = [tr(0, [F("Tuck", 4)])];
const licht = (n, ziel, anzahl = 3, extra) => tr(n, saetze("Front Lever", "Tuck", ziel, anzahl, { leichter: true, ...extra }));
const stark = [...schwach, ...[5, 6, 7, 8, 9, 10].map((z, i) => licht(i + 1, z))];

test("Kraft fehlt: 4 s leichter ab 5, 5 s normal", () => {
  const s = fl(schwach, 1);
  assert.deepEqual([s.kraft, s.leichter, s.ziel, s.grenze, s.filmen], [true, true, 5, 10, false]);
  const fuenf = fl([tr(0, [F("Tuck", 5)])], 1);
  assert.deepEqual([fuenf.kraft, fuenf.leichter, fuenf.ziel], [false, false, 3]);
  const h = tagesplan(neuerPlan("Front Lever"), schwach, am(1), am(1)).schritte[1];
  assert.deepEqual([h.name, h.leichter, h.ziel], ["Tuck abgestützt", true, 5]);
});

test("Kraftform: bis 10, dann neuer Test", () => {
  assert.equal(fl(stark.slice(0, -1), 6).nachtest, false);
  const s = fl(stark, 7);
  assert.deepEqual([s.ziel, s.nachtest, ausblick(s)], [10, true, "Nächstes Mal wieder Tuck testen."]);
  const p = tagesplan(neuerPlan("Front Lever"), stark, am(7), am(7));
  assert.equal(p.art, "training");
  assert.deepEqual(p.schritte.map(x => x.art), ["aufwaermen", "test", "halten"]);
  const retest = sek => fl([...stark, tr(7, [F("Tuck", sek), ...saetze("Front Lever", "Tuck", 10, 3, { leichter: true })])], 8);
  assert.deepEqual([retest(5).kraft, retest(5).leichter, retest(5).ziel], [false, false, 3]);
  assert.deepEqual([retest(4).kraft, retest(4).ziel, retest(4).nachtest], [true, 10, false]);
  assert.equal(fl([...stark, licht(7, 10)], 8).nachtest, true, "ohne Versuch kommt der Test wieder");
});

test("Schmerz im Starttest: Schmerzregel, später neuer Test", () => {
  const t = [tr(0, [F("Tuck", 2, { schmerz: true })], { ende: "schmerz" })];
  const s = fl(t, 1);
  assert.deepEqual([s.einstieg, s.leichter, s.kraft, s.ziel], [true, true, false, null]);
  t.push(licht(1, 5), licht(2, 5));
  assert.equal(tests(neuerPlan("Front Lever"), t, 3).length, 1);
  // Schmerz auf der höheren Stufe: eingestuft auf der leichteren, nicht leichter.
  const p = neuerPlan("Front Lever", { kraft: { klimmzuege: 8 } });
  const hoch = fl([tr(0, [F("Tuck", 10), F("Advanced Tuck", 9, { schmerz: true })])], 1, p);
  assert.deepEqual([hoch.stufe, hoch.leichter, hoch.ziel], ["Tuck", false, 6]);
});

test("Schmerz in der Kraftform: Schmerzregel, danach weiter in der Kraftform mit 80 Prozent", () => {
  const t = [...stark.slice(0, 4), tr(4, saetze("Front Lever", "Tuck", 8, 1, { schmerz: true, leichter: true }), { ende: "schmerz" })];
  assert.deepEqual([fl(t, 5).kraft, fl(t, 5).leichter], [true, true]);
  t.push(licht(5, 8), licht(6, 8));
  const s = fl(t, 7);
  assert.deepEqual([s.kraft, s.leichter, s.ziel, s.zuletzt.wiederHoch], [true, true, 6, true]);
});

// Lean 20 s im Test: Ziel 12.
const L = (z, anzahl) => saetze("Planche", "Planche Lean", z, anzahl);
const leanTest = tr(0, [probe("Planche", "Planche Lean", 20)]);

test("Lean: erste vier gezählte Wochen zwei Sätze, Aufstieg erst mit drei", () => {
  // Wochen 1 bis 4: Ziel steigt bis 20 und nicht darüber.
  const t = [leanTest];
  for (let n = 1; n <= 12; n++) t.push(tr(n * 2, L(Math.min(11 + n, 20), 2), video("Planche Lean")));
  const w4 = pl(t, 26);
  assert.deepEqual([w4.saetze, w4.ziel, w4.wechsel, w4.wartet, w4.filmen], [2, 20, false, null, false]);
  assert.equal(tagesplan(neuerPlan("Planche"), t, am(26), am(26)).schritte[1].saetze, 2);
  assert.equal(pl(t, 28).saetze, undefined);
  assert.equal(tagesplan(neuerPlan("Planche"), t, am(28), am(28)).schritte[1].saetze, 3);
  // In Woche 5 reichen zwei Sätze nicht mehr zum Steigen.
  assert.equal(pl([...t, tr(28, L(20, 2), video("Planche Lean")), tr(29, L(20, 2), video("Planche Lean"))], 30).wechsel, false);
});

// Vier Wochen mit zwei Sätzen, in Woche 5 zwei Trainings mit 3 × 20 und Video.
const bereit = [leanTest, ...[7, 14, 21].map(n => tr(n, L(12, 2))), ...[22, 23, 24, 25, 26, 27].map((n, i) => tr(n, L(13 + i, 2)))];
bereit.push(tr(28, L(19, 3)), tr(29, L(20, 3), video("Planche Lean")), tr(30, L(20, 3), video("Planche Lean")));
const T = sek => probe("Planche", "Tuck", sek, { uebung: "Tuck Planche" });

test("Wechseltest: geplant, 8 s reicht, 7 s nicht, ohne Versuch wieder", () => {
  const s = pl(bereit, 31);
  assert.deepEqual([s.wechsel, s.wartet, s.ziel, ausblick(s)], [true, null, 15, "Nächstes Mal zuerst der Test für Tuck."]);
  const p = tagesplan(neuerPlan("Planche"), bereit, am(31), am(31));
  assert.equal(p.art, "training");
  assert.deepEqual(p.schritte.map(x => [x.art, x.wechsel, x.versuche]), [["aufwaermen", undefined, undefined], ["test", true, 2], ["halten", undefined, undefined]]);
  assert.deepEqual([p.schritte[1].name, p.schritte[2].ziel], ["Tuck Planche", 15]);
  assert.equal(testReicht(neuerPlan("Planche"), p.schritte[1], 7), false);
  assert.equal(testReicht(neuerPlan("Planche"), p.schritte[1], 8), true);

  // Vor allen Übungen des Tages, auch vor dem Handstand davor.
  const zwei = neuerPlan("Planche", { tage: Array.from({ length: 7 }, () => tag("Handstand", "Planche")) });
  zwei.tage.forEach(x => { x.schritte[2].ab_minute = 9; });
  const mit = tagesplan(zwei, [tr(1, [probe("Handstand", "Frogstand", 10)]), ...bereit], am(31), am(31)).schritte;
  assert.deepEqual(mit.map(x => [x.art, x.skill, x.ab_minute]),
    [["aufwaermen", undefined, 0], ["test", "Planche", 5], ["halten", "Handstand", 5], ["halten", "Planche", 9]]);

  const oben = pl([...bereit, tr(31, [T(8), ...L(15, 3)])], 32);
  assert.deepEqual([oben.stufe, oben.ziel, oben.aufgestiegen], ["Tuck", 5, "Planche Lean"]);
  const t = [...bereit, tr(31, [T(7), T(6), ...L(15, 3)])];
  const unten = pl(t, 32);
  assert.deepEqual([unten.stufe, unten.ziel, unten.marke, unten.wechsel], ["Planche Lean", 15, true, false]);
  assert.equal(zeile("Planche", unten, am(32)), "Marke 2 bis 3 cm nach vorn. Heute 15 Sekunden.");
  assert.equal(pl([...t, tr(32, L(15, 3))], 33).marke, false);
  assert.equal(pl([...bereit, tr(31, [T(7)])], 32).marke, true, "Test ohne Lean-Sätze zählt auch");
  assert.equal(pl([...bereit, tr(31, L(15, 3))], 32).wechsel, true);
  const weh = pl([...bereit, tr(31, [{ ...T(3), schmerz: true }], { ende: "schmerz" })], 32);
  assert.deepEqual([weh.wechsel, weh.marke, weh.stufe], [false, false, "Planche Lean"]);
});

test("satz: Marke, Aufstieg, Wechseltest und Nachtest vor dem ersten Skill, Schmerz ganz vorn", () => {
  const p = neuerPlan("Planche", { tage: Array.from({ length: 7 }, () => tag("Handstand", "Planche")) });
  const hand = tr(1, [probe("Handstand", "Frogstand", 10)]);
  const satz = (t, n, plan = p) => tagesplan(plan, t, am(n), am(n)).satz;
  const vorher = [hand, ...bereit];
  assert.equal(satz(vorher, 31), "Heute zuerst der Test für Tuck.");
  assert.equal(satz([...vorher, tr(31, [T(7), ...L(15, 3)])], 32), "Marke 2 bis 3 cm nach vorn. Heute 15 Sekunden.");
  assert.equal(satz([...vorher, tr(31, [T(8), ...L(15, 3)])], 32), "Planche Lean geschafft. Heute Tuck, 5 Sekunden.");
  const weh = tr(31, [...saetze("Handstand", "Frogstand", 6, 1, { schmerz: true })], { ende: "schmerz" });
  assert.match(satz([...vorher, weh], 32), /^Handstand: letztes Mal Schmerzen/);
  const q = neuerPlan("Front Lever", { tage: Array.from({ length: 7 }, () => tag("Handstand", "Front Lever")) });
  assert.equal(satz([hand, ...stark], 7, q), "Heute zuerst wieder Tuck testen.");
});

test("Klimmzüge aus plan.kraft gelten für Aufstieg und Frage", () => {
  const t = [tr(0, [F("Tuck", 7)])];
  for (let n = 1; n <= 14; n++) t.push(tr(n, saetze("Front Lever", "Tuck", Math.min(n + 3, 15)), video("Tuck")));
  const mit = k => neuerPlan("Front Lever", { kraft: { klimmzuege: k } });
  assert.equal(fl(t, 15, mit(8)).stufe, "Advanced Tuck");
  assert.equal(fl(t, 15, mit(7)).stufe, "Tuck");
  const p = mit(8);
  p.regeln.klimmzug_frage = { tag: "Mo", nach_gezaehlten_wochen: 1, verbessert_ab: 5 };
  assert.equal(klimmzugFrage(p, [], am(7)), null);
});

test("beginn und frueher", () => {
  const p = neuerPlan("Front Lever", { beginn: am(2) });
  assert.deepEqual(tagesplan(p, [], am(1), am(1)), { datum: am(1), frei: true });
  assert.equal(streak(p, [tr(2, [])], am(2)).zahl, 1);
  const q = neuerPlan("Front Lever", { frueher: [
    { bis: am(2), tage: Array.from({ length: 7 }, () => ({ tag: "R", ruhetag: true })) },
    { bis: am(4), tage: Array.from({ length: 7 }, () => tag("Handstand")) },
  ] });
  assert.equal(tagesplan(q, [], am(1), am(5)).frei, true);
  assert.equal(tagesplan(q, [], am(2), am(5)).skill, "Handstand");
  assert.equal(tagesplan(q, [], am(4), am(5)).skill, "Front Lever");
});

test("Zufallsverläufe: Ziel nie über der Grenze, Stufe nie außerhalb, nie eine Ausnahme", () => {
  let saat = 7;
  const z = () => (saat = (saat * 48271) % 2147483647) / 2147483647, ja = x => z() < x;
  const ende = Date.now() + 15000;
  let lauf = 0;
  for (; lauf < 400 && (lauf < 300 || Date.now() < ende); lauf++) {
    const skill = Object.keys(pfade)[lauf % 3], p = neuerPlan(skill, { kraft: { klimmzuege: lauf % 2 ? 9 : 0 } });
    const gut = lauf % 4 === 0, t = [];
    for (let n = 0; n < 70; n += 1 + Math.floor(z() * 3)) {
      const d = am(n), schritte = tagesplan(p, t, d, d).schritte, heute = [];
      for (const [i, s] of schritte.entries()) {
        if (s.art === "aufwaermen" || ja(.05) || s.art === "test" && ueberspringen(p, schritte, i, heute)) continue;
        if (s.art === "halten") assert.ok(s.ziel === null || Number.isInteger(s.ziel) && s.ziel >= 1 && s.ziel <= s.grenze, `${lauf} ${d} Ziel ${s.ziel} > ${s.grenze}`);
        const schmerz = ja(gut ? .005 : .05);
        if (s.art === "test") heute.push(probe(skill, s.stufe, gut ? 25 : Math.floor(z() * 20), { uebung: s.name, schmerz }));
        else heute.push(...saetze(skill, s.stufe, s.ziel ?? 1, ja(.1) ? 1 : s.saetze, { uebung: s.name, leichter: s.leichter, schmerz })
          .map(x => ({ ...x, sekunden: Math.max(0, x.ziel - (gut || ja(.7) ? 0 : 3)) })));
        if (schmerz) break;
      }
      const videos = gut ? { videos: Object.fromEntries(schritte.filter(s => s.filmen).map(s => [s.name, { haken: [true, true, !ja(.05)], sauber_bis: null }])) } : {};
      if (heute.length) t.push({ datum: d, art: "training", ende: heute.some(x => x.schmerz) ? "schmerz" : "fertig", saetze: heute, ...videos });
      const morgen = plusTage(d, 1), stand = skillStand(p, t, skill, morgen);
      assert.ok(stand.nr >= 1 && stand.nr <= stand.von && stand.stufe === p.pfade[skill].stufen[stand.nr - 1].name);
      assert.ok(stand.ziel === null || stand.ziel >= 1 && stand.ziel <= stand.grenze, `${lauf} ${d} Stand ${stand.ziel} > ${stand.grenze}`);
      zeile(skill, stand, morgen);
      ausblick(stand);
    }
    streak(p, t, am(70));
  }
  assert.ok(lauf >= 300);
});
