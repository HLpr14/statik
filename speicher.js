import { bauePlan, pruefeEinrichtung } from "./freunde.js";
import { PFADE } from "./inhalt.js";

const REPO = "https://api.github.com/repos/HLpr14/statik-daten";
const TOKEN = "statik.token";
const PLAN = "statik.plan";
const SCHLANGE = "statik.warteschlange";
const ZWISCHEN = "statik.trainings";
const DATUM = /^\d{4}-\d{2}-\d{2}$/;
const EINRICHTUNG = "statik.einrichtung";
const LOKAL = "statik.lokal";
const DEFEKT = "statik.lokal.defekt";
export const HOECHSTENS = 12e6;
const HOECHSTENS_TRAININGS = 4000;
const HOECHSTENS_SAETZE = 5000;
const AB = "2026-01-01";
const SKILLS = Object.keys(PFADE);
const API = "https://api.github.com";
const GITHUB = "statik.github";

export class SpeicherFehler extends Error {
  constructor(art, text) {
    super(text);
    this.art = art;
  }
}

const lesen = (schluessel, sonst) => {
  try {
    return JSON.parse(localStorage.getItem(schluessel)) ?? sonst;
  } catch {
    return sonst;
  }
};
const merken = (schluessel, wert) => localStorage.setItem(schluessel, JSON.stringify(wert));
// Ein voller Zwischenspeicher darf nichts scheitern lassen, er ist jederzeit neu ladbar.
const zwischenmerken = (schluessel, wert) => {
  try {
    merken(schluessel, wert);
  } catch {}
};

export function tokenSetzen(token) {
  const sauber = String(token).trim();
  // Nur eng begrenzte Token; andere Zeichen brächten ihn auch in die Fehlermeldung von fetch.
  if (!/^github_pat_[A-Za-z0-9_]+$/.test(sauber)) throw new SpeicherFehler("token", "Der Token hat ein ungültiges Format.");
  const alt = localStorage.getItem(TOKEN);
  localStorage.setItem(TOKEN, sauber);
  return () => alt === null ? localStorage.removeItem(TOKEN) : localStorage.setItem(TOKEN, alt);
}

export function tokenLoeschen() {
  localStorage.removeItem(TOKEN);
}

export const hatSchluessel = () => !!localStorage.getItem(TOKEN);
// Mit Schlüssel bleibt alles beim Repo, sonst lebt mit Einrichtung alles auf dem Gerät.
export const istLokal = () => !hatSchluessel() && localStorage.getItem(EINRICHTUNG) !== null;

export function githubZugang() {
  const g = lesen(GITHUB, null);
  return g && typeof g.login === "string" && g.login && /^ghu_[A-Za-z0-9_]+$/.test(g.token) ? g : null;
}
// Der eigene Schlüssel (statik.token) hat Vorrang.
export const githubVerbunden = () => !hatSchluessel() && !!githubZugang();

export function githubSetzen({ token, login }) {
  if (!/^ghu_[A-Za-z0-9_]+$/.test(token) || typeof login !== "string" || !login)
    throw new SpeicherFehler("token", "Der Zugang hat ein ungültiges Format.");
  const alt = githubZugang();
  schreiben(GITHUB, { token, login, einrichtungSha: alt?.login === login ? alt.einrichtungSha : null });
}

export function githubTrennen() {
  localStorage.removeItem(GITHUB);
  localStorage.removeItem("statik.github.anmeldung");
}

export function einrichtungLesen() {
  try {
    return pruefeEinrichtung(JSON.parse(localStorage.getItem(EINRICHTUNG)));
  } catch {
    return null;
  }
}

const schreiben = (schluessel, wert) => {
  try {
    merken(schluessel, wert);
  } catch {
    throw new SpeicherFehler("speicher", "Der Speicher ist voll.");
  }
};

const rohSichern = text => {
  try {
    localStorage.setItem(DEFEKT, text);
  } catch {
    throw new SpeicherFehler("speicher", "Der Speicher ist voll.");
  }
};

// Ein einzelner Tag verdrängt nie den weggelegten Rohtext des ganzen Bestands, der ist nicht als Objekt lesbar.
// Mehrere beschädigte Tage sammeln sich als Liste.
function tagSichern(tag) {
  const da = localStorage.getItem(DEFEKT), alt = lesen(DEFEKT, null);
  if (da !== null && !istObjekt(alt) && !Array.isArray(alt)) return;
  const bisher = da === null ? [] : [alt].flat();
  // Scheitert danach das Speichern, käme derselbe Tag bei jedem Versuch noch einmal dazu.
  if (bisher.some(t => JSON.stringify(t) === JSON.stringify(tag))) return;
  const tage = [...bisher, tag];
  rohSichern(JSON.stringify(tage.length === 1 ? tag : tage));
}

export function einrichtungSpeichern(einrichtung) {
  let sauber;
  try {
    sauber = pruefeEinrichtung(einrichtung);
  } catch {
    throw new SpeicherFehler("daten", "Die Einrichtung ist ungültig.");
  }
  schreiben(EINRICHTUNG, sauber);
  return sauber;
}

export const einrichtungKaputt = () => localStorage.getItem(EINRICHTUNG) !== null && !einrichtungLesen();

const istObjekt = x => typeof x === "object" && x !== null && !Array.isArray(x);

// Das Original der Trainings: ist es unlesbar, wird abgebrochen statt darüber geschrieben.
function lokaleTrainings() {
  const roh = localStorage.getItem(LOKAL);
  if (roh === null) return {};
  try {
    const alle = JSON.parse(roh);
    if (istObjekt(alle)) return alle;
  } catch {}
  throw new SpeicherFehler("daten", "Die Trainings auf diesem Gerät sind unlesbar.");
}

// Nur lokal: ein fertiges Training wird durch einen älteren offenen Stand nicht wieder offen.
function zusammenLokal(alt, neu) {
  const alles = zusammenfuehren(alt, neu);
  if (alles.ende == null && (alt.ende === "fertig" || neu.ende === "fertig")) alles.ende = "fertig";
  return alles;
}

const heil = (alle, datum) => Object.hasOwn(alle, datum) && gueltig(alle[datum], datum);

// Ein beschädigter Tag wird durch den neuen Stand ersetzt.
function lokalZusammen(alle, training) {
  const { datum } = training;
  alle[datum] = heil(alle, datum) ? zusammenLokal(alle[datum], training) : training;
}

function lokalLaden() {
  try {
    const eintraege = Object.entries(lokaleTrainings()).sort(([a], [b]) => a.localeCompare(b));
    const trainings = eintraege.filter(([datum, t]) => gueltig(t, datum)).map(([, t]) => t);
    const fehler = trainings.length < eintraege.length
      ? { art: "daten", text: "Ein Training auf diesem Gerät ist beschädigt." } : null;
    return { trainings, fehler };
  } catch (f) {
    return { trainings: [], fehler: meldung(f) };
  }
}

function lokalerPlan() {
  const einrichtung = einrichtungLesen();
  if (!einrichtung) throw new SpeicherFehler("daten", "Die Einrichtung ist ungültig.");
  return bauePlan(einrichtung);
}

// Die Sicherungsdatei ist fremde Eingabe: nur bekannte Felder kommen durch, ein falscher Wert verwirft die ganze Datei.
const nur = test => w => {
  if (!test(w)) throw new Error("ungültig");
  return w;
};
const oderNull = pruefe => w => w === null ? null : pruefe(w);
const zahl = (min, max) => nur(w => Number.isFinite(w) && w >= min && w <= max);
const ganz = (min, max) => nur(w => Number.isInteger(w) && w >= min && w <= max);
const eins = (...werte) => nur(w => werte.includes(w));
const ja = nur(w => typeof w === "boolean");
// "constructor" und Ähnliches träfen in der App beim Nachschlagen auf Object.prototype.
const name = nur(w => typeof w === "string" && w.length <= 100 && !(w in {}));
const echtesDatum = nur(w => typeof w === "string" && DATUM.test(w) && !Number.isNaN(Date.parse(w)) && new Date(w).toISOString().startsWith(w));
const zeitpunkt = nur(w => typeof w === "string" && w.length <= 40 && !Number.isNaN(Date.parse(w)));
const liste = (pruefe, max) => w => nur(x => Array.isArray(x) && x.length <= max)(w).map(pruefe);
const karte = (schluessel, pruefe) => w => Object.fromEntries(
  Object.entries(nur(x => istObjekt(x) && Object.keys(x).length <= 100)(w)).map(([k, v]) => [schluessel(k), pruefe(v)]));
const felder = (pruefer, pflicht = []) => w => {
  nur(x => istObjekt(x) && pflicht.every(k => Object.hasOwn(x, k)))(w);
  return Object.fromEntries(Object.entries(pruefer).filter(([k]) => Object.hasOwn(w, k)).map(([k, pruefe]) => [k, pruefe(w[k])]));
};

// Überlange Zeiten werden gekürzt statt verworfen, sie stammen meist von einer vergessenen Uhr.
const dauer = w => Math.min(zahl(0, Infinity)(w), 36000);
// Ein Stand aus der Zukunft würde beim Mischen für immer gewinnen.
const geaendert = w => Date.parse(zeitpunkt(w)) > Date.now() ? new Date().toISOString() : w;
const SATZ = felder({
  id: name, geaendert, uebung: name, skill: oderNull(eins(...SKILLS)), stufe: oderNull(name), leichter: ja,
  art: eins("satz", "test", "schmerz"), nr: ganz(1, 99), ziel: oderNull(dauer), gestoppt: oderNull(dauer), abzug: dauer,
  sekunden: dauer, sauber: ja, schmerz: ja,
}, ["id", "geaendert", "uebung", "art", "nr", "sekunden"]);
const TRAINING = felder({
  version: eins(1), datum: echtesDatum, art: eins("training", "starttest"), beginn: zeitpunkt, geaendert,
  ende: oderNull(eins("fertig", "vorzeitig", "schmerz")), saetze: liste(SATZ, HOECHSTENS_SAETZE),
  videos: karte(name, felder({ haken: oderNull(liste(ja, 20)), sauber_bis: oderNull(dauer) }, ["haken", "sauber_bis"])),
  krank: oderNull(felder({ fieber: oderNull(echtesDatum), offen: ja }, ["fieber"])),
  klimmzuege: oderNull(ganz(0, 100)),
  stufen: karte(eins(...SKILLS), name),
  stand: felder({ klimmzuege: oderNull(ganz(0, 60)), liegestuetze: oderNull(ganz(0, 60)), dips: oderNull(ganz(0, 60)) }),
}, ["datum", "geaendert", "saetze"]);

const tagVon = zeit => [zeit.getFullYear(), zeit.getMonth() + 1, zeit.getDate()].map(n => String(n).padStart(2, "0")).join("-");
const plus1 = datum => new Date(Date.parse(datum) + 864e5).toISOString().slice(0, 10);
// Erlaubte Tage in einer Sicherung: ab Anfang 2026 bis morgen.
const imRahmen = datum => datum >= AB && datum <= plus1(tagVon(new Date()));
const klemmen = datum => imRahmen(datum) ? datum : datum < AB ? AB : plus1(tagVon(new Date()));

// Dieselbe Prüfung beim Sichern und beim Einlesen: was hinausgeht, kommt auch wieder hinein.
function pruefeTraining(roh, datum) {
  const training = TRAINING(roh);
  nur(t => t.datum === datum && imRahmen(datum) && !(t.krank?.fieber > plus1(datum)))(training);
  return training;
}

// Die eigene Einrichtung, so dass andere sie annehmen: eine verstellte Uhr darf die Sicherung nicht unlesbar machen.
function einrichtungFuerAndere() {
  const einrichtung = einrichtungLesen();
  if (!einrichtung) return null;
  einrichtung.beginn = klemmen(einrichtung.beginn);
  for (const f of einrichtung.frueher ?? []) f.bis = klemmen(f.bis);
  return einrichtung;
}

function pruefeFremdeEinrichtung(roh) {
  const einrichtung = pruefeEinrichtung(roh);
  nur(e => imRahmen(e.beginn) && (e.frueher ?? []).every(f => imRahmen(f.bis)))(einrichtung);
  return einrichtung;
}

export function sicherungErstellen(zusatz = []) {
  const einrichtung = einrichtungFuerAndere();
  if (!einrichtung) throw new SpeicherFehler("daten", "Es gibt noch keine Einrichtung.");
  const alle = lokaleTrainings();
  const nurImSpeicher = new Map(zusatz.map(t => [t.datum, t]));
  const trainings = {}, fehlt = [];
  for (const datum of [...new Set([...Object.keys(alle), ...nurImSpeicher.keys()])].sort()) {
    const fassungen = [];
    if (Object.hasOwn(alle, datum)) fassungen.push(() => alle[datum]);
    const neu = nurImSpeicher.get(datum);
    if (neu) {
      fassungen.unshift(() => heil(alle, datum) ? zusammenLokal(alle[datum], neu) : neu);
      fassungen.push(() => neu);
    }
    // Scheitert die gemischte Fassung, geht wenigstens die gespeicherte mit.
    for (const fassung of fassungen) {
      try {
        trainings[datum] = pruefeTraining(fassung(), datum);
        break;
      } catch {
        if (!fehlt.includes(datum)) fehlt.push(datum);
      }
    }
  }
  // shortcut: über 4000 Trainings oder 12 MB (Jahre an Training) lässt sich die Datei nicht einlesen, dann die Grenzen anheben.
  const text = JSON.stringify({ art: "statik-sicherung", version: 1, erstellt: new Date().toISOString(), einrichtung, trainings });
  return { text, fehlt };
}

// Ab dem Beginn des Geräts gilt seine Aufteilung, für die Zeit davor die aus der Datei.
function mitVorzeit(geraet, datei) {
  if (datei.beginn >= geraet.beginn) return geraet;
  const ab = geraet.beginn, alte = datei.frueher ?? [];
  const { tage, belegung } = alte.find(f => f.bis >= ab) ?? datei;
  const frueher = [...alte.filter(f => f.bis < ab), { bis: ab, tage, belegung }, ...(geraet.frueher ?? []).filter(f => f.bis > ab)];
  return { ...geraet, beginn: datei.beginn, stand: datei.stand, frueher: frueher.slice(-200) };
}

// Treffen zwei Einrichtungen aufeinander: ohne Training hier gilt die fremde, sonst bleibt die eigene Aufteilung.
function einrichtungMischen(da, dazu, hatTrainings) {
  if (!da) return dazu;
  const beginn = da.beginn < dazu.beginn ? da.beginn : dazu.beginn;
  return hatTrainings ? mitVorzeit(da, dazu) : { ...dazu, beginn };
}

export function sicherungEinlesen(text) {
  let einrichtung, dazu;
  try {
    nur(t => typeof t === "string" && t.length <= HOECHSTENS && new TextEncoder().encode(t).length <= HOECHSTENS)(text);
    const datei = JSON.parse(text);
    nur(d => d?.art === "statik-sicherung" && d.version === 1 && istObjekt(d.trainings)
      && Object.keys(d.trainings).length <= HOECHSTENS_TRAININGS)(datei);
    einrichtung = pruefeFremdeEinrichtung(datei.einrichtung);
    dazu = Object.entries(datei.trainings).map(([datum, t]) => pruefeTraining(t, datum));
  } catch {
    throw new SpeicherFehler("datei", "Das ist keine gültige Sicherung.");
  }
  const vorher = localStorage.getItem(LOKAL);
  let alle = {}, unlesbar = false;
  try {
    alle = lokaleTrainings();
  } catch {
    unlesbar = true;
  }
  einrichtung = einrichtungMischen(einrichtungLesen(), einrichtung, Object.keys(alle).length || unlesbar);
  for (const training of dazu) lokalZusammen(alle, training);
  // Der unlesbare Text wird erst beiseitegelegt, dann überschrieben. Ist dafür kein Platz, gehen die eingelesenen Trainings vor.
  if (unlesbar) {
    try {
      rohSichern(vorher);
    } catch {}
  }
  schreiben(LOKAL, alle);
  try {
    schreiben(EINRICHTUNG, einrichtung);
  } catch (f) {
    if (vorher === null) localStorage.removeItem(LOKAL);
    else localStorage.setItem(LOKAL, vorher);
    throw f;
  }
  return { trainings: dazu.length };
}

const eigenesRepo = () => ({ repo: REPO, token: localStorage.getItem(TOKEN) });
export const githubAnfrage = (token, pfad, optionen) => anfrage(pfad, optionen, { repo: API, token });

async function anfrage(pfad, optionen = {}, { repo, token } = eigenesRepo()) {
  if (!token) throw new SpeicherFehler("kein-token", "Kein Token hinterlegt.");
  let antwort, text;
  try {
    antwort = await fetch(repo + pfad, {
      ...optionen,
      // GitHub erlaubt 60 s Caching; eine alte sha führt sonst zu dauernden Konflikten.
      cache: "no-store",
      signal: AbortSignal.timeout(20000),
      headers: { Accept: "application/vnd.github+json", Authorization: "Bearer " + token },
    });
    text = await antwort.text();
  } catch {
    throw new SpeicherFehler("offline", "Keine Verbindung zu GitHub.");
  }
  const s = antwort.status;
  if (s === 401) throw new SpeicherFehler("token", "Der Token ist ungültig oder abgelaufen.");
  if (s === 429 || (s === 403 && (antwort.headers.get("x-ratelimit-remaining") === "0" || repo !== REPO && antwort.headers.has("retry-after"))))
    throw new SpeicherFehler("limit", "GitHub bremst gerade, bitte später erneut.");
  if (s === 403) throw new SpeicherFehler("rechte", "Der Token darf das nicht.");
  let daten = null;
  try {
    daten = JSON.parse(text);
  } catch {}
  if (antwort.ok && daten === null) throw new SpeicherFehler("server", "Unlesbare Antwort von GitHub.");
  return { status: s, ok: antwort.ok, daten };
}

const unerwartet = status => status === 404
  ? new SpeicherFehler("zugriff", "Kein Zugriff auf das Daten-Repo.")
  : new SpeicherFehler("server", "GitHub antwortet mit Status " + status + ".");

export async function verbindungPruefen() {
  try {
    const repo = await anfrage("");
    if (repo.status === 404) return "kein-zugriff";
    if (!repo.ok) return "fehler";
    // Ein Token ohne Inhaltsrechte sieht das Repo, aber nicht die Dateien. 404 heißt hier: Repo noch leer.
    const inhalt = await anfrage("/contents/");
    if (!inhalt.ok && inhalt.status !== 404) return "fehler";
    // Schreibprobe mit falscher sha: GitHub lehnt sie ab, ohne Schreibrecht aber schon mit 403.
    try {
      await anfrage("/contents/README.md", { method: "PUT", body: JSON.stringify({ message: "Schreibprobe", content: "", sha: "0".repeat(40) }) });
    } catch (f) {
      if (f.art === "rechte") return "nur-lesen";
      if (f.art === "offline") throw f;
    }
    return "ok";
  } catch (f) {
    return { "kein-token": "kein-token", token: "token-ungueltig", rechte: "kein-zugriff", offline: "offline" }[f.art] ?? "fehler";
  }
}

const zuBase64 = text => btoa(Array.from(new TextEncoder().encode(text), b => String.fromCharCode(b)).join(""));
const ausBase64 = b64 => new TextDecoder().decode(Uint8Array.from(atob(b64), z => z.charCodeAt(0)));

const meldung = f => ({ art: f.art ?? "daten", text: f.message });

async function dateiHolen(pfad, zugang) {
  const r = await anfrage("/contents/" + pfad, {}, zugang);
  if (r.status === 404) return null;
  if (!r.ok) throw unerwartet(r.status);
  try {
    return { sha: r.daten.sha, inhalt: JSON.parse(ausBase64(r.daten.content)) };
  } catch {
    throw new SpeicherFehler("daten", pfad + " ist kein gültiges JSON.");
  }
}

export async function planLaden(pruefen = () => {}) {
  if (istLokal()) {
    try {
      const plan = lokalerPlan();
      pruefen(plan);
      return { plan, fehler: null };
    } catch {
      return { plan: null, fehler: { art: "daten", text: "Aus der Einrichtung lässt sich kein Plan bauen." } };
    }
  }
  try {
    const datei = await dateiHolen("plan.json");
    if (!datei) throw unerwartet(404);
    const plan = datei.inhalt;
    if (plan?.version !== 1 || !Array.isArray(plan.tage) || plan.tage.length !== 7)
      throw new SpeicherFehler("daten", "plan.json hat nicht das erwartete Format.");
    try {
      pruefen(plan);
    } catch {
      throw new SpeicherFehler("daten", "plan.json besteht die Prüfung nicht.");
    }
    zwischenmerken(PLAN, plan);
    return { plan, fehler: null };
  } catch (f) {
    return { plan: lesen(PLAN, null), fehler: meldung(f) };
  }
}

const neuer = (a, b) => Date.parse(a.geaendert) > Date.parse(b.geaendert) ? a : b;

function zusammenfuehren(alt, neu) {
  const saetze = new Map();
  // Gemeldete Schmerzen gehen beim Zusammenführen nie verloren.
  for (const s of [...alt.saetze, ...neu.saetze]) {
    const da = saetze.get(s.id);
    const sieger = da ? neuer(da, s) : s;
    saetze.set(s.id, (da?.schmerz || s.schmerz) && !sieger.schmerz ? { ...sieger, schmerz: true } : sieger);
  }
  const sieger = neuer(alt, neu), rest = sieger === alt ? neu : alt;
  const alles = { ...rest, ...sieger, saetze: [...saetze.values()] };
  // Zwei Geräte können verschiedene Übungen beantworten.
  if (rest.videos && sieger.videos) alles.videos = { ...rest.videos, ...sieger.videos };
  // Je Startdatum zählt eine Auswahl, die für heute darf die für morgen nicht verdrängen.
  if (Array.isArray(rest.auswahl) && Array.isArray(sieger.auswahl))
    alles.auswahl = [...rest.auswahl.filter(a => !sieger.auswahl.some(b => b?.ab === a?.ab)), ...sieger.auswahl];
  if (alt.ende === "schmerz" || neu.ende === "schmerz") alles.ende = "schmerz";
  return alles;
}

const gueltig = (training, datum) => training?.datum === datum && Array.isArray(training.saetze)
  && training.saetze.every(s => typeof s?.id === "string" && Number.isInteger(s.nr) && s.nr >= 1 && s.nr <= 99 && Number.isFinite(s.sekunden));

// Alles, was mit dem Repo abgleicht, läuft nacheinander.
let kette = Promise.resolve();
const nacheinander = aufgabe => {
  const lauf = kette.then(aufgabe);
  kette = lauf.catch(() => {});
  return lauf;
};

async function hochladen(training) {
  const pfad = "training/" + training.datum + ".json";
  for (let versuch = 0; versuch <= 3; versuch++) {
    const datei = await dateiHolen(pfad);
    if (datei && !gueltig(datei.inhalt, training.datum))
      throw new SpeicherFehler("daten", pfad + " hat nicht das erwartete Format.");
    const inhalt = datei ? zusammenfuehren(datei.inhalt, training) : training;
    if (datei && JSON.stringify(inhalt) === JSON.stringify(datei.inhalt)) return { sha: datei.sha, inhalt };
    const r = await anfrage("/contents/" + pfad, {
      method: "PUT",
      body: JSON.stringify({ message: "Training " + training.datum, content: zuBase64(JSON.stringify(inhalt, null, 2) + "\n"), sha: datei?.sha }),
    });
    if (r.ok) return { sha: r.daten.content.sha, inhalt };
    if (r.status !== 409 && r.status !== 422) throw unerwartet(r.status);
  }
  throw new SpeicherFehler("konflikt", "Die Datei ändert sich ständig, später erneut.");
}

async function senden() {
  let fehler = null;
  for (const datum of Object.keys(lesen(SCHLANGE, {}))) {
    try {
      for (;;) {
        const stand = lesen(SCHLANGE, {})[datum];
        const { sha, inhalt } = await hochladen(stand);
        zwischenmerken(ZWISCHEN, { ...lesen(ZWISCHEN, {}), [datum]: { sha, training: inhalt } });
        const schlange = lesen(SCHLANGE, {});
        // Kam während des Hochladens etwas dazu, bleibt der Eintrag und geht noch einmal raus.
        if (JSON.stringify(schlange[datum]) !== JSON.stringify(stand)) continue;
        delete schlange[datum];
        merken(SCHLANGE, schlange);
        break;
      }
    } catch (f) {
      fehler = meldung(f);
      // Eine kaputte Datei soll die anderen Tage nicht aufhalten.
      if (f.art !== "daten") break;
    }
  }
  return { offen: Object.keys(lesen(SCHLANGE, {})).length, fehler };
}

// Feste Form, sonst schreiben zwei Geräte endlos gegeneinander.
const sortiert = x => Array.isArray(x) ? x.map(sortiert)
  : istObjekt(x) ? Object.fromEntries(Object.keys(x).sort().map(k => [k, sortiert(x[k])])) : x;
const fest = x => JSON.stringify(sortiert(x), null, 2) + "\n";
const vor = (a, b) => a < b ? -1 : a > b ? 1 : 0;
const festesTraining = t => fest({ ...t, saetze: [...t.saetze].sort((a, b) => vor(a.geaendert, b.geaendert) || vor(a.id, b.id)) });

async function blobSha(inhalt) {
  const bytes = new TextEncoder().encode(inhalt);
  const kopf = new TextEncoder().encode("blob " + bytes.length + "\0");
  const summe = await crypto.subtle.digest("SHA-1", new Uint8Array([...kopf, ...bytes]));
  return Array.from(new Uint8Array(summe), b => b.toString(16).padStart(2, "0")).join("");
}

// Nach "Trennen" wird nichts mehr geschrieben, auch nicht mitten im Lauf.
function nochVerbunden(zugang) {
  if (githubZugang()?.token !== zugang.token) throw new SpeicherFehler("getrennt", "GitHub ist getrennt.");
}

async function ablegen(pfad, inhalt, sha, zugang) {
  nochVerbunden(zugang);
  const r = await anfrage("/contents/" + pfad, {
    method: "PUT",
    body: JSON.stringify({ message: "Statik " + pfad, content: zuBase64(inhalt), sha }),
  }, zugang);
  if (r.ok) return r.daten.content.sha;
  if (r.status === 409 || r.status === 422) return null;
  throw unerwartet(r.status);
}

const KONFLIKT = () => new SpeicherFehler("konflikt", "Die Datei ändert sich ständig, später erneut.");

async function einrichtungAbgleichen(zugang) {
  for (let versuch = 0; versuch <= 3; versuch++) {
    const datei = await dateiHolen("einrichtung.json", zugang);
    let oben = null;
    if (datei) {
      try {
        oben = pruefeFremdeEinrichtung(datei.inhalt);
      } catch {
        throw new SpeicherFehler("daten", "einrichtung.json im Repo ist ungültig.");
      }
    }
    const roh = localStorage.getItem(EINRICHTUNG);
    const da = einrichtungFuerAndere();
    const daSha = da && await blobSha(fest(da));
    // Während des Rechnens geändert: noch einmal.
    if (localStorage.getItem(EINRICHTUNG) !== roh) continue;
    const gemerkt = githubZugang()?.einrichtungSha;
    let neu = da;
    if (oben && (!da || datei.sha !== daSha && datei.sha !== gemerkt)) {
      neu = !da || daSha === gemerkt ? oben : einrichtungMischen(da, oben, Object.keys(lokaleTrainings()).length);
      nochVerbunden(zugang);
      if (neu !== da) schreiben(EINRICHTUNG, neu);
    }
    if (!neu) return;
    const inhalt = fest(neu);
    let sha = await blobSha(inhalt);
    if (sha !== datei?.sha) sha = await ablegen("einrichtung.json", inhalt, datei?.sha, zugang);
    if (!sha) continue;
    const g = githubZugang();
    if (g?.token === zugang.token) schreiben(GITHUB, { ...g, einrichtungSha: sha });
    return;
  }
  throw KONFLIKT();
}

// Stand eines Tages auf dem Gerät als Dateiinhalt, null wenn er fehlt oder beschädigt ist.
function eigenerInhalt(alle, datum) {
  try {
    return festesTraining(pruefeTraining(alle[datum], datum));
  } catch {
    return null;
  }
}

async function tagAbgleichen(datum, obenDa, zugang) {
  const pfad = "training/" + datum + ".json";
  for (let versuch = 0; versuch <= 3; versuch++) {
    const datei = obenDa || versuch ? await dateiHolen(pfad, zugang) : null;
    let oben = null;
    if (datei) {
      try {
        oben = pruefeTraining(datei.inhalt, datum);
      } catch {
        throw new SpeicherFehler("daten", pfad + " im Repo ist ungültig.");
      }
    }
    nochVerbunden(zugang);
    // Ab hier bis zum Schreiben kein await: ein gerade gespeicherter Satz ginge sonst verloren.
    const alle = lokaleTrainings();
    const vorher = JSON.stringify(alle[datum]);
    if (oben) {
      if (Object.hasOwn(alle, datum) && !heil(alle, datum)) tagSichern(alle[datum]);
      lokalZusammen(alle, oben);
    }
    try {
      alle[datum] = pruefeTraining(alle[datum], datum);
    } catch {
      throw new SpeicherFehler("daten", "Das Training vom " + datum + " auf diesem Gerät ist beschädigt.");
    }
    if (JSON.stringify(alle[datum]) !== vorher) schreiben(LOKAL, alle);
    const inhalt = festesTraining(alle[datum]);
    if (datei && await blobSha(inhalt) === datei.sha) return;
    if (await ablegen(pfad, inhalt, datei?.sha, zugang)) return;
  }
  throw KONFLIKT();
}

// Fehler von GitHub heißen nie "speicher": das Training liegt ja auf dem Gerät.
const ARTEN = ["token", "zugriff", "oeffentlich", "offline", "limit", "daten"];
const githubMeldung = f => ({ art: ARTEN.includes(f.art) ? f.art : f.art === "rechte" ? "zugriff" : "offline", text: f.message });

async function githubAbgleich() {
  const g = githubZugang();
  if (!g || hatSchluessel()) return { offen: 0, fehler: null };
  const zugang = { repo: API + "/repos/" + encodeURIComponent(g.login) + "/statik-trainings", token: g.token };
  let fehler = null, offen = null;
  try {
    const repo = await anfrage("", {}, zugang);
    if (!repo.ok) throw unerwartet(repo.status);
    if (repo.daten.private !== true) throw new SpeicherFehler("oeffentlich", "Das Repo ist öffentlich.");
    // Vor den Trainings: die Regel fragt, ob hier schon trainiert wurde.
    try {
      await einrichtungAbgleichen(zugang);
    } catch (f) {
      if (f.art !== "daten") throw f;
      fehler = githubMeldung(f);
    }
    const liste = await anfrage("/contents/training", {}, zugang);
    if (liste.status !== 404 && !(liste.ok && Array.isArray(liste.daten))) throw unerwartet(liste.status);
    // shortcut: die Contents-API listet höchstens 1000 Dateien, danach auf die Trees-API wechseln.
    const oben = new Map((liste.ok ? liste.daten : [])
      .map(({ name, sha }) => [/^(\d{4}-\d{2}-\d{2})\.json$/.exec(name)?.[1], sha]).filter(([datum]) => datum));
    const alle = lokaleTrainings();
    const ungleich = [];
    for (const datum of [...new Set([...Object.keys(alle), ...oben.keys()])].sort()) {
      const inhalt = Object.hasOwn(alle, datum) ? eigenerInhalt(alle, datum) : null;
      if (!inhalt || await blobSha(inhalt) !== oben.get(datum)) ungleich.push(datum);
    }
    offen = new Set(ungleich.filter(datum => Object.hasOwn(alle, datum)));
    for (const datum of ungleich) {
      // Inzwischen getrennt: nichts mehr senden.
      if (githubZugang()?.token !== g.token) break;
      try {
        await tagAbgleichen(datum, oben.has(datum), zugang);
        offen.delete(datum);
      } catch (f) {
        if (f.art !== "daten") throw f;
        fehler = githubMeldung(f);
      }
    }
  } catch (f) {
    fehler = githubMeldung(f);
  }
  let anzahl = offen?.size;
  if (anzahl === undefined) {
    // Ohne Liste von oben ist unbekannt, was fehlt: alle Tage gelten als offen.
    try {
      anzahl = Object.keys(lokaleTrainings()).length;
    } catch {
      anzahl = 0;
    }
  }
  return { offen: anzahl, fehler };
}

export async function githubLaden() {
  if (!githubVerbunden()) return { fehler: { art: "token", text: "Nicht mit GitHub verbunden." } };
  const { fehler } = await nacheinander(githubAbgleich);
  if (fehler && fehler.art !== "daten") return { fehler };
  const trainings = lokalLaden().trainings.length;
  if (trainings || einrichtungLesen()) return { trainings };
  return fehler ? { fehler } : { leer: true };
}

export function warteschlangeSenden() {
  if (istLokal()) return githubVerbunden() ? nacheinander(githubAbgleich) : Promise.resolve({ offen: 0, fehler: null });
  return nacheinander(senden);
}

export function trainingSpeichern(training) {
  const { datum } = training;
  if (typeof datum !== "string" || !DATUM.test(datum) || !Array.isArray(training.saetze))
    return Promise.reject(new SpeicherFehler("daten", "Training mit falschem Datum oder ohne Sätze."));
  if (istLokal()) {
    try {
      const alle = lokaleTrainings();
      if (Object.hasOwn(alle, datum) && !heil(alle, datum)) tagSichern(alle[datum]);
      lokalZusammen(alle, training);
      schreiben(LOKAL, alle);
    } catch (f) {
      return Promise.reject(f);
    }
    return warteschlangeSenden();
  }
  // Vor dem ersten await: auch wenn die App gleich geschlossen wird, ist der Satz gesichert.
  const schlange = lesen(SCHLANGE, {});
  schlange[datum] = schlange[datum] ? zusammenfuehren(schlange[datum], training) : training;
  try {
    merken(SCHLANGE, schlange);
  } catch {
    // Der Zwischenspeicher ist neu ladbar, der Satz nicht.
    try {
      localStorage.removeItem(ZWISCHEN);
      merken(SCHLANGE, schlange);
    } catch {
      return Promise.reject(new SpeicherFehler("speicher", "Der Speicher ist voll."));
    }
  }
  return warteschlangeSenden();
}

export function trainingsLaden() {
  if (istLokal()) return Promise.resolve(lokalLaden());
  return nacheinander(async () => {
    let stand = lesen(ZWISCHEN, {});
    let fehler = null;
    try {
      const r = await anfrage("/contents/training");
      // 404 kann auch fehlender Zugriff sein, deshalb den Zwischenspeicher dann nicht leeren.
      if (r.status !== 404) {
        if (!r.ok || !Array.isArray(r.daten)) throw unerwartet(r.status);
        // shortcut: die Contents-API listet höchstens 1000 Dateien, danach auf die Trees-API wechseln.
        const frisch = {};
        for (const { name, sha } of r.daten) {
          const datum = name.replace(/\.json$/, "");
          if (datum === name || !DATUM.test(datum)) continue;
          if (stand[datum]?.sha === sha) {
            frisch[datum] = stand[datum];
            continue;
          }
          try {
            const datei = await dateiHolen("training/" + name);
            if (!gueltig(datei?.inhalt, datum)) throw new SpeicherFehler("daten", name + " hat nicht das erwartete Format.");
            frisch[datum] = { sha: datei.sha, training: datei.inhalt };
          } catch (f) {
            if (f.art !== "daten") throw f;
            fehler = meldung(f);
          }
        }
        stand = frisch;
        zwischenmerken(ZWISCHEN, stand);
      }
    } catch (f) {
      fehler = meldung(f);
    }
    return { trainings: mitSchlange(stand), fehler };
  });
}

// Zwischenspeicher plus Ungesendetes, nach Datum sortiert.
function mitSchlange(stand) {
  const alle = Object.fromEntries(Object.entries(stand).map(([datum, e]) => [datum, e.training]));
  for (const [datum, t] of Object.entries(lesen(SCHLANGE, {})))
    alle[datum] = alle[datum] ? zusammenfuehren(alle[datum], t) : t;
  return Object.keys(alle).sort().map(d => alle[d]);
}

// Stand ohne Netz, zum sofortigen Zeichnen beim Start.
export function zwischenstand() {
  if (istLokal()) {
    const { trainings, fehler } = lokalLaden();
    try {
      return { plan: lokalerPlan(), trainings, fehler };
    } catch (f) {
      return { plan: null, trainings, fehler: fehler ?? meldung(f) };
    }
  }
  return { plan: lesen(PLAN, null), trainings: mitSchlange(lesen(ZWISCHEN, {})) };
}
