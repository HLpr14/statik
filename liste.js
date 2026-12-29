// Bestenliste: Spitzname, höchste Stufe und beste Zeit je Skill. Ohne DOM.
import { konfiguration } from "./github.js";
import { PFADE } from "./inhalt.js";
import { SpeicherFehler } from "./speicher.js";

// shortcut: der Schlüssel liegt nicht in Sicherung oder GitHub, den Eintrag eines verlorenen Handys löscht nur der Betreiber. Kommt ein Mitmachen erst nach dem Löschen beim Server an, ebenso.
const MITGLIED = "statik.liste";
const WEG = "statik.liste.weg";
const STAND = "statik.liste.stand";
const GEFRAGT = "statik.liste.gefragt";
const HOECHSTENS = 50;
const SEKUNDEN = 600;

export const moeglich = () => !!konfiguration.SERVER;

const istObjekt = x => typeof x === "object" && x !== null && !Array.isArray(x);
const istSchluessel = s => typeof s === "string" && /^[0-9a-f]{64}$/.test(s);
// Zeichen wie auf dem Server zählen, nicht UTF-16-Einheiten.
const istName = n => typeof n === "string" && n !== "" && [...n].length <= 16;

// Nur bekannte Skills im Rahmen, immer in derselben Reihenfolge; sonst null.
function pruefeWerte(werte) {
  if (!istObjekt(werte) || !Object.keys(werte).every(k => Object.hasOwn(PFADE, k))) return null;
  const sauber = {};
  for (const skill of Object.keys(PFADE)) {
    if (!Object.hasOwn(werte, skill)) continue;
    const [stufe, sekunden, ...mehr] = Array.isArray(werte[skill]) ? werte[skill] : [];
    if (mehr.length || !Number.isInteger(stufe) || stufe < 0 || stufe >= PFADE[skill].stufen.length
      || !Number.isInteger(sekunden) || sekunden < 1 || sekunden > SEKUNDEN) return null;
    sauber[skill] = [stufe, sekunden];
  }
  return sauber;
}

// Beste Zeiten einer Übung an einem Tag, je Skill. Versuche zählen vor Sätzen, wie beim Video prüfen.
function zeiten(training, uebung) {
  const gemessen = training.saetze.filter(x => x && x.uebung === uebung && !x.schmerz);
  const versuche = gemessen.filter(x => x.art === "test");
  return (versuche.length ? versuche : gemessen).flatMap(x => {
    const stufe = Object.hasOwn(PFADE, x.skill) ? PFADE[x.skill].stufen.findIndex(s => s.name === x.stufe) : -1;
    const sekunden = Math.min(Math.floor(x.sekunden), SEKUNDEN);
    return stufe < 0 || x.leichter || x.sauber === false || !(sekunden >= 1) ? [] : [[x.skill, [stufe, sekunden]]];
  });
}

// Stufe zählt vor Zeit.
const besser = (a, b) => !b || a[0] > b[0] || a[0] === b[0] && a[1] > b[1];
const liste = x => Array.isArray(x) ? x : [];
const tage = trainings => liste(trainings).filter(t => istObjekt(t) && Array.isArray(t.saetze));

export function eigeneWerte(trainings) {
  const beste = {};
  for (const t of tage(trainings)) {
    for (const [uebung, video] of Object.entries(istObjekt(t.videos) ? t.videos : {})) {
      const haken = video?.haken;
      if (!Array.isArray(haken) || haken.length < 3 || !haken.every(h => h === true)) continue;
      for (const [skill, wert] of zeiten(t, uebung)) if (besser(wert, beste[skill])) beste[skill] = wert;
    }
  }
  return pruefeWerte(beste);
}

export function verbessert(trainings, datum, uebung) {
  const eigene = eigeneWerte(trainings);
  return tage(trainings).filter(t => t.datum === datum)
    .some(t => zeiten(t, uebung).some(([skill, wert]) => besser(wert, eigene[skill])));
}

const lesen = schluessel => {
  try {
    return JSON.parse(localStorage.getItem(schluessel));
  } catch {
    return null;
  }
};
const schreiben = (schluessel, wert) => {
  try {
    localStorage.setItem(schluessel, JSON.stringify(wert));
  } catch {
    throw new SpeicherFehler("speicher", "Der Speicher ist voll.");
  }
};

function gemerkt() {
  const m = lesen(MITGLIED);
  return istObjekt(m) && istName(m.name) && istSchluessel(m.schluessel)
    ? { name: m.name, schluessel: m.schluessel, gesendet: pruefeWerte(m.gesendet) } : null;
}
export function mitglied() {
  const m = gemerkt();
  return m && { name: m.name };
}

const istDatum = d => typeof d === "string" && /^\d{4}-\d\d-\d\d$/.test(d) && !Number.isNaN(Date.parse(d))
  && new Date(d).toISOString().startsWith(d);
const pruefeEintraege = roh => liste(roh).slice(0, HOECHSTENS).flatMap(e => {
  const werte = istObjekt(e) && istName(e.name) ? pruefeWerte(e.werte) : null;
  if (!werte || !Object.keys(werte).length) return [];
  const seit = Object.fromEntries(Object.keys(werte).filter(s => istDatum(e.seit?.[s])).map(s => [s, e.seit[s]]));
  return [{ name: e.name, werte, seit }];
});
export const eintraege = () => pruefeEintraege(lesen(STAND));

export function rangliste(skill) {
  if (!Object.hasOwn(PFADE, skill)) return [];
  const ich = gemerkt()?.name;
  const sortiert = eintraege().filter(e => e.werte[skill]).sort((a, b) =>
    b.werte[skill][0] - a.werte[skill][0] || b.werte[skill][1] - a.werte[skill][1] || a.name.localeCompare(b.name, "de"));
  let platz = 0, davor = "";
  return sortiert.map((e, i) => {
    const [stufe, sekunden] = e.werte[skill];
    if (stufe + "/" + sekunden !== davor) platz = i + 1;
    davor = stufe + "/" + sekunden;
    return { platz, name: e.name, stufe: PFADE[skill].stufen[stufe].name, sekunden, ich: e.name === ich, seit: e.seit[skill] ?? null };
  });
}

export const gefragt = () => localStorage.getItem(GEFRAGT) !== null;
export function gefragtMerken() {
  try {
    localStorage.setItem(GEFRAGT, "1");
  } catch {}
}

export function veraltet(trainings) {
  const m = gemerkt();
  return !!m && JSON.stringify(eigeneWerte(trainings)) !== JSON.stringify(m.gesendet);
}

async function anfrage(pfad, daten) {
  let antwort;
  try {
    antwort = await fetch(konfiguration.SERVER.replace(/\/$/, "") + pfad, {
      method: "POST",
      cache: "no-store",
      signal: AbortSignal.timeout(20000),
      ...(daten && { headers: { "Content-Type": "application/json" }, body: JSON.stringify(daten) }),
    });
  } catch {
    throw new SpeicherFehler("offline", "Keine Verbindung zum Server.");
  }
  let inhalt = null;
  try {
    inhalt = await antwort.json();
  } catch {}
  return { status: antwort.status, daten: inhalt };
}

const fehlerArt = status => status === 429 ? "bremse" : "fehler";
const artVon = f => ["offline", "speicher"].includes(f?.art) ? f.art : "fehler";

// Alles läuft nacheinander.
let kette = Promise.resolve();
const nacheinander = aufgabe => {
  const lauf = kette.then(aufgabe);
  kette = lauf.catch(() => {});
  return lauf;
};
// Zählt die Austritte: eine ältere Antwort darf danach nichts mehr zurückbringen.
let austritte = 0;

const offeneLoeschungen = () => liste(lesen(WEG)).filter(istSchluessel);
const ausLoeschungen = schluessel => schreiben(WEG, offeneLoeschungen().filter(s => s !== schluessel));

// null, wenn nichts mehr offen ist, sonst der Grund.
async function loeschungenSenden() {
  for (const schluessel of offeneLoeschungen()) {
    // Der Schlüssel eines Mitglieds wird nie gelöscht.
    if (gemerkt()?.schluessel !== schluessel) {
      const { status } = await anfrage("/liste/weg", { schluessel });
      if (status !== 200) return fehlerArt(status);
    }
    ausLoeschungen(schluessel);
  }
  return null;
}

function raus(name) {
  localStorage.removeItem(MITGLIED);
  try {
    schreiben(STAND, eintraege().filter(e => e.name !== name));
  } catch {
    localStorage.removeItem(STAND);
  }
}

// true, wenn sich die gemerkte Liste geändert hat. Wurde seit `vorher` ausgestiegen, bleibt sie, wie sie ist.
async function listeHolen(vorher) {
  if (vorher !== austritte) return false;
  const { status, daten } = await anfrage("/liste");
  if (status !== 200 || !Array.isArray(daten?.eintraege)) throw new SpeicherFehler(fehlerArt(status), "Die Liste kam nicht.");
  if (vorher !== austritte) return false;
  const neu = pruefeEintraege(daten.eintraege);
  if (JSON.stringify(neu) === JSON.stringify(eintraege())) return false;
  schreiben(STAND, neu);
  return true;
}

const ABLEHNUNG = { 403: () => "code", 429: () => "bremse",
  400: d => d?.error === "name" ? "name" : "fehler",
  409: d => d?.error === "voll" ? "voll" : d?.error === "vergeben" ? "vergeben" : "fehler" };

export function mitmachen({ code, name }, trainings) {
  return nacheinander(async () => {
    try {
      if (!moeglich() || gemerkt()) return "fehler";
      const austritteVorher = austritte;
      try {
        if (await loeschungenSenden()) return "offline";
      } catch (f) {
        if (f.art === "speicher") throw f;
        return "offline";
      }
      const sauber = String(name).normalize("NFKC").trim().replace(/\s+/g, " ");
      const schluessel = Array.from(crypto.getRandomValues(new Uint8Array(32)), b => b.toString(16).padStart(2, "0")).join("");
      const werte = eigeneWerte(trainings);
      // Vor dem Senden: geht die Antwort verloren, wird der Eintrag später wieder gelöscht.
      schreiben(WEG, [...offeneLoeschungen(), schluessel]);
      const { status, daten } = await anfrage("/liste/mitmachen", { code: String(code).trim(), schluessel, name: sauber, werte });
      if (status !== 200) {
        // Bei diesen Antworten ist oben sicher nichts entstanden.
        if (ABLEHNUNG[status]) {
          try {
            ausLoeschungen(schluessel);
          } catch {}
        }
        return ABLEHNUNG[status]?.(daten) ?? "fehler";
      }
      if (austritteVorher !== austritte) return "fehler";
      schreiben(MITGLIED, { name: sauber, schluessel, gesendet: werte });
      try {
        ausLoeschungen(schluessel);
        await listeHolen(austritteVorher);
      } catch {}
      return "ok";
    } catch (f) {
      return artVon(f);
    }
  });
}

export function aussteigen() {
  const m = gemerkt();
  if (m) {
    const vormerken = () => schreiben(WEG, [...offeneLoeschungen(), m.schluessel]);
    try {
      vormerken();
    } catch {
      // Die gemerkte Liste ist neu ladbar und macht Platz.
      localStorage.removeItem(STAND);
      try {
        vormerken();
      } catch {
        return Promise.resolve("speicher");
      }
    }
    austritte++;
    raus(m.name);
  }
  return nacheinander(async () => {
    try {
      await loeschungenSenden();
    } catch {}
    return offeneLoeschungen().length ? "offen" : "ok";
  });
}

export function auffrischen(trainings, { holen = false } = {}) {
  const vorher = austritte;
  return nacheinander(async () => {
    let geaendert = false, fehler = null;
    try {
      if (!moeglich()) return { geaendert, fehler };
      fehler = await loeschungenSenden();
      const m = gemerkt();
      if (m) {
        const werte = eigeneWerte(trainings);
        // Auch Unverändertes senden: nur so fällt auf, dass der Betreiber den Eintrag gelöscht hat.
        const { status, daten } = await anfrage("/liste/stand", { schluessel: m.schluessel, werte });
        // Inzwischen ausgestiegen: die Antwort bringt nichts zurück.
        if (gemerkt()?.schluessel === m.schluessel) {
          if (status === 200) {
            if (JSON.stringify(werte) !== JSON.stringify(m.gesendet)) schreiben(MITGLIED, { ...m, gesendet: werte });
          } else if (status === 404 && daten?.error === "weg") {
            raus(m.name);
            geaendert = true;
          } else fehler = fehlerArt(status);
        }
      }
      if (gemerkt() || holen) geaendert = await listeHolen(vorher) || geaendert;
    } catch (f) {
      fehler = f.art === "bremse" ? "bremse" : artVon(f);
    }
    return { geaendert, fehler };
  });
}
