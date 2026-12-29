import test from "node:test";
import assert from "node:assert/strict";
import * as inhalt from "../inhalt.js";
import { verteile, bauePlan, pruefeEinrichtung, aendern, voll, neueSkills, mitAuswahl } from "../freunde.js";
import { plusTage, tagesplan, streak, skillStand, ausblick } from "../regeln.js";

const SKILLS = ["Front Lever", "Planche", "Handstand"];
const SPLITS = {
  ul: { 0: "Upper", 1: "Lower", 3: "Upper", 4: "Lower" },
  ppl: { 0: "Push", 2: "Pull", 4: "Beine" },
  gk: { 0: "Ganzkörper", 2: "Ganzkörper", 4: "Ganzkörper" },
  own: { 5: "A", 6: "B" },
  none: { 1: "", 2: "" },
};
const ALLE = Object.keys(inhalt.PFADE);
const teile = liste => liste.reduce((k, s) => [...k, ...k.map(t => [...t, s])], [[]]);
const KOMBIS = teile(ALLE).filter(k => k.length && k.every((s, i) => !voll(k.slice(0, i), s)));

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
    for (const skill of ALLE) skillStand(plan, [], skill, "2027-01-01");
  }
});

const warm = (plan, datum, trainings = []) => tagesplan(plan, trainings, datum, datum).schritte[0].uebungen;

test("Tag mit allen Skills: Reihenfolge und Aufwärmen ohne Doppelte", () => {
  const e = { ...einrichtung("ul", SKILLS), belegung: Object.fromEntries(SKILLS.map(s => [s, [0]])) };
  const [mo, di, mi] = bauePlan(e).tage;
  assert.equal(mo.skill, "Handstand, Planche, Front Lever");
  assert.deepEqual(mo.schritte.map(s => s.name), ["Aufwärmen", "Frogstand", "Planche Lean", "Tuck Front Lever"]);
  assert.deepEqual(mo.schritte[0].skills, SKILLS);
  const u = warm(bauePlan(e), "2026-12-28");
  assert.equal(new Set(u).size, u.length);
  assert.equal(u.length, 8);
  assert.doesNotMatch(Object.values(inhalt.AUFWAERMEN).flat(Infinity).join(), /stütz|klimmz|dips|push/i);
  for (const skill of ALLE) assert.ok(inhalt.AUFWAERMEN[skill].length === 3 && inhalt.AUFWAERMEN[skill].every(x => x.length), skill);
  assert.deepEqual(di, { tag: "Di", ruhetag: true, danach: "Lower" });
  assert.deepEqual(mi, { tag: "Mi", ruhetag: true });
});

test("Sätze, Sekunden und Klimmzüge wie in der Tabelle im Bauplan", () => {
  const tabelle = {
    "Front Lever": ["3 × 15", "3 × 10 ab 8", "3 × 10", "3 × 8", "3 × 5"],
    Planche: ["3 × 20", "3 × 15", "3 × 10", "3 × 8", "3 × 5"],
    Handstand: ["3 × 20", "3 × 30", "1 × 10", "1 × 30"],
    "L-Sit": ["3 × 15", "3 × 10", "3 × 15", "3 × 5"],
    Ellenbogenhebel: ["3 × 10", "3 × 10", "3 × 15"],
    "Back Lever": ["3 × 30", "3 × 15", "3 × 10", "3 × 8", "3 × 5"],
    "Human Flag": ["3 × 20", "3 × 10", "3 × 5", "3 × 5"],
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

const TAGE_UL = Object.entries(SPLITS.ul).map(([tag, name]) => ({ tag: Number(tag), name }));

test("verteile: feste Tage bleiben, zweiter schwerer Skill weicht aus", () => {
  const { plan } = verteile(["Front Lever", "Back Lever", "L-Sit"], TAGE_UL, { "Front Lever": [1, 4] });
  assert.deepEqual(plan["Front Lever"], [1, 4]);
  assert.deepEqual(plan["Back Lever"], [0, 3]);
  assert.equal(plan["L-Sit"].length, 2);
  assert.deepEqual(verteile(["Planche", "Front Lever"], TAGE_UL).plan, { "Front Lever": [1, 4], Planche: [0, 3] });
});

test("voll, neueSkills und die Grenze in der Einrichtung", () => {
  assert.equal(voll(["Front Lever"], "Planche"), false);
  assert.equal(voll(["Front Lever", "Planche"], "Back Lever"), true);
  assert.equal(voll(["Front Lever", "Planche"], "Handstand"), false);
  assert.equal(voll(["L-Sit"], "Handstand"), true);
  const aktuell = ["Front Lever", "Planche", "Handstand"];
  assert.deepEqual(neueSkills({ aktuell, fertig: [], weg: [], dazu: [] }), aktuell);
  assert.deepEqual(neueSkills({ aktuell, fertig: ["Front Lever"], weg: [], dazu: ["Back Lever"] }), ["Planche", "Handstand", "Back Lever"]);
  assert.deepEqual(neueSkills({ aktuell, fertig: ["Front Lever", "Handstand"], weg: ["Planche"], dazu: ["Human Flag"] }), ["Front Lever", "Handstand", "Human Flag"]);
  const e = einrichtung();
  for (const skills of [["Front Lever", "Planche", "Back Lever"], ["Handstand", "L-Sit"]])
    assert.throws(() => pruefeEinrichtung({ ...e, skills, belegung: {} }));
});

// Erfundener Plan im Aufbau eines eigenen plan.json.
function eigenerPlan() {
  const warm = (...uebungen) => ({ art: "aufwaermen", name: "Aufwärmen", ab_minute: 0, uebungen });
  const halten = (skill, ab_minute) => {
    const { name: stufe, uebung: name, figur } = inhalt.PFADE[skill].stufen[0];
    return { art: "halten", name, skill, stufe, figur, ab_minute, saetze: 3 };
  };
  const fl = tag => ({
    tag, skill: "Front Lever", minuten: 16, danach: "Lower 1", normales_training: ["Kniebeuge"],
    schritte: [warm("Armkreisen", "Tuck Front Lever zur Probe"), halten("Front Lever", 6), { art: "aufwaermen", name: "Beine", ab_minute: 11, uebungen: ["Hocke"] }],
  });
  const hs = tag => ({ tag, skill: "Handstand", minuten: 11, danach: "Upper 1", schritte: [warm("Armkreisen"), halten("Handstand", 8)] });
  const beide = tag => ({ tag, skill: "Handstand, Planche", minuten: 13, danach: "Upper 1", schritte: [warm("Armkreisen"), halten("Handstand", 8), halten("Planche", 10)] });
  const pfade = Object.fromEntries(["Front Lever", "Planche", "Handstand"].map(s => [s, { ...inhalt.PFADE[s], einstieg: false }]));
  const { einstieg, ...regeln } = inhalt.REGELN;
  return {
    version: 1, start: "2027-01-04",
    tage: [hs("Mo"), fl("Di"), { tag: "Mi", ruhetag: true }, hs("Do"), fl("Fr"), { tag: "Sa", ruhetag: true }, { tag: "So", ruhetag: true }],
    vorschau: { ab: "2027-03-01", tage: [beide("Mo"), beide("Do")] },
    pfade, regeln, checklisten: inhalt.CHECKLISTEN, hinweise: inhalt.HINWEISE, leichter: inhalt.LEICHTER, beschreibungen: inhalt.BESCHREIBUNGEN,
  };
}
const wahl = (skills, ab = "2027-02-01") => ({ datum: ab, saetze: [], auswahl: [{ ab, skills }] });

test("mitAuswahl: ohne oder mit kaputter Auswahl derselbe Plan", () => {
  const plan = eigenerPlan();
  assert.equal(mitAuswahl(plan, []), plan);
  const kaputt = [null, "x", 1, [], { ab: "morgen", skills: ["Planche"] }, { ab: "2027-02-01", skills: "Planche" }, { ab: "2027-02-01", skills: ["Muscle"] }];
  assert.equal(mitAuswahl(plan, kaputt.map(auswahl => ({ datum: "2027-02-01", saetze: [], auswahl: [auswahl] }))), plan);
  for (const auswahl of [null, 5, "x", {}, { ab: "2027-02-01", skills: ["L-Sit"] }]) assert.equal(mitAuswahl(plan, [{ datum: "2027-02-01", saetze: [], auswahl }]), plan);
});

test("mitAuswahl: Front Lever gegen Back Lever tauschen, davor bleibt alles", () => {
  const plan = eigenerPlan(), vorher = structuredClone(plan);
  const neu = mitAuswahl(plan, [wahl(["Handstand", "Planche", "Back Lever", "Human Flag", "L-Sit"])]);
  assert.deepEqual(plan, vorher);
  assert.deepEqual(neu.frueher, [{ bis: "2027-02-01", tage: vorher.tage }]);
  assert.deepEqual(neu.tage[0], vorher.tage[0]);
  const di = neu.tage[1];
  assert.equal(di.skill, "Back Lever");
  assert.equal(di.minuten, 16);
  assert.deepEqual(di.schritte.map(s => [s.name, s.ab_minute]), [["Aufwärmen", 0], [inhalt.PFADE["Back Lever"].stufen[0].uebung, 6], ["Beine", 11]]);
  assert.ok(!di.schritte[0].uebungen.some(u => u.startsWith("Tuck Front Lever")));
  assert.deepEqual(di.normales_training, ["Kniebeuge"]);
  assert.ok(neu.vorschau);
  assert.equal(neu.regeln.einstieg.anteil, inhalt.REGELN.einstieg.anteil);
  for (let i = 0; i < 28; i++) {
    const d = plusTage("2027-01-04", i);
    assert.deepEqual(tagesplan(neu, [], d, d), tagesplan(plan, [], d, d), d);
  }
});

test("mitAuswahl: zweite Wahl nach dem Training gilt erst morgen, die erste bleibt für heute", () => {
  const datei = { datum: "2027-02-02", saetze: [], auswahl: [
    { ab: "2027-02-02", skills: ["Handstand", "Back Lever"] }, { ab: "2027-02-03", skills: ["Handstand", "Human Flag"] }] };
  const plan = mitAuswahl(eigenerPlan(), [datei]);
  const am = d => tagesplan(plan, [], d, d).skill;
  assert.deepEqual([am("2027-01-26"), am("2027-02-02")], ["Front Lever", "Back Lever"]);
  assert.ok(!plan.tage.some(t => /Lever/.test(t.skill ?? "")));
});

test("mitAuswahl: Planche nur aus der Vorschau weg, abgewählter Tag wird Ruhetag und wieder frei", () => {
  const ohne = mitAuswahl(eigenerPlan(), [wahl(["Front Lever", "Handstand"])]);
  assert.equal(ohne.vorschau, undefined);
  assert.deepEqual(ohne.tage, eigenerPlan().tage);
  assert.deepEqual(ohne.frueher, []);
  const t = [wahl(["Handstand"]), wahl(["Handstand", "Back Lever"], "2027-03-01")];
  const leer = mitAuswahl(eigenerPlan(), t.slice(0, 1));
  assert.deepEqual(leer.tage[1], { tag: "Di", ruhetag: true, danach: "Lower 1" });
  const wieder = mitAuswahl(eigenerPlan(), [...t].reverse());
  assert.equal(wieder.tage[1].skill, "Back Lever");
  assert.deepEqual(wieder.tage[1].normales_training, ["Kniebeuge"]);
  assert.deepEqual(wieder.frueher.map(f => f.bis), ["2027-02-01", "2027-03-01"]);
});

test("mitAuswahl: jeder neue Skill beginnt mit dem Einstiegstest", () => {
  for (const skill of ["L-Sit", "Ellenbogenhebel", "Back Lever", "Human Flag"]) {
    const neu = mitAuswahl(eigenerPlan(), [wahl([skill])]);
    const d = Array.from({ length: 7 }, (_, i) => plusTage("2027-02-01", i))
      .map(d => tagesplan(neu, [], d, "2027-02-01")).find(p => !p.frei);
    assert.ok(d.schritte.some(s => s.art === "test" && s.skill === skill), skill);
  }
});

test("geschafft: oberste Stufe mit Zielzeit, bleibt nach Schmerz, „zurück“ setzt zurück", () => {
  const plan = bauePlan(einrichtung("ul", ["Handstand"]));
  plan.pfade.Handstand.einstieg = false;
  plan.pfade.Handstand.aktuell = 3;
  const tr = (datum, sekunden, extra) => ({ datum, ende: "fertig", saetze: [{ skill: "Handstand", stufe: "Freier Handstand 30 s", art: "satz", nr: 1, ziel: sekunden, sekunden, sauber: true, ...extra }] });
  const stand = t => skillStand(plan, t, "Handstand", "2027-03-01");
  assert.equal(stand([tr("2027-01-04", 29)]).geschafft, false);
  const fertig = [tr("2027-01-04", 30)];
  assert.equal(stand(fertig).geschafft, true);
  assert.match(ausblick(stand(fertig)), /^Ziel erreicht/);
  assert.equal(stand([...fertig, tr("2027-01-11", 5, { schmerz: true }), tr("2027-01-18", 10)]).geschafft, true);
  assert.equal(stand([...fertig, { datum: "2027-01-11", saetze: [], stufen: { Handstand: "Frogstand" } }]).geschafft, false);
});

test("Aufwärmen folgt der Stufe, nach Schmerzen die leichteste", () => {
  const { alle, "Front Lever": [leicht, mittel, weit] } = inhalt.AUFWAERMEN;
  const e = { ...einrichtung("ul", ["Front Lever"]), belegung: { "Front Lever": [0] } };
  const plan = bauePlan(e), { stufen } = plan.pfade["Front Lever"];
  for (const [aktuell, erwartet] of [[0, leicht], [2, mittel], [stufen.length - 1, weit]]) {
    plan.pfade = { ...inhalt.PFADE, "Front Lever": { ...inhalt.PFADE["Front Lever"], aktuell } };
    assert.deepEqual(warm(plan, "2027-01-04"), [...alle, ...erwartet], "Stufe " + aktuell);
  }
  const weh = { datum: "2027-01-04", art: "training", ende: "abgebrochen", saetze: [
    { uebung: stufen.at(-1).uebung, skill: "Front Lever", stufe: stufen.at(-1).name, art: "satz", nr: 1, ziel: 5, sekunden: 2, sauber: true, schmerz: true }] };
  assert.equal(skillStand(plan, [weh], "Front Lever", "2027-01-11").leichter, true);
  assert.deepEqual(warm(plan, "2027-01-11", [weh]), [...alle, ...leicht]);
});

test("mitAuswahl: neuer Skill bringt sein Aufwärmen mit, abgewählt ist es wieder weg", () => {
  const dazu = inhalt.AUFWAERMEN["Back Lever"][0];
  const mit = mitAuswahl(eigenerPlan(), [wahl(["Handstand", "Back Lever"])]);
  const u = warm(mit, "2027-02-02");
  assert.ok(u.includes("Armkreisen") && dazu.every(x => u.includes(x)), u.join());
  const ohne = mitAuswahl(eigenerPlan(), [wahl(["Handstand", "Back Lever"]), wahl(["Handstand", "Front Lever"], "2027-02-08")]);
  const danach = ohne.tage.flatMap(t => t.schritte ?? []).filter(s => s.art === "aufwaermen");
  assert.ok(danach.every(s => !s.skills?.includes("Back Lever")));
  assert.ok(warm(ohne, "2027-02-09").includes("Armkreisen"));
  assert.ok(!warm(ohne, "2027-02-09").includes(dazu[1]));
});
