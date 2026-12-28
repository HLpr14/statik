import test from "node:test";
import assert from "node:assert/strict";
import { plusTage, tageZwischen, wochentag, startwert, skillStand, tagesplan, streak, istKrank, ausblick, offeneVideos, klimmzugFrage } from "../regeln.js";

// Frei erfunden. 2030-03-04 ist ein Montag.
const warm = { art: "aufwaermen", name: "Warm", ab_minute: 0, uebungen: ["x"] };
const halt = (skill, stufe, extra) => ({ art: "halten", name: "Plan " + stufe, skill, stufe, ab_minute: 5, saetze: 3, ...extra });
const tagA = tag => ({ tag, skill: "Alpha", minuten: 10, danach: "D", schritte: [warm, halt("Alpha", "A1", { minuten: 4 })], normales_training: ["n"] });
const tagB = tag => ({ tag, skill: "Beta", minuten: 12, danach: "E", schritte: [warm, halt("Beta", "B1", { ziel_von: 4, ziel_bis: 6 })], normales_training: ["m"] });
const frei = tag => ({ tag, ruhetag: true });
const stufe = (name, sek, extra) => ({ name, figur: "f" + name, aufstieg: { saetze: 3, sekunden: sek }, ...extra });

const neuerPlan = () => structuredClone({
  version: 1,
  start: "2030-03-04",
  tage: [tagA("Mo"), tagB("Di"), frei("Mi"), tagA("Do"), tagB("Fr"), frei("Sa"), frei("So")],
  starttest: [
    { datum: "2030-03-04", schritte: [warm, { art: "test", name: "T", hinweis: "Liste.", versuche: 2, uebungen: [
      { name: "A eins", skill: "Alpha", stufe: "A1", figur: "fA1" },
      { name: "A zwei", skill: "Alpha", stufe: "A2", figur: "fA2" },
      { name: "Frei", skill: null, stufe: null, figur: null },
    ] }] },
    { datum: "2030-03-05", hinweis: "Einzeln.", versuche: 2, uebungen: [{ name: "B eins", skill: "Beta", stufe: "B1", figur: "fB1" }] },
  ],
  vorschau: { ab: "2030-04-01", tage: [{ ...tagA("Mo"), skill: "Alpha, Gamma", schritte: [warm, halt("Alpha", "A1"), halt("Gamma", "G1", { saetze: 2 })] }] },
  pfade: {
    Alpha: { aktuell: 0, stufen: [stufe("A1", 20), stufe("A2", 30)] },
    Beta: { aktuell: 0, stufen: [stufe("B1", 15), stufe("B2", 10, { klimmzuege: 8 })] },
    Gamma: { aktuell: 0, stufen: [stufe("G1", 20)] },
  },
  hinweise: { A2: "Extra." },
  checklisten: Object.fromEntries(["Plan B1", "B eins", "B2"].map(n => [n, ["a", "b", "c"]])),
  leichter: { B1: "B eins abgestützt", A2: "A1" },
  regeln: {
    startwert: { anteil_der_testzeit: 0.6, hoechstens: 12 },
    steigern: { alle_saetze_sauber: 1, nicht_geschafft_in_folge: 3, dann: -2 },
    pause: { ab_tagen: 10, faktor: 0.8, nach_fieber_tage: 2 },
    aufstieg: { trainings_in_folge: 2 },
    klimmzug_frage: { tag: "Mo", nach_gezaehlten_wochen: 4, verbessert_ab: 5 },
    schmerz: { in_folge_bis_pause: 2, pause_tage: 7, wieder_hoch_nach_trainings: 2, wieder_hoch_faktor: 0.8, ziel_ohne_test: 5 },
    streak: { start: 0, auftauen_nach_tagen: 3 },
  },
});
const plan = neuerPlan();

const satz = (nr, sekunden, ziel, extra = {}) => ({ art: "satz", uebung: "Plan B1", skill: "Beta", stufe: "B1", nr, sekunden, ziel, sauber: true, schmerz: false, ...extra });
const probe = (nr, sekunden, extra = {}) => satz(nr, sekunden, null, { art: "test", uebung: "B eins", ...extra });
const tr = (datum, saetze, ende = "fertig", art = "training") => ({ datum, art, ende, saetze });
// Test mit 17 s ergibt Ziel 10.
const testTag = tr("2030-03-05", [probe(1, 15), probe(2, 17), satz(2, 9, 10), satz(3, 10, 10)], "fertig", "starttest");
const drei = (datum, ziel, sek = ziel, extra, ende) => tr(datum, [1, 2, 3].map(nr => satz(nr, sek, ziel, extra)), ende);
const weh = (datum, ziel = 10) => tr(datum, [satz(1, 3, ziel, { schmerz: true })], "schmerz");
const beta = (trainings, vor, p = plan) => skillStand(p, trainings, "Beta", vor);
// Ziel 10 nach dem Test (der verfehlte Satz lässt es stehen).
const basis = [testTag];

test("Datumsrechnung über Jahreswechsel und Monatsende", () => {
  assert.equal(plusTage("2029-12-31", 1), "2030-01-01");
  assert.equal(plusTage("2030-03-01", -1), "2030-02-28");
  assert.equal(plusTage("2028-02-28", 1), "2028-02-29");
  assert.equal(tageZwischen("2029-12-28", "2030-01-07"), 10);
  assert.equal(wochentag("2030-03-04"), 0);
  assert.equal(wochentag("2030-03-10"), 6);
});

test("Startwert mit Deckel", () => {
  assert.equal(startwert(plan, 10), 6);
  assert.equal(startwert(plan, 60), 12);
  assert.equal(startwert(plan, 0), 1);
  assert.equal(startwert(plan, 42, { start_hoechstens: 25 }), 25);
  assert.equal(startwert(plan, 30, { start_hoechstens: 25 }), 18);
  assert.equal(startwert(plan, 42, {}), 12);
});

test("Test zählt als erster Satz: +1", () => {
  const s = beta([tr("2030-03-05", [probe(1, 15), probe(2, 17), satz(2, 10, 10), satz(3, 10, 10)])], "2030-03-08");
  assert.equal(s.ziel, 11);
  assert.deepEqual(s.letzte, [17, 10, 10]);
  assert.equal(s.zuletzt.alle, true);
});

test("+1, unsortierte Eingabe, nur Trainings vor dem Tag", () => {
  const t = [drei("2030-03-08", 10), testTag, drei("2030-03-12", 11)];
  assert.equal(beta(t, "2030-03-15").ziel, 12);
  assert.equal(beta(t, "2030-03-12").ziel, 11);
});

test("nie beendetes Training zählt nicht als schmerzfrei", () => {
  const t = [...basis, weh("2030-03-08"), drei("2030-03-12", 10), drei("2030-03-15", 10, 10, {}, null)];
  assert.equal(beta(t, "2030-03-19").leichter, true);
});

test("letztes Mal vergleicht leichtere und normale Stufe nicht", () => {
  const t = [...basis, drei("2030-03-08", 10), weh("2030-03-12", 11)];
  assert.deepEqual(beta(t, "2030-03-15").letzte, []);
  t.push(drei("2030-03-15", 11, 9, { leichter: true }));
  assert.deepEqual(beta(t, "2030-03-19").letzte, [9, 9, 9]);
  t.push(drei("2030-03-19", 11, 9, { leichter: true }));
  assert.deepEqual([beta(t, "2030-03-22").leichter, beta(t, "2030-03-22").letzte], [false, []]);
});

test("dreimal verfehlt: -2", () => {
  const t = [...basis, drei("2030-03-08", 10, 7), drei("2030-03-12", 10, 7)];
  assert.equal(beta(t, "2030-03-15").ziel, 8);
  assert.equal(beta(t.slice(0, 2), "2030-03-12").ziel, 10);
});

test("Deckel an der Stufengrenze", () => {
  const t = [...basis, ...[8, 12, 15, 19, 22, 26, 29].map((d, i) => drei("2030-03-" + String(d).padStart(2, "0"), Math.min(10 + i, 15)))];
  assert.equal(beta(t, "2030-04-02").ziel, 15);
});

test("nur fehlende Sätze ändern nichts", () => {
  const kurz = d => tr(d, [satz(1, 10, 10)], "vorzeitig");
  const s = beta([...basis, kurz("2030-03-08"), kurz("2030-03-12"), kurz("2030-03-15")], "2030-03-19");
  assert.equal(s.ziel, 10);
  assert.equal(s.zuletzt.alle, false);
  assert.equal(s.zuletzt.fehlend, 0);
});

test("Pause ab 10 Tagen: Anzeige und beide Ausgänge", () => {
  const s = beta(basis, "2030-03-15");
  assert.deepEqual([s.ziel, s.zielOhnePause, s.tagePause], [8, 10, 10]);
  assert.equal(beta(basis, "2030-03-14").tagePause, null);
  assert.equal(beta([...basis, drei("2030-03-15", 8)], "2030-03-19").ziel, 10);
  assert.equal(beta([...basis, drei("2030-03-15", 8, 6)], "2030-03-19").ziel, 8);
  assert.equal(beta([...basis, tr("2030-03-15", [satz(1, 8, 8)], "vorzeitig")], "2030-03-19").ziel, 8);
});

test("Schmerz: leichter, zweimal schmerzfrei zurück mit 80 %", () => {
  const t = [...basis, weh("2030-03-08")];
  assert.deepEqual([beta(t, "2030-03-12").leichter, beta(t, "2030-03-12").ziel], [true, 10]);
  t.push(drei("2030-03-12", 10), drei("2030-03-15", 10, 10, {}, "vorzeitig"));
  assert.equal(beta(t, "2030-03-19").leichter, true);
  t.push(drei("2030-03-19", 10));
  const s = beta(t, "2030-03-22");
  assert.deepEqual([s.leichter, s.ziel, s.zuletzt.wiederHoch, s.zuletzt.zielVorher], [false, 8, true, 10]);
});

test("zweimal Schmerz: eine Woche Pause", () => {
  const t = [...basis, weh("2030-03-08"), weh("2030-03-12")];
  assert.equal(beta(t, "2030-03-15").pausiertBis, "2030-03-19");
  assert.equal(beta(t, "2030-03-19").pausiertBis, null);
  const p = tagesplan(plan, t, "2030-03-15", "2030-03-15");
  assert.equal(p.schritte.some(s => s.art === "halten"), false);
  assert.equal(p.pausiertBis, "2030-03-19");
  assert.equal(p.satz, "Beta pausiert bis 19. März.");
});

test("Wechsel von aktuell nutzt den alten Test der neuen Stufe", () => {
  const p = neuerPlan();
  const a = (stufe, sek) => ({ ...probe(1, sek), skill: "Alpha", stufe });
  const t = [tr("2030-03-04", [a("A1", 10), a("A2", 15)], "fertig", "starttest")];
  p.pfade.Alpha.aktuell = 1;
  const s = skillStand(p, t, "Alpha", "2030-03-07");
  assert.deepEqual([s.stufe, s.nr, s.von, s.ziel], ["A2", 2, 2, 9]);
  const schritt = tagesplan(p, t, "2030-03-07", "2030-03-07").schritte[1];
  assert.deepEqual([schritt.name, schritt.figur, schritt.ziel], ["A2", "fA2", 9]);
});

test("Test fällig nur am ersten passenden Tag, auch wenn der Testtag verpasst wurde", () => {
  const art = (d, heute, t = []) => tagesplan(plan, t, d, heute).art;
  assert.equal(art("2030-03-04", "2030-03-01"), "starttest");
  assert.equal(art("2030-03-07", "2030-03-01"), "training");
  assert.equal(art("2030-03-07", "2030-03-06"), "starttest");
  assert.equal(art("2030-03-04", "2030-03-06"), "training");
  assert.equal(art("2030-03-05", "2030-03-08", [testTag]), "starttest");
  assert.equal(art("2030-03-05", "2030-03-05", [testTag]), "starttest");
  assert.equal(art("2030-03-08", "2030-03-08", [testTag]), "training");
});

test("Testtag mit eigener Liste", () => {
  const p = tagesplan(plan, [], "2030-03-04", "2030-03-04");
  assert.deepEqual(p.schritte.map(s => s.art), ["aufwaermen", "test", "test", "test"]);
  assert.deepEqual([p.minuten, p.danach, p.satz], [null, "D", null]);
  assert.deepEqual(p.schritte.slice(1).map(s => [s.skala, s.hinweis]), [[20, "Liste."], [30, "Liste. Extra."], [60, "Liste."]]);
});

test("Testtag mit einer Übung: Test vor dem Halten-Schritt", () => {
  const p = tagesplan(plan, [], "2030-03-05", "2030-03-05");
  assert.deepEqual(p.schritte.map(s => s.art), ["aufwaermen", "test", "halten"]);
  const [, t, h] = p.schritte;
  assert.deepEqual([t.name, t.hinweis, t.skala, t.versuche], ["B eins", "Einzeln.", 15, 2]);
  assert.deepEqual([h.ausTest, h.ziel, h.ziel_von, h.name], [true, null, 4, "Plan B1"]);
});

test("Stufe ohne Testeintrag wird selbst getestet", () => {
  const p = neuerPlan();
  p.pfade.Beta.aktuell = 1;
  const s = tagesplan(p, [], "2030-03-05", "2030-03-05").schritte;
  assert.deepEqual([s[1].art, s[1].stufe, s[2].ausTest, s[2].name], ["test", "B2", true, "B2"]);
});

test("Ruhetag, vor dem Start, Vorschau", () => {
  assert.deepEqual(tagesplan(plan, [], "2030-03-06", "2030-03-06"), { datum: "2030-03-06", frei: true });
  assert.equal(tagesplan(plan, [], "2030-03-01", "2030-03-01").frei, true);
  const mo = tagesplan(plan, [], "2030-04-01", "2030-03-20");
  assert.deepEqual([mo.vorschau, mo.skill], [true, "Alpha, Gamma"]);
  const di = tagesplan(plan, [], "2030-04-02", "2030-03-20");
  assert.deepEqual([di.vorschau, di.skill], [true, "Beta"]);
  assert.equal(tagesplan(plan, [], "2030-03-25", "2030-03-20").vorschau, false);
  const spaeter = tagesplan(plan, [], "2030-04-01", "2030-04-01");
  assert.deepEqual([spaeter.vorschau, spaeter.skill], [false, "Alpha"]);
});

test("Künftige Tage bekommen keinen erfundenen Pausenabzug", () => {
  assert.equal(tagesplan(plan, basis, "2030-03-22", "2030-03-06").schritte[1].ziel, 10);
  assert.equal(tagesplan(plan, basis, "2030-03-22", "2030-03-18").schritte[1].ziel, 8);
});

test("leichter: Name und Figur", () => {
  const s = tagesplan(plan, [...basis, weh("2030-03-08")], "2030-03-12", "2030-03-12").schritte[1];
  assert.deepEqual([s.name, s.leichter, s.figur], ["B eins abgestützt", true, "fB1"]);
});

test("satz: jede Variante", () => {
  const sagt = (t, heute) => tagesplan(plan, t, heute, heute).satz;
  assert.equal(sagt([], "2030-03-05"), null);
  assert.equal(sagt([...basis, weh("2030-03-08")], "2030-03-12"), "Beta: letztes Mal Schmerzen. Heute eine Stufe leichter, nur schmerzfrei.");
  const zurueck = [...basis, weh("2030-03-08"), drei("2030-03-12", 10)];
  assert.equal(sagt(zurueck, "2030-03-15"), "Beta: heute noch eine Stufe leichter.");
  assert.equal(sagt([...zurueck, drei("2030-03-15", 10)], "2030-03-19"), "Zwei Trainings schmerzfrei. Heute wieder B1, 8 statt 10 Sekunden.");
  assert.equal(sagt(basis, "2030-03-19"), "14 Tage Pause. Heute 8 statt 10 Sekunden.");
  assert.equal(sagt(basis, "2030-03-08"), "Beta: Am Dienstag fehlte 1 Sekunde.");
  assert.equal(sagt([...basis, drei("2030-03-08", 10, 9)], "2030-03-12"), "Beta: Am Freitag fehlten zusammen 3 Sekunden.");
  assert.equal(sagt([...basis, drei("2030-03-08", 10, 9)], "2030-03-15"), "Beta: Am 8. März fehlten zusammen 3 Sekunden.");
  assert.equal(sagt([...basis, drei("2030-03-08", 10)], "2030-03-12"), "Beta: Am Freitag alle Sätze geschafft. Heute 11 Sekunden.");
  assert.equal(tagesplan(plan, basis, "2030-03-08", "2030-03-07").satz, null);
});

// Streak: Mo 4.3. bis So 17.3., Trainingstage mit ende
const tage = (liste, ende = "fertig") => liste.map(d => tr("2030-03-" + d, [], ende));

test("Streak: zählen, heute offen, vor dem Start", () => {
  assert.deepEqual(streak(plan, [], "2030-03-01"), { zahl: 0, eingefroren: false, geschafft: 0 });
  assert.equal(streak(plan, tage(["04"]), "2030-03-05").zahl, 1);
  assert.equal(streak(plan, tage(["04", "05"]), "2030-03-06").zahl, 3);
  assert.equal(streak(plan, [...tage(["04"]), ...tage(["05"], "schmerz")], "2030-03-05").zahl, 2);
});

test("Streak: einfrieren, auftauen, Rückfall, vorzeitig", () => {
  assert.deepEqual(streak(plan, tage(["04"]), "2030-03-06"), { zahl: 1, eingefroren: true, geschafft: 1 });
  assert.deepEqual(streak(plan, tage(["04", "07"]), "2030-03-07"), { zahl: 1, eingefroren: true, geschafft: 2 });
  assert.deepEqual(streak(plan, tage(["04", "07", "08"]), "2030-03-08"), { zahl: 4, eingefroren: false, geschafft: 0 });
  assert.deepEqual(streak(plan, tage(["04", "08"]), "2030-03-08"), { zahl: 1, eingefroren: true, geschafft: 1 });
  assert.deepEqual(streak(plan, [...tage(["04"]), ...tage(["05"], "vorzeitig")], "2030-03-05"), { zahl: 1, eingefroren: true, geschafft: 0 });
  assert.equal(streak(plan, [...tage(["04"]), ...tage(["05"], null)], "2030-03-05").eingefroren, false);
});

test("Streak: Schmerzpause zählt als ok", () => {
  const t = [testTag, weh("2030-03-08"), weh("2030-03-12"), ...tage(["04", "07", "11", "14"])];
  assert.deepEqual(streak(plan, t, "2030-03-18"), { zahl: 14, eingefroren: false, geschafft: 0 });
});

const SCHMERZTEXT = "Beta: letztes Mal Schmerzen. Heute eine Stufe leichter, nur schmerzfrei.";
const autsch = (datum, extra = {}) => tr(datum, [satz(1, 0, null, { art: "schmerz", schmerz: true, ...extra })], "schmerz");

test("Schmerz auf höherer Stufe: nicht leichter, aber Text und Folge", () => {
  const hoch = datum => tr(datum, [probe(1, 5, { stufe: "B2", schmerz: true })], "schmerz");
  const t = [...basis, hoch("2030-03-08")];
  const s = beta(t, "2030-03-12");
  assert.deepEqual([s.leichter, s.ziel, s.letzte], [false, 10, [17, 9, 10]]);
  assert.equal(tagesplan(plan, t, "2030-03-12", "2030-03-12").satz, SCHMERZTEXT);
  assert.equal(beta([...t, hoch("2030-03-12")], "2030-03-15").pausiertBis, "2030-03-19");
});

test("Schmerz ohne Skill hat keine Folge", () => {
  const t = [...basis, autsch("2030-03-08", { skill: null, stufe: null })];
  assert.deepEqual(beta(t, "2030-03-12"), beta(basis, "2030-03-12"));
});

test("Schmerz vor dem ersten Test: leichter mit Ersatzziel, Test erst danach", () => {
  const p = neuerPlan();
  p.regeln.schmerz.ziel_ohne_test = 5;
  const plant = (t, d) => tagesplan(p, t, d, d);
  const t = [autsch("2030-03-05")];
  const eins = plant(t, "2030-03-08");
  assert.deepEqual([eins.art, eins.satz], ["training", SCHMERZTEXT]);
  assert.deepEqual([eins.schritte[1].leichter, eins.schritte[1].ziel], [true, 5]);
  t.push(drei("2030-03-08", 5, 5, { leichter: true }), drei("2030-03-12", 5, 5, { leichter: true }));
  assert.equal(plant(t, "2030-03-15").art, "starttest");
});

test("Schmerz nach sauberen Sätzen: leichter, Ziel nicht erhöht", () => {
  const tag = drei("2030-03-08", 10);
  tag.saetze.push(...autsch("2030-03-08").saetze);
  const s = beta([...basis, tag], "2030-03-12");
  assert.deepEqual([s.leichter, s.ziel], [true, 10]);
  const allein = beta([...basis, autsch("2030-03-15")], "2030-03-19");
  assert.deepEqual([allein.ziel, allein.zielOhnePause, allein.tagePause], [8, 10, 14]);
});

test("Schmerz direkt nach der Pausenwoche sperrt, bis es geklärt ist", () => {
  const t = [...basis, weh("2030-03-08"), weh("2030-03-12"), weh("2030-03-19")];
  const s = beta(t, "2030-05-03");
  assert.deepEqual([s.gesperrt, s.pausiertBis], [true, "9999-12-31"]);
  const p = tagesplan(plan, t, "2030-03-22", "2030-03-22");
  assert.equal(p.schritte.some(s => s.art === "halten"), false);
  assert.equal(p.satz, "Beta ist gesperrt, bis du die Schmerzen ärztlich oder in der Physiotherapie hast anschauen lassen.");
  const frei = neuerPlan();
  frei.pfade.Beta.geklaert = "2030-03-19";
  const danach = beta(t, "2030-03-22", frei);
  assert.deepEqual([danach.gesperrt, danach.pausiertBis, danach.leichter], [false, null, true]);
});

test("Schmerz erst im zweiten Training nach der Pause sperrt nicht", () => {
  const t = [...basis, weh("2030-03-08"), weh("2030-03-12"), drei("2030-03-19", 10, 10, { leichter: true }), weh("2030-03-22")];
  assert.equal(beta(t, "2030-03-26").gesperrt, false);
});

test("Hinweis am Halten-Schritt, bei leichter keiner", () => {
  const p = neuerPlan();
  p.hinweise.B1 = "Tipp.";
  const hinweis = t => tagesplan(p, t, "2030-03-12", "2030-03-12").schritte[1].hinweis;
  assert.equal(hinweis(basis), "Tipp.");
  assert.equal(hinweis([...basis, weh("2030-03-08")]), null);
});

test("Aufwärmen folgt leichter und Pause, der Plan bleibt", () => {
  const p = neuerPlan();
  p.tage[1].schritte[0] = { ...warm, uebungen: ["x", "Plan B1 zur Probe"] };
  const vorher = structuredClone(p);
  const uebungen = (t, d) => tagesplan(p, t, d, d).schritte[0].uebungen;
  assert.deepEqual(uebungen(basis, "2030-03-12"), ["x", "Plan B1 zur Probe"]);
  assert.deepEqual(uebungen([...basis, weh("2030-03-08")], "2030-03-12"), ["x", "B eins abgestützt, zur Probe"]);
  assert.deepEqual(uebungen([...basis, weh("2030-03-08"), weh("2030-03-12")], "2030-03-15"), ["x"]);
  assert.deepEqual(p, vorher);
});

test("ein Testversuch mit Schmerzen ist kein Maß", () => {
  const nur = beta([tr("2030-03-05", [probe(1, 0, { schmerz: true })], "schmerz", "starttest")], "2030-03-08");
  assert.equal(nur.ziel, null);
  assert.equal(nur.leichter, true);
  const zwei = beta([tr("2030-03-05", [probe(1, 15), probe(2, 20, { schmerz: true })], "schmerz", "starttest")], "2030-03-08");
  assert.equal(zwei.ziel, 9);
});

test("Schmerz auf höherer Stufe: sie fällt aus der Testliste", () => {
  const namen = trainings => tagesplan(plan, trainings, "2030-03-07", "2030-03-07").schritte.filter(s => s.art === "test").map(s => s.name);
  assert.deepEqual(namen([]), ["A eins", "A zwei", "Frei"]);
  assert.deepEqual(namen([tr("2030-03-04", [satz(1, 0, null, { art: "schmerz", skill: "Alpha", stufe: "A2", schmerz: true })], "schmerz")]), ["A eins", "Frei"]);
});

// Neu: Fieber, Video, Aufstieg, zurück, Klimmzüge
const mit = (t, felder) => ({ ...t, ...felder });
const nur = (datum, felder) => ({ ...tr(datum, [], null), ...felder });
const krank = (datum, fieber = datum) => nur(datum, { krank: { fieber } });
const video = (haken, sauber_bis = null) => ({ videos: { "Plan B1": { haken, sauber_bis } } });
const am = d => "2030-03-" + String(d).padStart(2, "0");
const plant = (t, d, heute = d, p = plan) => tagesplan(p, t, d, heute);

test("Fieber sperrt ab der Meldung, nie davor", () => {
  const t = [krank(am(11))];
  assert.deepEqual(plant(t, am(11)), { datum: am(11), frei: true, krankBis: am(13) });
  assert.equal(plant(t, am(12), am(11)).krankBis, am(13));
  assert.deepEqual(plant(t, am(13), am(11)), { datum: am(13), frei: true });
  assert.equal(plant(t, am(8), am(11)).frei, false);
  assert.equal(plant([krank(am(12), am(11))], am(12)).krankBis, am(13));
  for (const f of [krank(am(11), null), nur(am(11), { krank: null })]) assert.equal(plant([f], am(11)).frei, false);
});

test("Fieber: Starttest rückt nach und kommt nach dem Zurücknehmen wieder", () => {
  assert.equal(plant([krank(am(5))], am(8), am(5)).art, "starttest");
  assert.equal(plant([nur(am(5), { krank: null })], am(5)).art, "starttest");
  assert.equal(plant([krank(am(5), null)], am(5)).art, "starttest");
});

test("Fieber: Streak läuft wie an Ruhetagen", () => {
  const t = [...tage(["04"]), krank(am(5))];
  assert.equal(streak(plan, t, am(5)).zahl, 2);
  assert.deepEqual(streak(plan, t, am(6)), { zahl: 3, eingefroren: false, geschafft: 0 });
});

test("War krank: 20 % weniger, einmal, dann wieder das alte Ziel", () => {
  const t = [testTag, krank(am(7), am(5))];
  const s = beta(t, am(8));
  assert.deepEqual([s.krank, s.ziel, s.zielOhnePause, s.tagePause], [true, 8, 10, null]);
  assert.equal(plant(t, am(8)).satz, "Nach der Krankheit heute 8 statt 10 Sekunden.");
  assert.equal(beta([testTag, krank(am(8), null)], am(8)).ziel, 8);
  const nach = beta([...t, drei(am(8), 8)], am(12));
  assert.deepEqual([nach.krank, nach.ziel], [false, 10]);
  assert.equal(beta([...t, drei(am(8), 8, 6)], am(12)).ziel, 8);
  assert.equal(beta([testTag, krank(am(15))], am(19)).ziel, 8);
  assert.equal(beta([testTag, krank(am(15)), drei(am(19), 8)], am(22)).ziel, 10);
});

test("War krank: künftige Tage zeigen den Abzug, alte Meldungen wirken nicht", () => {
  assert.equal(plant([testTag, krank(am(7))], am(12), am(8)).schritte[1].ziel, 8);
  assert.equal(beta([testTag, krank(am(4))], am(8)).ziel, 10);
  assert.equal(beta([krank(am(4))], am(5)).krank, false);
});

test("Video: nur die saubere Zeit zählt, die Eingabe bleibt", () => {
  const t = [mit(testTag, { videos: { "B eins": { haken: [true, false, true], sauber_bis: 10 } } })];
  const vorher = structuredClone([t, plan]);
  assert.equal(beta(t, am(8)).ziel, 6);
  plant(t, am(8));
  offeneVideos(plan, t, am(8));
  klimmzugFrage(plan, t, am(11));
  assert.deepEqual([t, plan], vorher);
});

test("Video: fehlender Haken hält das Ziel und verlangt neu zu filmen", () => {
  const t = [testTag, ...[8, 12, 15].map(d => mit(drei(am(d), 10), video([true, false, true], 5)))];
  const s = beta(t, am(19));
  assert.deepEqual([s.ziel, s.filmen], [10, true]);
  assert.equal(plant(t, am(19)).satz, "Beta: Im Video vom Freitag fehlte ein Haken. Heute 10 Sekunden. Bitte einen Satz filmen.");
  assert.equal(beta([testTag, mit(drei(am(8), 10, 12), video([false, true, true], 10))], am(12)).ziel, 11);
});

// Test mit 20 s: Ziel 12, dann 13, 14, 15 = Grenze von B1.
const hoch = [tr(am(5), [probe(1, 20), satz(2, 12, 12), satz(3, 12, 12)], "fertig", "starttest"), drei(am(8), 13), drei(am(12), 14)];
const eins = [...hoch, drei(am(15), 15)];
const gut = d => mit(drei(am(d), 15), video([true, true, true]));
const fehlt = d => mit(drei(am(d), 15), video([true, true, false], 14));
const WARTET = { stufe: "B2", klimmzuege: 8 };
const zuege = (d, n = 8) => nur(am(d), { klimmzuege: n });
const oben = [...eins, gut(19), zuege(21)];

test("Video beim Test: alle Sätze in der sauberen Zeit geschafft heißt +1, sonst bleibt das Ziel", () => {
  const ue = { uebung: "B eins" };
  const tag = bis => mit(tr(am(5), [probe(1, 15), satz(2, 9, 9, ue), satz(3, 9, 9, ue)], "fertig", "starttest"),
    { videos: { "B eins": { haken: [true, false, true], sauber_bis: bis } } });
  assert.equal(beta([tag(10)], am(8)).ziel, 7);
  assert.equal(beta([tag(4)], am(8)).ziel, 2);
  // Der Tag zählt nicht als verfehlt: erst drei weitere würden senken.
  assert.equal(beta([tag(4), drei(am(8), 2, 1), drei(am(12), 2, 1)], am(15)).ziel, 2);
});

test("Aufstieg: erst filmen, dann steigen", () => {
  assert.equal(beta(hoch, am(15)).filmen, false);
  const s = beta(eins, am(19));
  assert.deepEqual([s.ziel, s.filmen, ausblick(s)], [15, true, "Nächstes Mal filmen."]);
  const p = plant(eins, am(19));
  assert.deepEqual([p.schritte[1].filmen, p.schritte[1].hinweis], [true, "Bitte einen Satz filmen."]);
  assert.equal(p.satz, "Beta: Am Freitag alle Sätze geschafft. Heute 15 Sekunden. Bitte einen Satz filmen.");
  const ohne = beta([...eins, drei(am(19), 15)], am(22));
  assert.deepEqual([ohne.wartet, ohne.filmen], [null, true]);
  for (const t of [[...eins, gut(19)], [...hoch, gut(15), drei(am(19), 15)]]) {
    const w = beta(t, am(22));
    assert.deepEqual([w.stufe, w.wartet, w.filmen], ["B1", WARTET, false]);
    assert.equal(ausblick(w), "Für B2 fehlen noch 8 saubere Klimmzüge.");
    assert.equal(plant(t, am(22)).satz, "Beta: Grenze geschafft. Für B2 fehlen noch 8 saubere Klimmzüge.");
  }
});

test("Aufstieg: fehlender Haken oder Lücke beginnt die Serie neu, Krankheit nicht", () => {
  assert.equal(beta([...eins, fehlt(19), gut(22)], am(26)).wartet, null);
  assert.deepEqual(beta([...eins, fehlt(19), gut(22), drei(am(26), 15)], am(29)).wartet, WARTET);
  assert.equal(beta([...eins, drei(am(19), 15, 12), gut(22)], am(26)).wartet, null);
  const k = [...eins, krank(am(18), am(16))];
  assert.equal(beta(k, am(19)).ziel, 12);
  assert.deepEqual(beta([...k, drei(am(19), 12), gut(22)], am(26)).wartet, WARTET);
  assert.equal(beta([...k, mit(drei(am(19), 12), video([true, false, true], 12)), gut(22)], am(26)).wartet, null);
});

test("Aufstieg: Klimmzüge später oder schon früher, Startwert, kein Test", () => {
  assert.equal(beta([...eins, gut(19), zuege(25, 7)], am(26)).stufe, "B1");
  assert.equal(beta([zuege(1), ...eins, gut(19)], am(22)).stufe, "B2");
  const s = beta(oben, am(22));
  assert.deepEqual([s.stufe, s.nr, s.ziel, s.aufgestiegen, ausblick(s)], ["B2", 2, 5, "B1", "Nächstes Mal B2."]);
  const p = plant(oben, am(22));
  assert.deepEqual([p.art, p.schritte[1].name, p.schritte[1].ziel], ["training", "B2", 5]);
  assert.equal(p.satz, "B1 geschafft. Heute B2, 5 Sekunden.");
  assert.equal(beta([tr(am(1), [probe(1, 15, { stufe: "B2" })]), ...oben], am(22)).ziel, 9);
  assert.equal(beta([...oben, drei(am(22), 5, 5, { stufe: "B2" })], am(26)).aufgestiegen, null);
});

test("Aufstieg: verlangt die Stufe einen Satz, reicht einer von drei", () => {
  const p = neuerPlan();
  const einer = d => tr(am(d), [satz(1, 15, 15), satz(2, 9, 15), satz(3, 8, 15)]);
  const zwei = [...hoch, einer(15), mit(einer(19), video([true, true, true]))];
  assert.equal(beta(zwei, am(22), p).wartet, null);
  p.pfade.Beta.stufen[0].aufstieg.saetze = 1;
  assert.equal(beta([...hoch, einer(15)], am(19), p).filmen, true);
  assert.deepEqual(beta(zwei, am(22), p).wartet, WARTET);
});

test("Aufstieg: nie bei vorläufig, Schmerzen löschen ihn", () => {
  const p = neuerPlan();
  p.pfade.Beta.stufen[0].vorlaeufig = true;
  const s = beta(oben, am(22), p);
  assert.deepEqual([s.stufe, s.wartet], ["B1", null]);
  assert.equal(beta(eins, am(19), p).filmen, false);
  assert.equal(beta([...eins, gut(19), weh(am(22)), zuege(25)], am(26)).stufe, "B1");
});

test("zurück von Hand", () => {
  const zurueck = { stufen: { Beta: "B1" } };
  const davor = beta([...oben, nur(am(22), zurueck)], am(22));
  assert.deepEqual([davor.stufe, davor.ziel, davor.aufgestiegen, davor.wartet], ["B1", 15, null, null]);
  assert.equal(beta([...oben, nur(am(22), zurueck), gut(26)], am(29)).wartet, null);
  const danach = [...oben, mit(drei(am(22), 5, 5, { stufe: "B2" }), zurueck)];
  assert.equal(beta(danach, am(22)).stufe, "B2");
  assert.deepEqual([beta(danach, am(23)).stufe, beta(danach, am(23)).ziel], ["B1", 15]);
  const selbertag = [zuege(1), ...eins, mit(gut(19), zurueck)];
  assert.deepEqual([beta(selbertag, am(20)).stufe, beta(selbertag, am(20)).ziel], ["B1", 15]);
});

test("Klimmzug-Frage: Wochentag, vier Wochen, wartet, erledigt", () => {
  const wochen = [testTag, drei(am(12), 10), drei(am(19), 11), drei(am(26), 12)];
  const frage = { letzte: null, stufe: "B2", noetig: 8, verbessert: 5 };
  assert.equal(klimmzugFrage(plan, wochen, am(25)), null);
  assert.deepEqual(klimmzugFrage(plan, wochen, "2030-04-01"), frage);
  assert.equal(klimmzugFrage(plan, wochen, "2030-04-02"), null);
  assert.deepEqual(klimmzugFrage(plan, [...wochen, zuege(18, 6)], "2030-04-01"), { ...frage, letzte: 6 });
  assert.equal(klimmzugFrage(plan, [...wochen, zuege(18)], "2030-04-01"), null);
  assert.deepEqual(klimmzugFrage(plan, [...wochen, nur("2030-04-01", { klimmzuege: 8 })], "2030-04-01"), frage);
  assert.equal(klimmzugFrage(plan, [testTag, autsch(am(12)), drei(am(19), 11), drei(am(26), 12)], "2030-04-01"), null);
  assert.deepEqual(klimmzugFrage(plan, [...eins, gut(19)], am(25)), frage);
  assert.equal(klimmzugFrage(plan, oben, am(25)), null);
});

test("offene Videos der letzten 7 Tage", () => {
  const t = [...eins, drei(am(19), 15)];
  assert.deepEqual(offeneVideos(plan, t, am(22)), [{ datum: am(19), uebung: "Plan B1" }]);
  assert.deepEqual(offeneVideos(plan, [...eins, mit(drei(am(19), 15), video(null))], am(22)), []);
  assert.deepEqual(offeneVideos(plan, t, am(27)), []);
  assert.deepEqual(offeneVideos(plan, [testTag], am(6)), [{ datum: am(5), uebung: "B eins" }]);
});

test("ohne Checklisten, Klimmzug-Frage und Klimmzüge läuft alles weiter", () => {
  const p = neuerPlan();
  delete p.checklisten;
  delete p.regeln.klimmzug_frage;
  delete p.pfade.Beta.stufen[1].klimmzuege;
  assert.equal(plant(eins, am(19), am(19), p).schritte[1].filmen, false);
  assert.equal(klimmzugFrage(p, eins, am(25)), null);
  assert.equal(beta([...eins, gut(19)], am(22), p).stufe, "B2");
});

const start = (d, fieber = null) => nur(d, { krank: { fieber, offen: true } });
const gesund = (d, fieber = null) => nur(d, { krank: { fieber } });

test("Bin krank: frei bis Bin gesund, künftige Tage normal, die Tage dazwischen bleiben frei", () => {
  const t = [start(am(5))];
  assert.equal(istKrank(t, am(4)), false);
  assert.deepEqual(plant(t, am(8)), { datum: am(8), frei: true, krank: true });
  assert.equal(plant(t, am(8), am(5)).art, "starttest");
  const beide = [...t, gesund(am(12))];
  assert.equal(plant(beide, am(8), am(12)).krank, true);
  assert.equal(plant(beide, am(12)).frei, false);
  assert.equal(plant([gesund(am(5))], am(5)).art, "starttest");
  assert.equal(istKrank([...beide, nur(am(14), { krank: null })], am(14)), false);
  assert.equal(istKrank([krank(am(5))], am(5)), false);
});

test("Bin krank: Sätze bleiben, Streak läuft, Fieber sperrt danach", () => {
  const mitSaetzen = { ...testTag, krank: { fieber: null, offen: true } };
  assert.equal(plant([mitSaetzen], am(5)).frei, false);
  assert.equal(streak(plan, [...tage(["04"]), start(am(5))], am(8)).eingefroren, false);
  assert.deepEqual(plant([start(am(5)), gesund(am(12), am(11))], am(12)), { datum: am(12), frei: true, krankBis: am(13) });
  assert.deepEqual(plant([start(am(5), am(5))], am(5)), { datum: am(5), frei: true, krankBis: am(7), krank: true });
});
