import { bauePlan, pruefeEinrichtung } from "./freunde.js";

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
const SKILLS = ["Front Lever", "Planche", "Handstand"];

class SpeicherFehler extends Error {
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
function tagSichern(tag) {
  const da = localStorage.getItem(DEFEKT);
  if (da === null || istObjekt(lesen(DEFEKT, null))) rohSichern(JSON.stringify(tag));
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
  krank: oderNull(felder({ fieber: oderNull(echtesDatum) }, ["fieber"])),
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

export function sicherungErstellen(zusatz = []) {
  const einrichtung = einrichtungLesen();
  if (!einrichtung) throw new SpeicherFehler("daten", "Es gibt noch keine Einrichtung.");
  // Eine verstellte Uhr darf die Sicherung nicht unlesbar machen.
  einrichtung.beginn = klemmen(einrichtung.beginn);
  for (const f of einrichtung.frueher ?? []) f.bis = klemmen(f.bis);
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

export function sicherungEinlesen(text) {
  let einrichtung, dazu;
  try {
    nur(t => typeof t === "string" && t.length <= HOECHSTENS && new TextEncoder().encode(t).length <= HOECHSTENS)(text);
    const datei = JSON.parse(text);
    nur(d => d?.art === "statik-sicherung" && d.version === 1 && istObjekt(d.trainings)
      && Object.keys(d.trainings).length <= HOECHSTENS_TRAININGS)(datei);
    einrichtung = pruefeEinrichtung(datei.einrichtung);
    nur(e => imRahmen(e.beginn) && (e.frueher ?? []).every(f => imRahmen(f.bis)))(einrichtung);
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
  const da = einrichtungLesen();
  if (da) {
    const beginn = da.beginn < einrichtung.beginn ? da.beginn : einrichtung.beginn;
    einrichtung = Object.keys(alle).length || unlesbar ? mitVorzeit(da, einrichtung) : { ...einrichtung, beginn };
  }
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

async function anfrage(pfad, optionen = {}) {
  const token = localStorage.getItem(TOKEN);
  if (!token) throw new SpeicherFehler("kein-token", "Kein Token hinterlegt.");
  let antwort, text;
  try {
    antwort = await fetch(REPO + pfad, {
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
  if (s === 429 || (s === 403 && antwort.headers.get("x-ratelimit-remaining") === "0"))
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

async function dateiHolen(pfad) {
  const r = await anfrage("/contents/" + pfad);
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

export function warteschlangeSenden() {
  if (istLokal()) return Promise.resolve({ offen: 0, fehler: null });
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
