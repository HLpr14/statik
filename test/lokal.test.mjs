import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";

const lager = new Map();
const speicher = {
  getItem: k => lager.get(k) ?? null,
  setItem: (k, v) => lager.set(k, String(v)),
  removeItem: k => lager.delete(k),
};
Object.defineProperty(globalThis, "localStorage", { configurable: true, value: speicher });
const echtesSetItem = speicher.setItem;

let anfragen = 0;
globalThis.fetch = async () => { anfragen++; throw new TypeError("kein Netz"); };

const s = await import("../speicher.js");

const einrichtung = (extra = {}) => ({
  version: 1, beginn: "2026-12-26", skills: ["Front Lever", "Handstand"],
  stand: { klimmzuege: 7, liegestuetze: null, dips: null }, split: "ul",
  tage: { 0: "Upper", 1: "Lower", 3: "Upper", 4: "Lower" }, belegung: { "Front Lever": [1, 4], Handstand: [0, 3] }, ...extra,
});
// Feste "Jetzt"-Zeit: die Prüfung lässt nur Tage bis morgen durch.
Date.now = () => Date.parse("2026-12-31T12:00:00Z");
const ECHT = Date;
globalThis.Date = class extends ECHT {
  constructor(...a) { a.length ? super(...a) : super(Date.now()); }
};
const zeit = m => `2026-12-28T10:${String(m).padStart(2, "0")}:00.000Z`;
const satz = (id, m = 1, extra = {}) => ({ id, geaendert: zeit(m), uebung: "Tuck", art: "satz", nr: 1, sekunden: m, ...extra });
// Jedes Feld, das die App schreibt.
const voll = (datum = "2026-12-28", extra = {}) => ({
  datum, art: "starttest", beginn: zeit(0), geaendert: zeit(1), ende: "fertig",
  saetze: [satz("Tuck/test/1", 1, { uebung: "Tuck", skill: "Front Lever", stufe: "Tuck", leichter: false, art: "test", ziel: null, gestoppt: 9.4, abzug: 1, sauber: true, schmerz: false }),
    satz("Etwas anderes/schmerz/1", 2, { uebung: "Etwas anderes", skill: null, stufe: null, art: "schmerz", gestoppt: null, schmerz: true })],
  videos: { Tuck: { haken: [true, false, true], sauber_bis: 5 }, Lean: { haken: null, sauber_bis: null } },
  krank: { fieber: null }, klimmzuege: 8, stufen: { "Front Lever": "Tuck" },
  stand: { klimmzuege: 8, liegestuetze: null, dips: 3 }, ...extra,
});
const sicherung = (trainings = {}, e = einrichtung()) => JSON.stringify({ art: "statik-sicherung", version: 1, erstellt: zeit(0), einrichtung: e, trainings });
const lokal = () => JSON.parse(lager.get("statik.lokal") ?? "{}");

beforeEach(() => {
  lager.clear();
  speicher.setItem = echtesSetItem;
  anfragen = 0;
});

test("istLokal und hatSchluessel", () => {
  assert.equal(s.istLokal(), false);
  s.einrichtungSpeichern(einrichtung());
  assert.equal(s.istLokal(), true);
  assert.equal(s.hatSchluessel(), false);
  s.tokenSetzen("github_pat_erfunden");
  assert.equal(s.istLokal(), false);
  assert.equal(s.hatSchluessel(), true);
});

test("Einrichtung speichern prüft, unbekannte Felder fallen weg", () => {
  assert.throws(() => s.einrichtungSpeichern(einrichtung({ skills: [] })), { art: "daten" });
  assert.equal(s.einrichtungLesen(), null);
  s.einrichtungSpeichern(einrichtung({ fremd: 1 }));
  assert.equal(s.einrichtungLesen().fremd, undefined);
  assert.equal(s.einrichtungLesen().beginn, "2026-12-26");
});

test("lokal: speichern, laden, Plan, zwischenstand, ohne fetch", async () => {
  s.einrichtungSpeichern(einrichtung());
  assert.deepEqual(await s.trainingSpeichern(voll("2026-12-29", { saetze: [satz("a")] })), { offen: 0, fehler: null });
  await s.trainingSpeichern(voll("2026-12-28", { saetze: [satz("a", 2, { schmerz: true })], ende: "schmerz" }));
  await s.trainingSpeichern(voll("2026-12-28", { saetze: [satz("b"), satz("a", 5)], ende: null, geaendert: zeit(9), stand: { klimmzuege: 10, liegestuetze: 1, dips: 1 } }));
  const r = await s.trainingsLaden();
  assert.equal(r.fehler, null);
  assert.deepEqual(r.trainings.map(t => t.datum), ["2026-12-28", "2026-12-29"]);
  const [t] = r.trainings;
  assert.deepEqual(t.saetze.map(x => [x.id, x.schmerz]), [["a", true], ["b", undefined]]);
  assert.equal(t.ende, "schmerz");
  assert.equal(t.stand.klimmzuege, 10);
  const plan = await s.planLaden();
  assert.equal(plan.fehler, null);
  assert.equal(plan.plan.tage.length, 7);
  assert.equal((await s.planLaden(() => { throw new Error("nein"); })).fehler.art, "daten");
  const z = s.zwischenstand();
  assert.deepEqual(z, { plan: plan.plan, trainings: r.trainings, fehler: null });
  assert.deepEqual(await s.warteschlangeSenden(), { offen: 0, fehler: null });
  assert.equal(anfragen, 0);
});

test("neueres stand gewinnt auch, wenn das ältere später gespeichert wird", async () => {
  s.einrichtungSpeichern(einrichtung());
  await s.trainingSpeichern(voll("2026-12-28", { geaendert: zeit(9), stand: { klimmzuege: 10, liegestuetze: null, dips: null } }));
  await s.trainingSpeichern(voll("2026-12-28", { geaendert: zeit(1) }));
  assert.equal(lokal()["2026-12-28"].stand.klimmzuege, 10);
});

test("Schreibfehler und kaputtes Original: Fehler, nichts gelöscht", async () => {
  s.einrichtungSpeichern(einrichtung());
  await s.trainingSpeichern(voll());
  lager.set("statik.trainings", "{}");
  const vorher = lager.get("statik.lokal");
  speicher.setItem = () => { throw new Error("voll"); };
  await assert.rejects(s.trainingSpeichern(voll("2026-12-29")), { art: "speicher" });
  assert.throws(() => s.sicherungEinlesen(sicherung({ "2026-12-30": voll("2026-12-30") })), { art: "speicher" });
  assert.equal(lager.get("statik.lokal"), vorher);
  assert.equal(lager.has("statik.trainings"), true);
  speicher.setItem = (k, v) => { if (k === "statik.einrichtung") throw new Error("voll"); echtesSetItem(k, v); };
  assert.throws(() => s.sicherungEinlesen(sicherung({ "2026-12-30": voll("2026-12-30") })), { art: "speicher" });
  assert.equal(lager.get("statik.lokal"), vorher);
  speicher.setItem = echtesSetItem;
  lager.set("statik.lokal", "{kaputt");
  await assert.rejects(s.trainingSpeichern(voll()), { art: "daten" });
  assert.equal((await s.trainingsLaden()).fehler.art, "daten");
  assert.equal(lager.get("statik.lokal"), "{kaputt");
});

test("Einrichtung lässt sich beim Einlesen nicht schreiben: Trainings zurück auf vorher", () => {
  speicher.setItem = (k, v) => { if (k === "statik.einrichtung") throw new Error("voll"); echtesSetItem(k, v); };
  assert.throws(() => s.sicherungEinlesen(sicherung({ "2026-12-28": voll() })), { art: "speicher" });
  assert.equal(lager.size, 0);
});

test("Sicherung hin und zurück, jedes Feld bleibt", async () => {
  s.einrichtungSpeichern(einrichtung());
  await s.trainingSpeichern(voll());
  const { text, fehlt } = s.sicherungErstellen();
  assert.deepEqual(fehlt, []);
  const datei = JSON.parse(text);
  assert.equal(datei.art, "statik-sicherung");
  assert.equal(datei.version, 1);
  lager.clear();
  assert.deepEqual(s.sicherungEinlesen(text), { trainings: 1 });
  assert.deepEqual(lokal(), { "2026-12-28": voll() });
  assert.equal(s.istLokal(), true);
  assert.equal(anfragen, 0);
});

test("unbekannte Felder und __proto__ fallen weg", () => {
  const roh = sicherung({ "2026-12-28": voll() }).replace('"datum":', '"__proto__":{"x":1},"boese":"<img>","datum":').replace('"nr":1', '"__proto__":{"x":1},"nr":1');
  s.sicherungEinlesen(roh);
  assert.deepEqual(lokal(), { "2026-12-28": voll() });
  assert.equal({}.x, undefined);
});

test("kaputte Datei ändert nichts", async () => {
  s.einrichtungSpeichern(einrichtung());
  await s.trainingSpeichern(voll());
  const vorher = JSON.stringify([...lager]);
  const mit = extra => sicherung({ "2026-12-29": voll("2026-12-29"), "2026-12-30": voll("2026-12-30", extra) });
  const mitSatz = extra => mit({ saetze: [{ ...satz("a"), ...extra }] });
  const kaputt = [
    "{", "null", "[]", " ".repeat(s.HOECHSTENS + 1), "ä".repeat(6e6 + 1), 5,
    mitSatz({ uebung: undefined }), mitSatz({ art: undefined }),
    mit({ krank: { fieber: "2027-01-01" } }), sicherung({}, einrichtung({ beginn: "2025-12-31" })),
    sicherung({}, einrichtung({ beginn: "2027-01-02" })), sicherung({}, einrichtung({ frueher: [{ bis: "2027-01-02", tage: {}, belegung: {} }] })),
    sicherung({ "2027-01-02": voll("2027-01-02") }), sicherung({ "2025-12-31": voll("2025-12-31") }),
    sicherung(Object.fromEntries(Array.from({ length: 4001 }, (_, i) => ["d" + i, 0]))),
    sicherung().replace("statik-sicherung", "x"), sicherung([]), sicherung({}, einrichtung({ version: 2 })), sicherung({}, null),
    sicherung({ "2026-12-31": voll("2026-12-30") }), sicherung({ "2026-02-30": voll("2026-02-30") }),
    sicherung().replace('"trainings":{}', '"trainings":{"__proto__":{}}'),
    mit({ saetze: {} }), mit({ saetze: [null] }),
    mit({ geaendert: 5 }), mit({ beginn: "gestern" }), mit({ art: "x" }), mit({ ende: "x" }),
    mit({ videos: [] }), mit({ videos: { constructor: { haken: null, sauber_bis: null } } }),
    mit({ videos: { A: { haken: "abc", sauber_bis: null } } }), mit({ videos: { A: null } }),
    mit({ krank: { fieber: "bald" } }), mit({ krank: {} }), mit({ krank: { fieber: null, offen: "ja" } }), mit({ klimmzuege: "<b>" }), mit({ klimmzuege: 1.5 }),
    mit({ stufen: { "Front Lever": {} } }), mit({ stufen: { x: "Tuck" } }), mit({ stand: { klimmzuege: -1 } }),
    mitSatz({ id: 1 }), mitSatz({ nr: 1e9 }), mitSatz({ sekunden: "1" }), mitSatz({ geaendert: undefined }),
    mitSatz({ skill: "toString" }), mitSatz({ uebung: "x".repeat(101) }), mitSatz({ stufe: "__proto__" }),
    mitSatz({ sauber: 1 }), mitSatz({ art: "x" }), mitSatz({ ziel: "3" }),
  ];
  for (const [i, text] of kaputt.entries())
    assert.throws(() => s.sicherungEinlesen(text), { art: "datei" }, "Fall " + i);
  assert.equal(JSON.stringify([...lager]), vorher);
});

test("Einlesen führt Trainings zusammen und wählt die Einrichtung", async () => {
  const datei = sicherung({ "2026-12-28": voll("2026-12-28", { saetze: [satz("datei")] }) },
    einrichtung({ beginn: "2026-12-01", skills: ["Planche"], belegung: { Planche: [0] } }));
  // Ohne Training auf dem Gerät gewinnt die Datei.
  s.einrichtungSpeichern(einrichtung());
  s.sicherungEinlesen(datei);
  assert.deepEqual([s.einrichtungLesen().beginn, s.einrichtungLesen().skills], ["2026-12-01", ["Planche"]]);
  // Mit Training bleibt die Aufteilung des Geräts, der frühere Beginn gilt trotzdem.
  lager.clear();
  s.einrichtungSpeichern(einrichtung());
  await s.trainingSpeichern(voll("2026-12-28", { saetze: [satz("gerät")] }));
  s.sicherungEinlesen(datei);
  assert.deepEqual([s.einrichtungLesen().beginn, s.einrichtungLesen().skills], ["2026-12-01", ["Front Lever", "Handstand"]]);
  assert.deepEqual(lokal()["2026-12-28"].saetze.map(x => x.id), ["gerät", "datei"]);
});

test("zu lange Zeiten werden gekürzt, Zukunft wird jetzt, über 500 Sätze gehen", () => {
  const saetze = Array.from({ length: 501 }, (_, i) => satz("s" + i, 1, { sekunden: 1e6, ziel: 40000, geaendert: "2030-01-01T00:00:00Z" }));
  s.sicherungEinlesen(sicherung({ "2027-01-01": voll("2027-01-01", { saetze, geaendert: "2030-01-01T00:00:00Z", krank: { fieber: "2027-01-02" } }) }));
  const t = lokal()["2027-01-01"];
  assert.equal(t.saetze.length, 501);
  assert.deepEqual([t.saetze[0].sekunden, t.saetze[0].ziel], [36000, 36000]);
  assert.deepEqual([t.geaendert, t.saetze[0].geaendert], Array(2).fill("2026-12-31T12:00:00.000Z"));
});

test("sichern: zusatz gemischt, Beschädigtes in fehlt, Datei immer einlesbar", async () => {
  s.einrichtungSpeichern(einrichtung({ beginn: "2030-01-01", frueher: [{ bis: "2030-02-01", tage: {}, belegung: {} }] }));
  await s.trainingSpeichern(voll("2026-12-28", { saetze: [satz("a")] }));
  lager.set("statik.lokal", JSON.stringify({ ...lokal(), "2026-12-29": { kaputt: 1 }, "2026-12-27": voll("2026-12-27", { saetze: [satz("x", 1, { uebung: undefined })] }) }));
  const vorher = lager.get("statik.lokal");
  const { text, fehlt } = s.sicherungErstellen([voll("2026-12-28", { saetze: [satz("b")] }), voll("2026-12-30"), voll("2026-12-26", { saetze: null })]);
  assert.deepEqual(fehlt, ["2026-12-26", "2026-12-27", "2026-12-29"]);
  assert.equal(lager.get("statik.lokal"), vorher);
  const datei = JSON.parse(text);
  assert.deepEqual(Object.keys(datei.trainings), ["2026-12-28", "2026-12-30"]);
  assert.deepEqual(datei.trainings["2026-12-28"].saetze.map(x => x.id), ["a", "b"]);
  lager.clear();
  assert.deepEqual(s.sicherungEinlesen(text), { trainings: 2 });
  // Scheitert nur die gemischte Fassung, bleibt die gespeicherte in der Datei.
  const nochmal = s.sicherungErstellen([voll("2026-12-28", { klimmzuege: 1.5, geaendert: zeit(50) })]);
  assert.deepEqual(nochmal.fehlt, ["2026-12-28"]);
  assert.ok(JSON.parse(nochmal.text).trainings["2026-12-28"]);
  lager.set("statik.lokal", "[]");
  assert.throws(() => s.sicherungErstellen(), { art: "daten" });
});

test("Aufteilung der Datei rückt vor die des Geräts", async () => {
  const alt = { tage: { 0: "A" }, belegung: { Planche: [0] } }, mitte = { tage: { 1: "B" }, belegung: { Planche: [1] } };
  const geraet = einrichtung({ beginn: "2026-12-20", frueher: [{ bis: "2026-12-24", tage: { 2: "C" }, belegung: {} }] });
  s.einrichtungSpeichern(geraet);
  await s.trainingSpeichern(voll());
  const datei = einrichtung({ beginn: "2026-12-01", skills: ["Planche"], split: "own", stand: { klimmzuege: 2, liegestuetze: null, dips: null },
    ...mitte, frueher: [{ bis: "2026-12-10", ...alt }] });
  s.sicherungEinlesen(sicherung({}, datei));
  const e = s.einrichtungLesen();
  assert.deepEqual([e.beginn, e.skills, e.split, e.tage, e.stand.klimmzuege], ["2026-12-01", geraet.skills, "ul", geraet.tage, 2]);
  assert.deepEqual(e.frueher, [{ bis: "2026-12-10", ...alt }, { bis: "2026-12-20", ...mitte }, { bis: "2026-12-24", tage: { 2: "C" }, belegung: {} }]);
  // Späterer Beginn in der Datei ändert nichts.
  s.sicherungEinlesen(sicherung({}, einrichtung({ beginn: "2026-12-25", stand: datei.stand })));
  assert.deepEqual(s.einrichtungLesen(), e);
});

test("beschädigter Tag und unlesbarer Speicher blockieren nicht", async () => {
  s.einrichtungSpeichern(einrichtung());
  lager.set("statik.lokal", JSON.stringify({ "2026-12-28": { alt: 1 }, "2026-12-29": null }));
  assert.equal(s.zwischenstand().fehler.art, "daten");
  assert.deepEqual(await s.trainingSpeichern(voll()), { offen: 0, fehler: null });
  assert.equal(lager.get("statik.lokal.defekt"), '{"alt":1}');
  assert.deepEqual(lokal()["2026-12-28"], voll());
  s.sicherungEinlesen(sicherung({ "2026-12-29": voll("2026-12-29") }));
  assert.equal(s.zwischenstand().fehler, null);
  lager.set("statik.lokal", "{kaputt");
  await assert.rejects(s.trainingSpeichern(voll()), { art: "daten" });
  speicher.setItem = (k, v) => { if (k === "statik.lokal.defekt") throw new Error("voll"); echtesSetItem(k, v); };
  s.sicherungEinlesen(sicherung({ "2026-12-28": voll() }));
  assert.deepEqual(lokal(), { "2026-12-28": voll() });
  speicher.setItem = echtesSetItem;
  lager.set("statik.lokal", "{kaputt");
  s.sicherungEinlesen(sicherung({ "2026-12-28": voll() }));
  assert.equal(lager.get("statik.lokal.defekt"), "{kaputt");
  assert.deepEqual(lokal(), { "2026-12-28": voll() });
  // Ein einzelner beschädigter Tag lässt den Rohtext des ganzen Bestands stehen.
  lager.set("statik.lokal", JSON.stringify({ "2026-12-28": { alt: 2 } }));
  await s.trainingSpeichern(voll());
  assert.equal(lager.get("statik.lokal.defekt"), "{kaputt");
});

test("unlesbarer Speicher: die Aufteilung des Geräts bleibt", () => {
  s.einrichtungSpeichern(einrichtung());
  lager.set("statik.lokal", "{kaputt");
  s.sicherungEinlesen(sicherung({}, einrichtung({ beginn: "2026-12-01", skills: ["Planche"], belegung: { Planche: [0] } })));
  assert.deepEqual([s.einrichtungLesen().beginn, s.einrichtungLesen().skills], ["2026-12-01", ["Front Lever", "Handstand"]]);
});

test("höchstens 5000 Sätze, beim Sichern wie beim Einlesen", () => {
  const tag = n => voll("2026-12-28", { saetze: Array.from({ length: n }, (_, i) => satz("s" + i)) });
  assert.throws(() => s.sicherungEinlesen(sicherung({ "2026-12-28": tag(5001) })), { art: "datei" });
  s.sicherungEinlesen(sicherung({ "2026-12-28": tag(5000) }));
  assert.deepEqual(s.sicherungErstellen().fehlt, []);
  assert.deepEqual(s.sicherungErstellen([tag(5001)]).fehlt, ["2026-12-28"]);
});

test("fertig bleibt fertig, Schmerz gewinnt", async () => {
  s.einrichtungSpeichern(einrichtung());
  await s.trainingSpeichern(voll());
  await s.trainingSpeichern(voll("2026-12-28", { ende: null, geaendert: zeit(9) }));
  assert.equal(lokal()["2026-12-28"].ende, "fertig");
  await s.trainingSpeichern(voll("2026-12-28", { ende: "schmerz" }));
  await s.trainingSpeichern(voll("2026-12-28", { ende: null, geaendert: zeit(19) }));
  assert.equal(lokal()["2026-12-28"].ende, "schmerz");
});

test("kaputte Einrichtung", () => {
  assert.equal(s.einrichtungKaputt(), false);
  lager.set("statik.einrichtung", "{kaputt");
  assert.equal(s.einrichtungKaputt(), true);
  assert.equal(s.zwischenstand().fehler.art, "daten");
  assert.equal(s.zwischenstand().plan, null);
  s.einrichtungSpeichern(einrichtung());
  assert.equal(s.einrichtungKaputt(), false);
});

test("Bin krank: offen übersteht die Sicherung", () => {
  s.sicherungEinlesen(sicherung({ "2026-12-28": voll("2026-12-28", { krank: { fieber: null, offen: true } }) }));
  assert.deepEqual(lokal()["2026-12-28"].krank, { fieber: null, offen: true });
});
