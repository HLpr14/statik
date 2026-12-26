const REPO = "https://api.github.com/repos/HLpr14/statik-daten";
const TOKEN = "statik.token";
const PLAN = "statik.plan";
const SCHLANGE = "statik.warteschlange";
const ZWISCHEN = "statik.trainings";
const DATUM = /^\d{4}-\d{2}-\d{2}$/;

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
  const sieger = neuer(alt, neu);
  const alles = { ...(sieger === alt ? neu : alt), ...sieger, saetze: [...saetze.values()] };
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
  return nacheinander(senden);
}

export function trainingSpeichern(training) {
  const { datum } = training;
  if (typeof datum !== "string" || !DATUM.test(datum) || !Array.isArray(training.saetze))
    return Promise.reject(new SpeicherFehler("daten", "Training mit falschem Datum oder ohne Sätze."));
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
  return { plan: lesen(PLAN, null), trainings: mitSchlange(lesen(ZWISCHEN, {})) };
}
