import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";

const TOKEN = "github_pat_erfunden_123";
const lager = new Map();
Object.defineProperty(globalThis, "localStorage", {
  configurable: true,
  value: {
    getItem: k => lager.get(k) ?? null,
    setItem: (k, v) => lager.set(k, String(v)),
    removeItem: k => lager.delete(k),
  },
});

const REPO = "https://api.github.com/repos/HLpr14/statik-daten";
let dateien, urls, offline, status, vorPut, shaNr, nurLesen, fremd = [];
const b64 = o => Buffer.from(typeof o === "string" ? o : JSON.stringify(o)).toString("base64");
const ablegen = (pfad, inhalt) => dateien.set(pfad, { sha: "s" + ++shaNr, content: b64(inhalt) });
const inhalt = pfad => JSON.parse(Buffer.from(dateien.get(pfad).content, "base64").toString());
const antwort = (s, daten) => new Response(JSON.stringify(daten), { status: s });

globalThis.fetch = async (url, o = {}) => {
  urls.push(url);
  // Nur sammeln: ein assert hier würde als "offline" verschluckt.
  if (url !== REPO && !url.startsWith(REPO + "/")) fremd.push(url);
  assert.equal(o.headers.Authorization, "Bearer " + TOKEN);
  if (offline) throw new TypeError("fetch failed " + o.headers.Authorization);
  if (status) return antwort(status, {});
  const pfad = url.split("/statik-daten")[1].replace("/contents/", "");
  if (pfad === "") return antwort(200, {});
  if (o.method === "PUT") {
    if (nurLesen) return antwort(403, {});
    await vorPut?.(pfad);
    const { content, sha } = JSON.parse(o.body);
    const alt = dateien.get(pfad);
    if (!alt && sha) return antwort(409, {});
    if (alt && alt.sha !== sha) return antwort(sha ? 409 : 422, {});
    dateien.set(pfad, { sha: "s" + ++shaNr, content });
    return antwort(200, { content: { sha: "s" + shaNr } });
  }
  if (pfad === "training") {
    const liste = [...dateien].filter(([p]) => p.startsWith("training/")).map(([p, d]) => ({ name: p.slice(9), sha: d.sha }));
    return liste.length ? antwort(200, liste) : antwort(404, {});
  }
  return dateien.has(pfad) ? antwort(200, dateien.get(pfad)) : antwort(404, {});
};

let n = 0, s;
const neuStarten = () => import("../speicher.js?" + ++n);
beforeEach(async () => {
  lager.clear();
  dateien = new Map();
  urls = [];
  offline = false;
  status = 0;
  vorPut = null;
  shaNr = 0;
  nurLesen = false;
  s = await neuStarten();
  s.tokenSetzen(" " + TOKEN + "\n");
});

const zeit = m => `2000-01-01T10:${String(m).padStart(2, "0")}:00+01:00`;
const satz = (id, m = 1, extra = {}) => ({ id, skill: "Übung", nr: 1, sekunden: m, geaendert: zeit(m), ...extra });
const training = (saetze, extra = {}) => ({ version: 1, datum: "2000-01-01", ende: null, geaendert: zeit(1), saetze, ...extra });
const PFAD = "training/2000-01-01.json";
const ids = t => t.saetze.map(x => x.id);

test("neues Training", async () => {
  assert.deepEqual(await s.trainingSpeichern(training([satz("a")])), { offen: 0, fehler: null });
  assert.deepEqual(ids(inhalt(PFAD)), ["a"]);
});

test("vorhandene Datei wird zusammengeführt, das spätere geaendert gewinnt", async () => {
  ablegen(PFAD, training([satz("a", 5, { sekunden: 99 }), satz("b")], { ende: "fertig", geaendert: zeit(9) }));
  await s.trainingSpeichern(training([satz("a", 2), satz("c")]));
  const t = inhalt(PFAD);
  assert.deepEqual(ids(t), ["a", "b", "c"]);
  assert.equal(t.saetze[0].sekunden, 99);
  assert.equal(t.ende, "fertig");
});

test("409 führt zusammen, höchstens drei Wiederholungen", async () => {
  ablegen(PFAD, training([satz("a")]));
  let puts = 0;
  vorPut = () => { if (++puts === 1) ablegen(PFAD, training([satz("a"), satz("fremd")])); };
  assert.equal((await s.trainingSpeichern(training([satz("b")]))).offen, 0);
  assert.deepEqual(ids(inhalt(PFAD)), ["a", "fremd", "b"]);

  puts = 0;
  vorPut = () => { puts++; ablegen(PFAD, training([satz("a")])); };
  const r = await s.trainingSpeichern(training([satz("c")]));
  assert.equal(puts, 4);
  assert.equal(r.offen, 1);
  assert.equal(r.fehler.art, "konflikt");
});

test("offline und späteres Senden", async () => {
  offline = true;
  const r = await s.trainingSpeichern(training([satz("a")]));
  assert.equal(r.offen, 1);
  assert.equal(r.fehler.art, "offline");
  await s.trainingSpeichern(training([satz("b")]));
  const geladen = await s.trainingsLaden();
  assert.deepEqual(ids(geladen.trainings[0]), ["a", "b"]);
  offline = false;
  assert.equal((await s.warteschlangeSenden()).offen, 0);
  assert.deepEqual(ids(inhalt(PFAD)), ["a", "b"]);
});

test("Satz kommt während des Hochladens dazu", async () => {
  let zweiter;
  vorPut = () => { vorPut = null; zweiter = s.trainingSpeichern(training([satz("a"), satz("b")])); };
  await s.trainingSpeichern(training([satz("a")]));
  assert.equal((await zweiter).offen, 0);
  assert.deepEqual(ids(inhalt(PFAD)), ["a", "b"]);
});

test("Abbruch mitten im Hochladen", async () => {
  await new Promise(imPut => {
    vorPut = () => { imPut(); return new Promise(() => {}); };
    s.trainingSpeichern(training([satz("a")]));
  });
  vorPut = null;
  const neu = await neuStarten();
  assert.equal((await neu.warteschlangeSenden()).offen, 0);
  assert.deepEqual(ids(inhalt(PFAD)), ["a"]);
});

test("401 behält den Satz und wird erkannt", async () => {
  status = 401;
  const r = await s.trainingSpeichern(training([satz("a")]));
  assert.equal(r.offen, 1);
  assert.equal(r.fehler.art, "token");
  assert.equal(await s.verbindungPruefen(), "token-ungueltig");
});

test("verbindungPruefen", async () => {
  assert.equal(await s.verbindungPruefen(), "ok");
  status = 404;
  assert.equal(await s.verbindungPruefen(), "kein-zugriff");
  offline = true;
  assert.equal(await s.verbindungPruefen(), "offline");
  s.tokenLoeschen();
  assert.equal(await s.verbindungPruefen(), "kein-token");
});

test("kaputter Plan lässt die letzte gute Fassung stehen", async () => {
  const gut = { version: 1, tage: Array(7).fill({ name: "Frei" }) };
  ablegen("plan.json", gut);
  assert.deepEqual(await s.planLaden(), { plan: gut, fehler: null });
  for (const kaputt of ["{kein json", { version: 1, tage: [] }]) {
    ablegen("plan.json", kaputt);
    const r = await s.planLaden();
    assert.deepEqual(r.plan, gut);
    assert.equal(r.fehler.art, "daten");
  }
  offline = true;
  assert.deepEqual((await s.planLaden()).plan, gut);
});

test("Umlaute, und Unverändertes kommt aus dem Zwischenspeicher", async () => {
  await s.trainingSpeichern(training([satz("a", 1, { skill: "Füße über Öl – ß" })]));
  assert.equal(inhalt(PFAD).saetze[0].skill, "Füße über Öl – ß");
  ablegen("training/2000-01-02.json", training([satz("ü")], { datum: "2000-01-02" }));
  urls = [];
  const r = await s.trainingsLaden();
  assert.deepEqual(r.trainings.map(t => t.datum), ["2000-01-01", "2000-01-02"]);
  assert.equal(r.trainings[1].saetze[0].id, "ü");
  assert.equal(urls.length, 2);
});

test("falsches Datum erreicht keinen Pfad", async () => {
  for (const datum of ["../plan", "2000-1-1", "2000-01-01\n", undefined])
    await assert.rejects(s.trainingSpeichern(training([], { datum })));
  assert.equal(urls.length, 0);
});

test("Token taucht in keiner URL und keiner Fehlermeldung auf", async () => {
  const meldungen = [];
  offline = true;
  meldungen.push((await s.trainingSpeichern(training([satz("a")]))).fehler, (await s.planLaden()).fehler, (await s.trainingsLaden()).fehler);
  offline = false;
  for (status of [401, 403, 500]) meldungen.push((await s.warteschlangeSenden()).fehler);
  assert.throws(() => s.tokenSetzen("geheim\nzeile"), f => !f.message.includes("geheim"));
  assert.ok(!JSON.stringify(meldungen).includes(TOKEN));
  assert.ok(urls.length && !urls.join().includes(TOKEN));
});

test("zwischenstand kommt ohne Netz und mischt die Warteschlange ein", async () => {
  assert.deepEqual(s.zwischenstand(), { plan: null, trainings: [] });
  const gut = { version: 1, tage: Array(7).fill({ name: "Frei" }) };
  ablegen("plan.json", gut);
  await s.planLaden();
  await s.trainingSpeichern(training([satz("a")]));
  offline = true;
  await s.trainingSpeichern(training([satz("b")]));
  await s.trainingSpeichern(training([satz("c")], { datum: "1999-12-31" }));
  urls = [];
  const z = s.zwischenstand();
  assert.deepEqual(z.plan, gut);
  assert.deepEqual(z.trainings.map(t => [t.datum, ids(t)]), [["1999-12-31", ["c"]], ["2000-01-01", ["a", "b"]]]);
  assert.equal(urls.length, 0);
});


test("nur eng begrenzte Token, der alte ist wiederherstellbar", () => {
  assert.throws(() => s.tokenSetzen("ghp_abc123"));
  assert.equal(lager.get("statik.token"), TOKEN);
  const zurueck = s.tokenSetzen("github_pat_neu");
  assert.equal(lager.get("statik.token"), "github_pat_neu");
  zurueck();
  assert.equal(lager.get("statik.token"), TOKEN);
  s.tokenLoeschen();
  s.tokenSetzen("github_pat_neu")();
  assert.equal(lager.has("statik.token"), false);
});

test("Schreibprobe: 403 heißt nur lesen, 409 ist ok und ändert nichts", async () => {
  ablegen("README.md", "Hallo");
  const vorher = JSON.stringify([...dateien]);
  assert.equal(await s.verbindungPruefen(), "ok");
  assert.ok(urls.at(-1).endsWith("/contents/README.md"));
  nurLesen = true;
  assert.equal(await s.verbindungPruefen(), "nur-lesen");
  assert.equal(JSON.stringify([...dateien]), vorher);
  nurLesen = false;
  dateien.clear();
  assert.equal(await s.verbindungPruefen(), "ok");
  assert.equal(dateien.size, 0);
});

test("Schmerz bleibt beim Zusammenführen, in beide Richtungen", async () => {
  for (const [alt, neu] of [[2, 5], [5, 2]]) {
    dateien.clear();
    lager.delete("statik.trainings");
    ablegen(PFAD, training([satz("a", alt, { schmerz: true })], { ende: "schmerz", geaendert: zeit(alt) }));
    await s.trainingSpeichern(training([satz("a", neu, { schmerz: false })], { ende: "fertig", geaendert: zeit(neu) }));
    assert.equal(inhalt(PFAD).ende, "schmerz");
    assert.equal(inhalt(PFAD).saetze[0].schmerz, true);
    await s.trainingSpeichern(training([satz("a", 9, { schmerz: false })], { ende: "fertig", geaendert: zeit(9) }));
    assert.equal(inhalt(PFAD).saetze[0].schmerz, true);
    assert.equal(inhalt(PFAD).ende, "schmerz");
  }
});

test("Video-Antworten von zwei Geräten: je Übung, die spätere gewinnt", async () => {
  const v = n => ({ haken: null, sauber_bis: n });
  for (const [alt, neu, X] of [[2, 5, 2], [5, 2, 1]]) {
    dateien.clear();
    lager.delete("statik.trainings");
    ablegen(PFAD, training([], { geaendert: zeit(alt), videos: { A: v(0), X: v(1) } }));
    await s.trainingSpeichern(training([], { geaendert: zeit(neu), videos: { B: v(0), X: v(2) } }));
    assert.deepEqual(inhalt(PFAD).videos, { A: v(0), B: v(0), X: v(X) });
  }
});

test("kaputte Trainingsdateien werden übersprungen", async () => {
  ablegen(PFAD, training([null]));
  ablegen("training/2000-01-02.json", training([satz("a")], { datum: "2000-01-03" }));
  ablegen("training/2000-01-04.json", training([satz("a")], { datum: "2000-01-04" }));
  // Eine riesige Satznummer würde die App beim Rechnen einfrieren.
  ablegen("training/2000-01-05.json", training([satz("a", 1, { nr: 1e9 })], { datum: "2000-01-05" }));
  const r = await s.trainingsLaden();
  assert.deepEqual(r.trainings.map(t => t.datum), ["2000-01-04"]);
  assert.equal(r.fehler.art, "daten");
  assert.equal((await s.trainingSpeichern(training([satz("b")]))).fehler.art, "daten");
});

test("pruefen wirft: der alte Plan bleibt", async () => {
  const gut = { version: 1, tage: Array(7).fill({ name: "Frei" }) };
  ablegen("plan.json", gut);
  await s.planLaden();
  ablegen("plan.json", { ...gut, neu: true });
  const r = await s.planLaden(() => { throw new Error("nein"); });
  assert.deepEqual(r.plan, gut);
  assert.equal(r.fehler.art, "daten");
  assert.deepEqual(s.zwischenstand().plan, gut);
});

test("voller Speicher: erst den Zwischenspeicher räumen, sonst ablehnen", async () => {
  const echt = localStorage.setItem;
  try {
    lager.set("statik.trainings", "{}");
    offline = true;
    localStorage.setItem = (k, v) => {
      if (lager.has("statik.trainings")) throw new Error("voll");
      echt(k, v);
    };
    assert.equal((await s.trainingSpeichern(training([satz("a")]))).offen, 1);
    assert.equal(lager.has("statik.trainings"), false);
    localStorage.setItem = () => { throw new Error("voll"); };
    const lauf = s.trainingSpeichern(training([satz("b")]));
    await assert.rejects(lauf, { art: "speicher" });
  } finally {
    localStorage.setItem = echt;
  }
});

// Steht am Ende: prüft alle Anfragen aus den Tests davor.
test("jede Anfrage ging an das Daten-Repo", () => assert.deepEqual(fremd, []));
