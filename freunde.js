// Baut aus den Antworten der Einrichtung bei jedem Start den Plan. Rein, ohne DOM.
import { PFADE, REGELN, CHECKLISTEN, HINWEISE, LEICHTER, BESCHREIBUNGEN, AUFWAERMEN } from "./inhalt.js";

export /* Jeder Skill zweimal pro Woche, nie an zwei Tagen hintereinander (zyklisch). Kleinste Kosten, bei Gleichstand frühere Tage. */
function verteile(skills, tage){
  const PREF = {
    "Front Lever": n => n === "Lower" || n === "Beine" ? 0 : n === "Pull" ? 1 : 2,
    "Planche": n => n === "Push" || n === "Upper" ? 0 : 1,
    "Handstand": n => n === "Upper" || n === "Push" ? 0 : 1
  };
  const days = [...tage].sort((a,b) => a.tag - b.tag), plan = {}, hints = [];
  for (const skill of Object.keys(PREF).filter(s => skills.includes(s))) {
    const gegen = skill === "Front Lever" ? plan.Planche : skill === "Planche" ? plan["Front Lever"] : null;
    const cost = d => PREF[skill](d.name) + (gegen?.includes(d.tag) ? 10 : 0);
    let best = null, min = Infinity;
    days.forEach((a,i) => days.slice(i + 1).forEach(b => {
      const gap = b.tag - a.tag, c = cost(a) + cost(b);
      if (gap !== 1 && gap !== 6 && c < min) { min = c; best = [a.tag, b.tag]; }
    }));
    if (!best && days.length) {
      best = [days.reduce((a,b) => cost(b) < cost(a) ? b : a).tag];
      hints.push("Deine Tage liegen direkt hintereinander, deshalb kommt " + skill + " nur einmal pro Woche.");
    }
    plan[skill] = best || [];
  }
  return {plan, hints};
}

const SKILLS = Object.keys(PFADE);
const SPLITS = ["ul", "ppl", "gk", "own", "none"];
const TAGE = ["Mo", "Di", "Mi", "Do", "Fr", "Sa", "So"];
// Reihenfolge im Training, dazu die Minuten je Skill für die Zeitleiste.
const DAUER = { "Handstand": 3, "Planche": 3, "Front Lever": 5 };
const WARM_MINUTEN = 6;

const montag = datum => {
  const d = new Date(datum);
  d.setUTCDate(d.getUTCDate() - (d.getUTCDay() + 6) % 7);
  return d.toISOString().slice(0, 10);
};

function woche({ tage, belegung }) {
  return TAGE.map((tag, i) => {
    const skills = Object.keys(DAUER).filter(s => belegung[s]?.includes(i));
    const danach = tage[i] ? { danach: tage[i] } : {};
    if (!skills.length) return { tag, ruhetag: true, ...danach };
    let minute = WARM_MINUTEN;
    const halten = skills.map(skill => {
      const { name: stufe, uebung, figur } = PFADE[skill].stufen[0];
      const schritt = {
        art: "halten", name: uebung, skill, stufe, figur,
        ab_minute: minute, saetze: 3,
      };
      minute += DAUER[skill];
      return schritt;
    });
    const uebungen = [...new Set([...AUFWAERMEN.alle, ...SKILLS.filter(s => skills.includes(s)).flatMap(s => AUFWAERMEN[s])])];
    return {
      tag, skill: skills.join(", "), minuten: minute, ...danach,
      schritte: [{ art: "aufwaermen", name: "Aufwärmen", ab_minute: 0, uebungen }, ...halten],
    };
  });
}

export function bauePlan(einrichtung) {
  const { beginn, stand, frueher = [] } = einrichtung;
  return structuredClone({
    version: 1,
    stand: beginn,
    start: montag(beginn),
    beginn,
    tage: woche(einrichtung),
    frueher: frueher.map(f => ({ bis: f.bis, tage: woche(f) })),
    kraft: { klimmzuege: stand.klimmzuege ?? 0 },
    pfade: PFADE,
    regeln: REGELN,
    checklisten: CHECKLISTEN,
    hinweise: HINWEISE,
    leichter: LEICHTER,
    beschreibungen: BESCHREIBUNGEN,
  });
}

const muss = (ok, was) => {
  if (!ok) throw new Error("Einrichtung ungültig: " + was);
};
const istObjekt = x => x !== null && typeof x === "object" && !Array.isArray(x);
const istDatum = x => typeof x === "string" && /^\d{4}-\d\d-\d\d$/.test(x)
  && !Number.isNaN(Date.parse(x)) && new Date(x).toISOString().slice(0, 10) === x;

function aufteilung(x, skills) {
  muss(istObjekt(x.tage), "tage");
  const tage = {};
  for (const [k, name] of Object.entries(x.tage)) {
    muss(/^[0-6]$/.test(k) && typeof name === "string" && name.length <= 14, "tage");
    tage[k] = name;
  }
  muss(istObjekt(x.belegung), "belegung");
  const belegung = {};
  for (const [skill, liste] of Object.entries(x.belegung)) {
    muss(skills.includes(skill) && Array.isArray(liste) && liste.length <= 7 && new Set(liste).size === liste.length, "belegung");
    muss(liste.every(n => Number.isInteger(n) && Object.hasOwn(tage, n)), "belegung");
    belegung[skill] = [...liste];
  }
  return { tage, belegung };
}

export function pruefeEinrichtung(x) {
  muss(istObjekt(x) && x.version === 1, "version");
  // Die Streak zählt ab hier jeden Tag, ein uralter Beginn aus einer Datei würde die App lahmlegen.
  muss(istDatum(x.beginn) && x.beginn >= "2026-01-01", "beginn");
  const { skills, stand, split, frueher } = x;
  muss(Array.isArray(skills) && skills.length >= 1 && skills.length <= 3
    && new Set(skills).size === skills.length && skills.every(s => SKILLS.includes(s)), "skills");
  muss(istObjekt(stand), "stand");
  const zahlen = {};
  for (const k of ["klimmzuege", "liegestuetze", "dips"]) {
    const n = stand[k];
    muss(n === null || Number.isInteger(n) && n >= 0 && n <= 60, "stand." + k);
    zahlen[k] = n;
  }
  muss(SPLITS.includes(split), "split");
  const sauber = { version: 1, beginn: x.beginn, skills: [...skills], stand: zahlen, split, ...aufteilung(x, skills) };
  if (frueher !== undefined) {
    muss(Array.isArray(frueher) && frueher.length <= 200, "frueher");
    // Alte Aufteilungen dürfen Skills enthalten, die inzwischen abgewählt sind.
    sauber.frueher = frueher.map(f => {
      muss(istObjekt(f) && istDatum(f.bis), "frueher");
      return { bis: f.bis, ...aufteilung(f, SKILLS) };
    }).sort((a, b) => a.bis.localeCompare(b.bis));
  }
  return sauber;
}

export function aendern(einrichtung, neu, heute) {
  const { tage, belegung, frueher = [] } = einrichtung;
  const ergebnis = { ...einrichtung, ...neu, beginn: einrichtung.beginn, frueher };
  const gleich = JSON.stringify([tage, belegung]) === JSON.stringify([ergebnis.tage, ergebnis.belegung]);
  // Am selben Tag zählt nur die Aufteilung, die vor der ersten Änderung galt.
  if (!gleich && frueher.at(-1)?.bis !== heute) ergebnis.frueher = [...frueher, { bis: heute, tage, belegung }].slice(-200);
  return pruefeEinrichtung(ergebnis);
}
