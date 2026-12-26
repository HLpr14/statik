import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";

// Zwei "Geräte": je ein eigener Speicher, umgeschaltet über `lager`.
let lager = new Map(), voll = () => false;
Object.defineProperty(globalThis, "localStorage", {
  configurable: true,
  value: {
    getItem: k => lager.get(k) ?? null,
    setItem: (k, v) => { if (voll(k)) throw new Error("voll"); lager.set(k, String(v)); },
    removeItem: k => lager.delete(k),
  },
});

const ECHT = Date;
let jetzt;
Date.now = () => jetzt;
globalThis.Date = class extends ECHT {
  constructor(...a) { a.length ? super(...a) : super(Date.now()); }
};

const SERVER = "https://server.test", API = "https://api.github.com", REPO = API + "/repos/probe/statik-trainings";
const TOKEN = "ghu_erfunden";
let dateien, repo, installiert, puts, posts, status, offline, vorPut, anfragen, serverAntwort;
const blob = text => createHash("sha1").update("blob " + Buffer.byteLength(text) + "\0" + text).digest("hex");
const ablegen = (pfad, inhalt) => dateien.set(pfad, typeof inhalt === "string" ? inhalt : JSON.stringify(inhalt));
const json = pfad => JSON.parse(dateien.get(pfad));
const antwort = (s, daten) => new Response(JSON.stringify(daten), { status: s });

globalThis.fetch = async (url, o = {}) => {
  anfragen.push((o.method ?? "GET") + " " + url);
  if (offline) throw new TypeError("kein Netz");
  if (url.startsWith(SERVER)) return antwort(200, url.endsWith("/code")
    ? { device_code: "d".repeat(40), user_code: "ABCD-1234", verification_uri: "https://boese.test", expires_in: 900, interval: 5 }
    : serverAntwort);
  assert.ok(url.startsWith(API + "/"), url);
  assert.equal(o.headers.Authorization, "Bearer " + TOKEN);
  if (status) return antwort(status, {});
  if (url === API + "/user") return antwort(200, { login: "probe" });
  if (url.startsWith(API + "/user/installations")) return antwort(200, { installations: installiert ? [{ id: 7, app_slug: "statik-probe", account: { login: "probe" } }] : [] });
  if (url === API + "/user/repos") {
    posts++;
    if (repo === "gesperrt") return antwort(422, {});
    assert.equal(JSON.parse(o.body).private, true);
    repo = { private: true };
    return antwort(201, repo);
  }
  assert.ok(url.startsWith(REPO), url);
  if (!repo || repo === "gesperrt") return antwort(404, {});
  const pfad = url.slice(REPO.length).replace("/contents/", "");
  if (!pfad) return antwort(200, repo);
  if (o.method === "PUT") {
    await vorPut?.(pfad);
    const { content, sha } = JSON.parse(o.body);
    const alt = dateien.get(pfad);
    if (alt === undefined ? sha : sha !== blob(alt)) return antwort(sha ? 409 : 422, {});
    const neu = Buffer.from(content, "base64").toString();
    dateien.set(pfad, neu);
    puts.push(pfad);
    return antwort(200, { content: { sha: blob(neu) } });
  }
  if (pfad === "training") {
    const liste = [...dateien].filter(([p]) => p.startsWith("training/")).map(([p, t]) => ({ name: p.slice(9), sha: blob(t) }));
    return liste.length ? antwort(200, liste) : antwort(404, {});
  }
  const text = dateien.get(pfad);
  return text === undefined ? antwort(404, {}) : antwort(200, { sha: blob(text), content: Buffer.from(text).toString("base64") });
};

let s, g;
// github.js importiert "./speicher.js" ohne Zusatz, die Tests müssen dieselbe Instanz nehmen.
s = await import("../speicher.js");
g = await import("../github.js");

beforeEach(() => {
  lager = new Map();
  voll = () => false;
  jetzt = ECHT.parse("2026-12-31T12:00:00Z");
  dateien = new Map();
  repo = { private: true };
  installiert = true;
  puts = [];
  posts = 0;
  status = 0;
  offline = false;
  vorPut = null;
  anfragen = [];
  serverAntwort = { error: "authorization_pending" };
  Object.assign(g.konfiguration, { SERVER, APP: "statik-probe" });
});

const einrichtung = (extra = {}) => ({
  version: 1, beginn: "2026-12-26", skills: ["Front Lever"], stand: { klimmzuege: 7, liegestuetze: null, dips: null }, split: "ul",
  tage: { 0: "Upper", 1: "Lower" }, belegung: { "Front Lever": [0, 1] }, ...extra,
});
const zeit = m => `2026-12-28T10:${String(m).padStart(2, "0")}:00.000Z`;
const satz = (id, m = 1) => ({ id, geaendert: zeit(m), uebung: "Tuck", art: "satz", nr: 1, sekunden: m });
const training = (datum, saetze, extra = {}) => ({ datum, geaendert: saetze.at(-1)?.geaendert ?? zeit(1), ende: null, saetze, ...extra });
const lokal = () => JSON.parse(lager.get("statik.lokal") ?? "{}");
const ids = t => t.saetze.map(x => x.id).sort();
const geraet = (e = einrichtung()) => {
  s.einrichtungSpeichern(e);
  s.githubSetzen({ token: TOKEN, login: "probe" });
};
const A = "training/2026-12-28.json", B = "training/2026-12-29.json";

test("ohne Werte nicht verfügbar", () => {
  Object.assign(g.konfiguration, { SERVER: "", APP: "" });
  assert.equal(g.verfuegbar(), false);
});

test("Anmeldung: Takt, slow_down, Neustart, ok, ungültiges Token, Ablauf", async () => {
  const offen = await g.anmeldungStarten();
  assert.deepEqual(offen, { code: "ABCD-1234", adresse: "https://github.com/login/device", bis: jetzt + 900000 });
  // Neustart: alles liegt im Speicher.
  assert.deepEqual(g.anmeldungOffen(), offen);
  anfragen = [];
  assert.equal(await g.anmeldungPruefen(), null);
  assert.equal(anfragen.length, 0);
  jetzt += 5000;
  serverAntwort = { error: "slow_down" };
  assert.equal(await g.anmeldungPruefen(), "warten");
  jetzt += 9000;
  assert.equal(await g.anmeldungPruefen(), null);
  assert.equal(anfragen.length, 1);
  jetzt += 1000;
  offline = true;
  assert.equal(await g.anmeldungPruefen(), "offline");
  offline = false;
  jetzt += 10000;
  serverAntwort = { access_token: TOKEN };
  assert.equal(await g.anmeldungPruefen(), "ok");
  assert.equal(await g.anmeldungPruefen(), "ok");
  assert.equal(s.githubVerbunden(), false);
  jetzt += 1e7;
  assert.ok(g.anmeldungOffen());
  g.anmeldungAbbrechen();

  for (const [r, erwartet, bleibt] of [[{ access_token: "ghp_x" }, "fehler", false], [{ error: "access_denied" }, "abgelehnt", false],
    [{ error: "expired_token" }, "abgelaufen", false], [{ error: "github" }, "fehler", true]]) {
    await g.anmeldungStarten();
    jetzt += 5000;
    serverAntwort = r;
    assert.equal(await g.anmeldungPruefen(), erwartet);
    assert.equal(!!g.anmeldungOffen(), bleibt);
  }
  jetzt += 900000;
  assert.equal(g.anmeldungOffen(), null);
  assert.equal(await g.anmeldungPruefen(), "abgelaufen");
});

test("zugangEinrichten: installieren, anlegen, freigeben, öffentlich, nur ein Repo", async () => {
  s.einrichtungSpeichern(einrichtung());
  assert.deepEqual(await g.zugangEinrichten(), { art: "token" });
  await g.anmeldungStarten();
  jetzt += 5000;
  serverAntwort = { access_token: TOKEN };
  await g.anmeldungPruefen();
  installiert = false;
  assert.deepEqual(await g.zugangEinrichten(), { art: "installieren", adresse: "https://github.com/apps/statik-probe/installations/new" });
  installiert = true;
  repo = "gesperrt";
  assert.deepEqual(await g.zugangEinrichten(), { art: "freigeben", adresse: "https://github.com/settings/installations/7" });
  repo = { private: false };
  assert.deepEqual(await g.zugangEinrichten(), { art: "oeffentlich" });
  offline = true;
  assert.deepEqual(await g.zugangEinrichten(), { art: "offline" });
  offline = false;
  assert.equal(s.githubVerbunden(), false);
  assert.deepEqual(puts, []);
  repo = null;
  posts = 0;
  assert.deepEqual(await Promise.all([g.zugangEinrichten(), g.zugangEinrichten()]), [{ art: "ok", stand: { offen: 0, fehler: null } }, { art: "ok", stand: { offen: 0, fehler: null } }]);
  assert.equal(posts, 1);
  assert.equal(s.githubVerbunden(), true);
  assert.equal(g.anmeldungOffen(), null);
  assert.deepEqual(puts, ["einrichtung.json"]);
  assert.equal((await g.zugangEinrichten()).art, "ok");
  assert.equal(posts, 1);
  // Ein abgelehntes Token beendet die Anmeldung, sonst käme man nie zu einem neuen Code.
  await g.anmeldungStarten();
  jetzt += 5000;
  await g.anmeldungPruefen();
  status = 401;
  assert.deepEqual(await g.zugangEinrichten(), { art: "token" });
  assert.equal(g.anmeldungOffen(), null);
});

test("Abbruch während zugangEinrichten verbindet nicht mehr", async () => {
  s.einrichtungSpeichern(einrichtung());
  repo = { private: true };
  await g.anmeldungStarten();
  jetzt += 5000;
  serverAntwort = { access_token: TOKEN };
  await g.anmeldungPruefen();
  const lauf = g.zugangEinrichten();
  g.anmeldungAbbrechen();
  assert.deepEqual(await lauf, { art: "token" });
  assert.equal(s.githubVerbunden(), false);
});

test("zwei Geräte: mischen, dann Ruhe", async () => {
  const eins = lager, zwei = new Map();
  geraet();
  await s.trainingSpeichern(training("2026-12-28", [satz("a")]));
  lager = zwei;
  geraet(einrichtung({ beginn: "2026-12-20" }));
  assert.deepEqual(await s.trainingSpeichern(training("2026-12-28", [satz("b", 2)])), { offen: 0, fehler: null });
  await s.trainingSpeichern(training("2026-12-29", [satz("c", 3)]));
  lager = eins;
  assert.deepEqual(await s.warteschlangeSenden(), { offen: 0, fehler: null });
  assert.deepEqual(ids(lokal()["2026-12-28"]), ["a", "b"]);
  assert.deepEqual(ids(lokal()["2026-12-29"]), ["c"]);
  lager = zwei;
  await s.warteschlangeSenden();
  lager = eins;
  await s.warteschlangeSenden();
  puts = [];
  for (const l of [zwei, eins, zwei]) {
    lager = l;
    await s.warteschlangeSenden();
  }
  assert.deepEqual(puts, []);
  assert.equal(eins.get("statik.lokal") && ids(lokal()["2026-12-28"]).length, 2);
  assert.equal(JSON.parse(eins.get("statik.einrichtung")).beginn, "2026-12-20");
  assert.equal(json("einrichtung.json").beginn, "2026-12-20");
});

test("Einrichtung: eigene Änderung hoch, fremde übernehmen", async () => {
  const eins = lager, zwei = new Map();
  geraet();
  await s.warteschlangeSenden();
  lager = zwei;
  s.githubSetzen({ token: TOKEN, login: "probe" });
  assert.deepEqual(await s.githubLaden(), { trainings: 0 });
  assert.equal(s.einrichtungLesen().beginn, "2026-12-26");
  s.einrichtungSpeichern(einrichtung({ split: "own" }));
  puts = [];
  await s.warteschlangeSenden();
  assert.deepEqual(puts, ["einrichtung.json"]);
  lager = eins;
  puts = [];
  await s.warteschlangeSenden();
  assert.equal(s.einrichtungLesen().split, "own");
  assert.deepEqual(puts, []);
  ablegen("einrichtung.json", { kaputt: 1 });
  await s.trainingSpeichern(training("2026-12-28", [satz("a")]));
  assert.deepEqual(puts, [A]);
  assert.equal((await s.warteschlangeSenden()).fehler.art, "daten");
  assert.deepEqual(json("einrichtung.json"), { kaputt: 1 });
});

test("neues Handy: alles holen, leeres Konto, ohne Verbindung", async () => {
  assert.equal((await s.githubLaden()).fehler.art, "token");
  s.githubSetzen({ token: TOKEN, login: "probe" });
  assert.deepEqual(await s.githubLaden(), { leer: true });
  assert.deepEqual(puts, []);
  ablegen("einrichtung.json", einrichtung());
  ablegen(A, training("2026-12-28", [satz("a")]));
  assert.deepEqual(await s.githubLaden(), { trainings: 1 });
  assert.equal(s.istLokal(), true);
  assert.equal(s.zwischenstand().trainings.length, 1);
  offline = true;
  assert.equal((await s.githubLaden()).fehler.art, "offline");
});

test("Fehler von GitHub lassen das Speichern unberührt", async () => {
  geraet();
  for (const [vorbereiten, art] of [
    [() => { offline = true; }, "offline"], [() => { status = 401; }, "token"], [() => { status = 403; }, "zugriff"],
    [() => { status = 429; }, "limit"], [() => { status = 500; }, "offline"], [() => { repo = null; }, "zugriff"], [() => { repo = { private: false }; }, "oeffentlich"],
  ]) {
    offline = false; status = 0; repo = { private: true };
    vorbereiten();
    const r = await s.trainingSpeichern(training("2026-12-28", [satz("a")]));
    assert.equal(r.fehler.art, art);
    assert.equal(r.offen, 1);
    assert.deepEqual(ids(lokal()["2026-12-28"]), ["a"]);
  }
  assert.equal(posts, 0);
  assert.deepEqual(puts, []);
});

test("Abbruch mitten im Lauf, der nächste holt es nach", async () => {
  geraet();
  vorPut = pfad => { if (pfad === B) offline = true; if (offline) throw new TypeError("weg"); };
  await s.trainingSpeichern(training("2026-12-28", [satz("a")]));
  const r = await s.trainingSpeichern(training("2026-12-29", [satz("b")]));
  assert.deepEqual([r.offen, r.fehler.art], [1, "offline"]);
  offline = false;
  vorPut = null;
  assert.deepEqual(await s.warteschlangeSenden(), { offen: 0, fehler: null });
  assert.ok(dateien.has(B));
});

test("Speichern während eines laufenden Abgleichs, Konflikt oben", async () => {
  geraet();
  let zweiter;
  vorPut = pfad => {
    if (pfad !== A) return;
    vorPut = null;
    zweiter = s.trainingSpeichern(training("2026-12-28", [satz("b", 2)]));
    ablegen(A, training("2026-12-28", [satz("fremd", 3)]));
  };
  await s.trainingSpeichern(training("2026-12-28", [satz("a")]));
  await zweiter;
  assert.deepEqual(ids(lokal()["2026-12-28"]), ["a", "b", "fremd"]);
  assert.deepEqual(ids(json(A)), ["a", "b", "fremd"]);
  let versuche = 0;
  vorPut = () => { ablegen(A, training("2026-12-28", [satz("x" + ++versuche)])); };
  const r = await s.trainingSpeichern(training("2026-12-28", [satz("c", 4)]));
  assert.equal(versuche, 4);
  assert.deepEqual([r.offen, r.fehler.art], [1, "offline"]);
});

test("ungültige Datei oben bleibt, beschädigter Tag hier wird ersetzt", async () => {
  geraet();
  ablegen(A, "{kaputt");
  ablegen(B, training("2026-12-29", [satz("b")]));
  lager.set("statik.lokal", JSON.stringify({ "2026-12-28": training("2026-12-28", [satz("a")]), "2026-12-29": { alt: 1 }, "2026-12-30": { alt: 2 } }));
  const r = await s.warteschlangeSenden();
  assert.equal(r.fehler.art, "daten");
  assert.equal(dateien.get(A), "{kaputt");
  assert.deepEqual(ids(lokal()["2026-12-29"]), ["b"]);
  assert.equal(dateien.has("training/2026-12-30.json"), false);
  assert.equal(r.offen, 2);
});

test("Zukunft wird einmal gekürzt, danach Ruhe", async () => {
  geraet();
  await s.trainingSpeichern(training("2026-12-28", [satz("a")], { geaendert: "2030-01-01T00:00:00.000Z" }));
  jetzt += 60000;
  puts = [];
  await s.warteschlangeSenden();
  assert.deepEqual(puts, []);
});

test("voller Speicher beim Holen: nichts verloren, kein Fehler 'speicher'", async () => {
  geraet();
  await s.trainingSpeichern(training("2026-12-28", [satz("a")]));
  ablegen(B, training("2026-12-29", [satz("b")]));
  const vorher = lager.get("statik.lokal");
  voll = k => k === "statik.lokal";
  const r = await s.warteschlangeSenden();
  assert.equal(r.fehler.art, "offline");
  assert.equal(lager.get("statik.lokal"), vorher);
});

test("Trennen mitten im Lauf und der eigene Schlüssel", async () => {
  geraet();
  vorPut = () => { vorPut = null; s.githubTrennen(); };
  lager.set("statik.lokal", JSON.stringify({ "2026-12-28": training("2026-12-28", [satz("a")]), "2026-12-29": training("2026-12-29", [satz("b")]) }));
  await s.warteschlangeSenden();
  assert.equal(dateien.has(B), false);
  assert.equal(lager.has("statik.github"), false);
  assert.equal(Object.keys(lokal()).length, 2);
  s.githubSetzen({ token: TOKEN, login: "probe" });
  s.tokenSetzen("github_pat_erfunden");
  assert.equal(s.githubVerbunden(), false);
  assert.equal(s.istLokal(), false);
  anfragen = [];
  await s.warteschlangeSenden();
  assert.deepEqual(anfragen, []);
  assert.throws(() => s.githubSetzen({ token: "ghp_x", login: "probe" }), { art: "token" });
});

test("Zurück während der Code lädt: nichts wird gemerkt", async () => {
  const lauf = g.anmeldungStarten();
  g.anmeldungAbbrechen();
  await assert.rejects(lauf);
  assert.equal(g.anmeldungOffen(), null);
});

const angemeldet = async () => {
  await g.anmeldungStarten();
  jetzt += 5000;
  serverAntwort = { access_token: TOKEN };
  await g.anmeldungPruefen();
};

test("zugangEinrichten gibt den Stand des ersten Abgleichs und 'speicher' weiter", async () => {
  s.einrichtungSpeichern(einrichtung());
  await angemeldet();
  assert.deepEqual(await g.zugangEinrichten(), { art: "ok", stand: { offen: 0, fehler: null } });
  s.githubTrennen();
  await angemeldet();
  voll = k => k === "statik.github";
  assert.deepEqual(await g.zugangEinrichten(), { art: "speicher" });
});

test("403 mit Retry-After ist eine Bremse", async () => {
  geraet();
  const echt = globalThis.fetch;
  globalThis.fetch = async () => new Response("{}", { status: 403, headers: { "retry-after": "60" } });
  try {
    assert.equal((await s.warteschlangeSenden()).fehler.art, "limit");
  } finally {
    globalThis.fetch = echt;
  }
});

test("Trennen mitten im Lauf schreibt weder Einrichtung noch Tag", async () => {
  const echt = globalThis.fetch;
  for (const bei of ["einrichtung.json", "training/2026-12-28.json"]) {
    lager = new Map();
    dateien = new Map();
    puts = [];
    geraet();
    ablegen("einrichtung.json", einrichtung({ split: "gk" }));
    ablegen(A, training("2026-12-28", [satz("a")]));
    const vorher = lager.get("statik.einrichtung");
    globalThis.fetch = async (url, o) => {
      const r = await echt(url, o);
      if (url.endsWith(bei)) s.githubTrennen();
      return r;
    };
    try {
      await s.warteschlangeSenden();
    } finally {
      globalThis.fetch = echt;
    }
    assert.equal(lager.has("statik.lokal") && !!lokal()["2026-12-28"], false, bei);
    if (bei === "einrichtung.json") assert.equal(lager.get("statik.einrichtung"), vorher);
    assert.deepEqual(puts.filter(p => p.startsWith(bei)), [], bei);
  }
});

test("mehrere beschädigte Tage bleiben alle erhalten", async () => {
  geraet();
  lager.set("statik.lokal", JSON.stringify({ "2026-12-28": { kaputt: 1 }, "2026-12-29": { kaputt: 2 } }));
  ablegen(A, training("2026-12-28", [satz("a")]));
  ablegen(B, training("2026-12-29", [satz("b")]));
  await s.warteschlangeSenden();
  assert.deepEqual(JSON.parse(lager.get("statik.lokal.defekt")), [{ kaputt: 1 }, { kaputt: 2 }]);
  // Derselbe Tag kommt kein zweites Mal dazu, etwa nach gescheitertem Speichern.
  lager.set("statik.lokal", JSON.stringify({ "2026-12-28": { kaputt: 1 } }));
  await s.warteschlangeSenden();
  assert.equal(JSON.parse(lager.get("statik.lokal.defekt")).length, 2);
});
