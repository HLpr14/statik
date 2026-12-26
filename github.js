// Anmeldung bei GitHub (Device Flow) und Einrichten des Repos. Ohne DOM.
import { githubAnfrage, githubSetzen, githubZugang, istLokal, warteschlangeSenden, SpeicherFehler } from "./speicher.js";

// Leer heißt: der Knopf ist nirgends zu sehen.
export const SERVER = "https://statik-server.hlpr14.workers.dev", APP = "statik-training";
export const konfiguration = { SERVER, APP };
export const verfuegbar = () => !!(konfiguration.SERVER && konfiguration.APP);

const ANMELDUNG = "statik.github.anmeldung";
const ADRESSE = "https://github.com/login/device";
const REPO = "statik-trainings";

const gemerkt = () => {
  try {
    return JSON.parse(localStorage.getItem(ANMELDUNG));
  } catch {
    return null;
  }
};
const merken = a => {
  try {
    localStorage.setItem(ANMELDUNG, JSON.stringify(a));
  } catch {
    throw new SpeicherFehler("speicher", "Der Speicher ist voll.");
  }
};
let abbrueche = 0;
export const anmeldungAbbrechen = () => { abbrueche++; localStorage.removeItem(ANMELDUNG); };

async function server(pfad, daten) {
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
  try {
    return await antwort.json();
  } catch {
    throw new SpeicherFehler("fehler", "Unlesbare Antwort vom Server.");
  }
}

const sichtbar = a => ({ code: a.code, adresse: ADRESSE, bis: a.bis });

export async function anmeldungStarten() {
  const vorher = abbrueche;
  const r = await server("/code");
  // Während des Ladens abgebrochen: nichts mehr merken.
  if (abbrueche !== vorher) throw new SpeicherFehler("fehler", "Abgebrochen.");
  if (typeof r?.device_code !== "string" || typeof r.user_code !== "string" || !(r.expires_in > 0))
    throw new SpeicherFehler("fehler", "GitHub hat keinen Code geliefert.");
  const takt = r.interval > 0 ? r.interval : 5;
  const a = { device_code: r.device_code, code: r.user_code, takt, naechste: Date.now() + takt * 1000, bis: Date.now() + r.expires_in * 1000 };
  merken(a);
  return sichtbar(a);
}

export function anmeldungOffen() {
  const a = gemerkt();
  if (!a) return null;
  // Mit Token ist der Code eingelöst, dann läuft nichts mehr ab.
  if (!a.token && !(Date.now() < a.bis)) {
    anmeldungAbbrechen();
    return null;
  }
  return sichtbar(a);
}

export async function anmeldungPruefen() {
  if (!anmeldungOffen()) return "abgelaufen";
  const a = gemerkt();
  if (a.token) return "ok";
  // null: noch nicht gefragt, die Anzeige bleibt wie sie ist.
  if (Date.now() < a.naechste) return null;
  a.naechste = Date.now() + a.takt * 1000;
  try {
    merken(a);
    const r = await server("/token", { device_code: a.device_code });
    // Inzwischen abgebrochen oder neu gestartet: diese Antwort zählt nicht mehr.
    if (gemerkt()?.device_code !== a.device_code) return "abgelaufen";
    if (r.access_token !== undefined) {
      if (!/^ghu_[A-Za-z0-9_]+$/.test(r.access_token)) {
        anmeldungAbbrechen();
        return "fehler";
      }
      merken({ ...a, token: r.access_token });
      return "ok";
    }
    if (r.error === "authorization_pending") return "warten";
    if (r.error === "slow_down") {
      a.takt = Math.max(a.takt + 5, r.interval || 0);
      a.naechste = Date.now() + a.takt * 1000;
      merken(a);
      return "warten";
    }
    if (r.error === "expired_token" || r.error === "access_denied") {
      anmeldungAbbrechen();
      return r.error === "access_denied" ? "abgelehnt" : "abgelaufen";
    }
    return "fehler";
  } catch (f) {
    return f.art === "offline" ? "offline" : "fehler";
  }
}

async function einrichten() {
  const token = gemerkt()?.token ?? githubZugang()?.token;
  if (!token) return { art: "token" };
  const hole = (pfad, optionen) => githubAnfrage(token, pfad, optionen);
  try {
    const nutzer = await hole("/user");
    const login = nutzer.daten?.login;
    if (!nutzer.ok || typeof login !== "string" || !login) return { art: "fehler" };
    const liste = await hole("/user/installations?per_page=100");
    if (!liste.ok) return { art: "fehler" };
    const installation = liste.daten.installations?.find(i => i.app_slug === konfiguration.APP && i.account?.login === login);
    if (!installation) return { art: "installieren", adresse: "https://github.com/apps/" + encodeURIComponent(konfiguration.APP) + "/installations/new" };
    const freigeben = { art: "freigeben", adresse: "https://github.com/settings/installations/" + encodeURIComponent(installation.id) };
    const pfad = "/repos/" + encodeURIComponent(login) + "/" + REPO;
    let repo = await hole(pfad);
    if (repo.status === 404) {
      const neu = await hole("/user/repos", { method: "POST", body: JSON.stringify({ name: REPO, private: true, auto_init: true, description: "Trainings aus Statik" }) });
      if (neu.status === 422) return freigeben;
      if (!neu.ok) return { art: "fehler" };
      repo = await hole(pfad);
      if (repo.status === 404) return freigeben;
    }
    if (!repo.ok) return { art: "fehler" };
    if (repo.daten.private !== true) return { art: "oeffentlich" };
    // Inzwischen abgebrochen oder getrennt: nicht doch noch verbinden.
    if ((gemerkt()?.token ?? githubZugang()?.token) !== token) return { art: "token" };
    githubSetzen({ token, login });
    anmeldungAbbrechen();
    // Ein Fehler beim ersten Abgleich steht danach in der Standzeile, die Verbindung gilt.
    return { art: "ok", stand: istLokal() ? await warteschlangeSenden() : null };
  } catch (f) {
    // Sonst gälte die Anmeldung mit dem abgelehnten Token weiter als gelungen.
    if (f.art === "token") anmeldungAbbrechen();
    return { art: ["offline", "token", "speicher"].includes(f.art) ? f.art : "fehler" };
  }
}

// Rückkehr in die App und "Weiter" dürfen nicht zweimal gleichzeitig ein Repo anlegen.
let laeuft = null;
export function zugangEinrichten() {
  return laeuft ??= einrichten().finally(() => { laeuft = null; });
}
