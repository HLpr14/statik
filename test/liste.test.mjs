import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";

let lager, voll, anfragen, antworten;
Object.defineProperty(globalThis, "localStorage", {
  configurable: true,
  value: {
    getItem: k => lager.get(k) ?? null,
    setItem: (k, v) => { if (voll(k)) throw new Error("voll"); lager.set(k, String(v)); },
    removeItem: k => lager.delete(k),
  },
});
globalThis.fetch = async (url, o) => {
  const pfad = url.replace("https://server.test", ""), body = o.body && JSON.parse(o.body);
  assert.equal(o.method, "POST");
  assert.equal(o.cache, "no-store");
  anfragen.push({ pfad, body });
  const a = await antworten[pfad]?.(body);
  if (!a) throw new TypeError("kein Netz");
  return new Response(JSON.stringify(a[1]), { status: a[0] });
};

const { konfiguration } = await import("../github.js");
const L = await import("../liste.js");

const ok = () => [200, {}];
beforeEach(() => {
  lager = new Map();
  voll = () => false;
  anfragen = [];
  antworten = { "/liste": () => [200, { eintraege: [] }], "/liste/mitmachen": ok, "/liste/stand": ok, "/liste/weg": ok };
  konfiguration.SERVER = "https://server.test";
});

const satz = (sekunden, extra = {}) => ({ uebung: "Tuck", skill: "Front Lever", stufe: "Tuck", art: "satz", sekunden, sauber: true, ...extra });
const gut = { haken: [true, true, true], sauber_bis: null };
const tag = (saetze, videos = { Tuck: gut }, datum = "2026-12-28") => ({ datum, saetze, videos });
const pfade = () => anfragen.map(a => a.pfad);
const FL = "Front Lever";

test("eigeneWerte: nur drei Haken, Versuche vor Sätzen, nichts Unsauberes, Stufe vor Zeit", () => {
  assert.deepEqual(L.eigeneWerte([tag([satz(8), satz(12.9)])]), { [FL]: [0, 12] });
  assert.deepEqual(L.eigeneWerte([tag([satz(20), satz(9, { art: "test" })])]), { [FL]: [0, 9] });
  for (const video of [undefined, { haken: null }, { haken: [true, true] }, { haken: [true, false, true] }])
    assert.deepEqual(L.eigeneWerte([tag([satz(8)], { Tuck: video })]), {});
  assert.deepEqual(L.eigeneWerte([tag([satz(9, { schmerz: true }), satz(9, { leichter: true }), satz(9, { sauber: false }),
    satz(0), satz("x"), satz(9, { stufe: "fremd" }), satz(9, { skill: "constructor" })])]), {});
  const adv = satz(3, { uebung: "Adv", stufe: "Advanced Tuck" });
  assert.deepEqual(L.eigeneWerte([tag([satz(9999)]), tag([adv], { Adv: gut })]), { [FL]: [1, 3] });
  assert.deepEqual(L.eigeneWerte([tag([satz(9999)])]), { [FL]: [0, 600] });
  assert.deepEqual(L.eigeneWerte([null, 5, {}, { saetze: null }, { saetze: [null], videos: 3 }, tag([null], { Tuck: null })]), {});
  assert.deepEqual(L.eigeneWerte(null), {});
});

test("verbessert", () => {
  const alt = tag([satz(10)]);
  const neu = tag([satz(11)], undefined, "2026-12-30");
  delete neu.videos;
  assert.equal(L.verbessert([alt, neu], "2026-12-30", "Tuck"), true);
  assert.equal(L.verbessert([alt], "2026-12-28", "Tuck"), false);
  assert.equal(L.verbessert([neu], "2026-12-30", "Tuck"), true);
});

test("mitmachen: ok, Name gesäubert, Mitglied; ohne Mitmachen keine Anfrage", async () => {
  assert.deepEqual(await L.auffrischen([]), { geaendert: false, fehler: null });
  assert.equal(L.veraltet([tag([satz(9)])]), false);
  assert.deepEqual(anfragen, []);
  assert.equal(await L.mitmachen({ code: " code123456 ", name: "  Test   Eins " }, [tag([satz(9)])]), "ok");
  const { body } = anfragen[0];
  assert.match(body.schluessel, /^[0-9a-f]{64}$/);
  assert.deepEqual([body.code, body.name, body.werte], ["code123456", "Test Eins", { [FL]: [0, 9] }]);
  assert.deepEqual(L.mitglied(), { name: "Test Eins" });
  assert.deepEqual(JSON.parse(lager.get("statik.liste.weg")), []);
  assert.equal(L.veraltet([tag([satz(9)])]), false);
  assert.equal(L.veraltet([tag([satz(10)])]), true);
});

test("mitmachen: Ablehnungen und verlorene Antwort, der Eintrag wird später gelöscht", async () => {
  for (const [a, art] of [[[403, { error: "code" }], "code"], [[400, { error: "name" }], "name"], [[400, { error: "anfrage" }], "fehler"],
    [[409, { error: "vergeben" }], "vergeben"], [[409, { error: "voll" }], "voll"], [[429, {}], "bremse"], [[500, {}], "fehler"], [null, "offline"]]) {
    antworten["/liste/mitmachen"] = () => a;
    lager.delete("statik.liste.weg");
    assert.equal(await L.mitmachen({ code: "c", name: "Test" }, [tag([satz(9)])]), art);
    assert.equal(L.mitglied(), null);
    // Nur wenn offen ist, ob oben etwas entstand, bleibt der Schlüssel vorgemerkt.
    assert.equal(JSON.parse(lager.get("statik.liste.weg")).length, a && a[0] < 500 ? 0 : 1, art);
  }
  const verloren = JSON.parse(lager.get("statik.liste.weg"));
  assert.equal(verloren.length, 1);
  antworten["/liste/weg"] = () => null;
  assert.equal(await L.mitmachen({ code: "c", name: "Test" }, []), "offline");
  antworten["/liste/weg"] = ok;
  anfragen = [];
  await L.auffrischen([]);
  assert.deepEqual(anfragen, [{ pfad: "/liste/weg", body: { schluessel: verloren[0] } }]);
});

test("mitmachen: voller Speicher; Schlüssel des Mitglieds wird nie gelöscht", async () => {
  voll = k => k === "statik.liste.weg";
  assert.equal(await L.mitmachen({ code: "c", name: "Test" }, []), "speicher");
  assert.deepEqual(anfragen, []);
  voll = k => k === "statik.liste";
  assert.equal(await L.mitmachen({ code: "c", name: "Test" }, [tag([satz(9)])]), "speicher");
  assert.equal(JSON.parse(lager.get("statik.liste.weg")).length, 1);
  voll = () => false;
  lager.clear();
  await L.mitmachen({ code: "c", name: "Test" }, [tag([satz(9)])]);
  const { schluessel } = JSON.parse(lager.get("statik.liste"));
  lager.set("statik.liste.weg", JSON.stringify([schluessel]));
  anfragen = [];
  await L.auffrischen([tag([satz(9)])]);
  assert.deepEqual(pfade(), ["/liste/stand", "/liste"]);
  assert.deepEqual(JSON.parse(lager.get("statik.liste.weg")), []);
});

test("auffrischen: geänderte Werte senden, 404 beendet die Mitgliedschaft", async () => {
  await L.mitmachen({ code: "c", name: "Test" }, [tag([satz(9)])]);
  anfragen = [];
  assert.deepEqual(await L.auffrischen([tag([satz(11)])]), { geaendert: false, fehler: null });
  assert.deepEqual(pfade(), ["/liste/stand", "/liste"]);
  assert.equal(L.veraltet([tag([satz(11)])]), false);
  antworten["/liste/stand"] = () => [404, { error: "nicht gefunden" }];
  assert.equal((await L.auffrischen([])).fehler, "fehler");
  assert.ok(L.mitglied());
  antworten["/liste/stand"] = () => [404, { error: "weg" }];
  assert.deepEqual(await L.auffrischen([]), { geaendert: true, fehler: null });
  assert.equal(L.mitglied(), null);
});

test("Liste: geprüft, sortiert, Gleichstand, eigene Zeile", async () => {
  const e = (name, stufe, sek) => ({ name, werte: { [FL]: [stufe, sek] } });
  antworten["/liste"] = () => [200, { eintraege: [e("Vier", 0, 5), e("Drei", 0, 9), e("Test", 0, 9), e("Eins", 1, 2),
    e("x".repeat(17), 1, 1), e("Bad", 9, 1), e("Null", 0, 0), { name: "Leer", werte: {} }, { name: "Fremd", werte: { x: [0, 1] } }, null] }];
  assert.deepEqual(await L.auffrischen([], { holen: true }), { geaendert: true, fehler: null });
  lager.set("statik.liste", JSON.stringify({ name: "Test", schluessel: "a".repeat(64), gesendet: {} }));
  assert.deepEqual(L.rangliste(FL).map(x => [x.platz, x.name, x.stufe, x.sekunden, x.ich]), [
    [1, "Eins", "Advanced Tuck", 2, false], [2, "Drei", "Tuck", 9, false], [2, "Test", "Tuck", 9, true], [4, "Vier", "Tuck", 5, false]]);
  assert.deepEqual(L.rangliste("Planche"), []);
  antworten["/liste"] = () => [200, { eintraege: Array(60).fill(e("Viele", 0, 1)) }];
  await L.auffrischen([], { holen: true });
  assert.equal(L.eintraege().length, 50);
  antworten["/liste"] = () => null;
  assert.equal((await L.auffrischen([], { holen: true })).fehler, "offline");
  assert.equal(L.eintraege().length, 50);
});

test("aussteigen: sofort raus, offline nachgeholt, ältere Antwort bringt nichts zurück", async () => {
  antworten["/liste"] = () => [200, { eintraege: [{ name: "Test", werte: { [FL]: [0, 9] } }] }];
  await L.mitmachen({ code: "c", name: "Test" }, [tag([satz(9)])]);
  let weiter;
  antworten["/liste/stand"] = () => new Promise(r => { weiter = r; });
  const lauf = L.auffrischen([tag([satz(10)])]);
  await new Promise(r => setTimeout(r));
  antworten["/liste/weg"] = () => null;
  const weg = L.aussteigen();
  assert.equal(L.mitglied(), null);
  assert.deepEqual(L.eintraege(), []);
  weiter([200, {}]);
  await lauf;
  assert.equal(await weg, "offen");
  assert.equal(L.mitglied(), null);
  antworten["/liste/weg"] = ok;
  assert.equal(await L.aussteigen(), "ok");
  assert.deepEqual(JSON.parse(lager.get("statik.liste.weg")), []);
});

test("aussteigen bei vollem Speicher, Kaputtes gilt als leer, gefragt", async () => {
  await L.mitmachen({ code: "c", name: "Test" }, []);
  voll = k => k === "statik.liste.weg";
  assert.equal(await L.aussteigen(), "speicher");
  assert.ok(L.mitglied());
  voll = () => false;
  for (const k of ["statik.liste", "statik.liste.weg", "statik.liste.stand"]) lager.set(k, "{kaputt");
  assert.deepEqual([L.mitglied(), L.eintraege(), L.rangliste(FL), L.veraltet([])], [null, [], [], false]);
  assert.equal(L.gefragt(), false);
  L.gefragtMerken();
  assert.equal(L.gefragt(), true);
  konfiguration.SERVER = "";
  assert.equal(L.moeglich(), false);
});

test("seit: nur echte Daten zu vorhandenen Werten, ohne seit wie bisher", async () => {
  const werte = { [FL]: [0, 9], Planche: [0, 5], Handstand: [0, 7] };
  antworten["/liste"] = () => [200, { eintraege: [
    { name: "Neu", werte, seit: { [FL]: "2026-12-25", Planche: "2026-02-30", Handstand: 5, "L-Sit": "2026-12-25" } },
    { name: "Alt", werte: { [FL]: [0, 3] } },
    { name: "Kaputt", werte: { [FL]: [0, 2] }, seit: "2026-12-25" },
  ] }];
  await L.auffrischen([], { holen: true });
  assert.deepEqual(L.eintraege().map(e => e.seit), [{ [FL]: "2026-12-25" }, {}, {}]);
  assert.deepEqual(L.rangliste(FL).map(x => x.seit), ["2026-12-25", null, null]);
  lager.set("statik.liste.stand", JSON.stringify([{ name: "Gemerkt", werte }]));
  assert.equal(L.rangliste(FL)[0].seit, null);
});

const EIGEN = { eintraege: [{ name: "Test", werte: { [FL]: [0, 9] } }] };

test("Ausstieg während auffrischen: der eigene Eintrag kommt nicht zurück", async () => {
  antworten["/liste"] = () => [200, EIGEN];
  await L.mitmachen({ code: "c", name: "Test" }, [tag([satz(9)])]);
  let weiter;
  antworten["/liste/stand"] = () => new Promise(r => { weiter = r; });
  antworten["/liste/weg"] = () => null;
  const lauf = L.auffrischen([tag([satz(9)])], { holen: true });
  await new Promise(r => setTimeout(r));
  const weg = L.aussteigen();
  weiter([200, {}]);
  await lauf;
  await weg;
  assert.deepEqual(L.eintraege(), []);
});

test("unveränderter Stand wird gesendet, so fällt ein gelöschter Eintrag auf", async () => {
  antworten["/liste"] = () => [200, EIGEN];
  await L.mitmachen({ code: "c", name: "Test" }, [tag([satz(9)])]);
  anfragen = [];
  voll = k => k === "statik.liste";
  assert.deepEqual(await L.auffrischen([tag([satz(9)])]), { geaendert: false, fehler: null });
  assert.deepEqual(pfade(), ["/liste/stand", "/liste"]);
  antworten["/liste/stand"] = () => [404, { error: "weg" }];
  assert.equal((await L.auffrischen([tag([satz(9)])])).geaendert, true);
  assert.equal(L.mitglied(), null);
});

test("voller Speicher: Aussteigen macht Platz, die Liste meldet speicher", async () => {
  antworten["/liste"] = () => [200, EIGEN];
  await L.mitmachen({ code: "c", name: "Test" }, [tag([satz(9)])]);
  antworten["/liste"] = () => [200, { eintraege: [] }];
  voll = k => k === "statik.liste.stand";
  assert.equal((await L.auffrischen([tag([satz(9)])])).fehler, "speicher");
  voll = k => k === "statik.liste.weg" && (lager.get("statik.liste.stand") ?? "[]") !== "[]";
  assert.equal(await L.aussteigen(), "ok");
  assert.equal(L.mitglied(), null);
});
