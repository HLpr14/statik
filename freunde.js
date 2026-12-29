// Baut aus den Antworten der Einrichtung bei jedem Start den Plan. Rein, ohne DOM.
import { PFADE, PLATZ, REGELN, CHECKLISTEN, HINWEISE, LEICHTER, BESCHREIBUNGEN, AUFWAERMEN } from "./inhalt.js";

const SKILLS = Object.keys(PFADE);
const schwer = skill => !!PFADE[skill]?.schwer;

/* Jeder Skill zweimal pro Woche, nie an zwei Tagen hintereinander (zyklisch). Kleinste Kosten, bei Gleichstand frühere Tage. */
export function verteile(skills, tage, fest = {}){
  const beine = n => n === "Lower" || n === "Beine";
  const lever = n => beine(n) ? 0 : n === "Pull" ? 1 : 2;
  const druecken = n => n === "Push" || n === "Upper" ? 0 : 1;
  const PREF = {
    "Front Lever": lever,
    "Planche": druecken,
    "Back Lever": lever,
    "Human Flag": druecken,
    "Handstand": druecken,
    "L-Sit": n => beine(n) ? 0 : 1,
    "Ellenbogenhebel": druecken
  };
  const days = [...tage].sort((a,b) => a.tag - b.tag), plan = {}, hints = [];
  for (const skill of Object.keys(PREF).filter(s => skills.includes(s))) {
    if (fest[skill]?.length) { plan[skill] = [...fest[skill]]; continue; }
    // Zwei schwere Skills möglichst nicht am selben Tag.
    const gegen = schwer(skill) ? skills.filter(s => s !== skill && schwer(s)).flatMap(s => plan[s] ?? fest[s] ?? []) : [];
    const cost = d => PREF[skill](d.name) + (gegen.includes(d.tag) ? 10 : 0);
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

export const voll = (skills, skill) =>
  skills.filter(s => schwer(s) === schwer(skill)).length >= PLATZ[schwer(skill) ? "schwer" : "leicht"];

// Fertige Skills bleiben nur, solange ihr Platz nicht neu vergeben wird.
export function neueSkills({ aktuell, fertig, weg, dazu }) {
  const liste = [...aktuell.filter(s => !weg.includes(s) && !fertig.includes(s)), ...dazu];
  for (const s of aktuell) if (fertig.includes(s) && !weg.includes(s) && !liste.includes(s) && !voll(liste, s)) liste.push(s);
  return SKILLS.filter(s => liste.includes(s));
}

const SPLITS = ["ul", "ppl", "gk", "own", "none"];
const TAGE = ["Mo", "Di", "Mi", "Do", "Fr", "Sa", "So"];
// Reihenfolge im Training, dazu die Minuten je Skill für die Zeitleiste.
const DAUER = {
  "Handstand": 3, "Ellenbogenhebel": 3, "Planche": 3, "Human Flag": 5, "Front Lever": 5, "Back Lever": 5, "L-Sit": 3,
};
const WARM_MINUTEN = 6;

const montag = datum => {
  const d = new Date(datum);
  d.setUTCDate(d.getUTCDate() - (d.getUTCDay() + 6) % 7);
  return d.toISOString().slice(0, 10);
};

function haltenNeu(skill, ab_minute) {
  const { name: stufe, uebung, figur } = PFADE[skill].stufen[0];
  return { art: "halten", name: uebung, skill, stufe, figur, ab_minute, saetze: 3 };
}

function woche({ tage, belegung }) {
  return TAGE.map((tag, i) => {
    const skills = Object.keys(DAUER).filter(s => belegung[s]?.includes(i));
    const danach = tage[i] ? { danach: tage[i] } : {};
    if (!skills.length) return { tag, ruhetag: true, ...danach };
    let minute = WARM_MINUTEN;
    const halten = skills.map(skill => {
      const schritt = haltenNeu(skill, minute);
      minute += DAUER[skill];
      return schritt;
    });
    return {
      tag, skill: skills.join(", "), minuten: minute, ...danach,
      schritte: [{ art: "aufwaermen", name: "Aufwärmen", ab_minute: 0, uebungen: [...AUFWAERMEN.alle], skills: SKILLS.filter(s => skills.includes(s)) }, ...halten],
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
    aufwaermen: AUFWAERMEN,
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
    && new Set(skills).size === skills.length && skills.every((s, i) => SKILLS.includes(s) && !voll(skills.slice(0, i), s)), "skills");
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

const haltenIn = tag => (tag.schritte ?? []).filter(s => s.art === "halten");

/* Ein Tag mit neuer Auswahl: abgewählte Skills raus, neue rein, Zeitleiste neu. Unverändert heißt dasselbe Objekt. */
function umbauen(tag, skills, dazu) {
  const alt = tag.schritte ?? [];
  const weg = alt.filter(s => s.skill && !skills.includes(s.skill));
  if (!weg.length && !dazu.length) return tag;
  const dauer = new Map(alt.map((s, i) => [s, (alt[i + 1]?.ab_minute ?? tag.minuten) - s.ab_minute || 0]));
  const namen = weg.filter(s => s.art === "halten").map(s => s.name);
  const schritte = alt.filter(s => !weg.includes(s)).map(s => {
    if (s.art !== "aufwaermen") return s;
    const neu = { ...s, uebungen: s.uebungen.filter(u => !namen.some(n => u.startsWith(n))), ...(s.skills && { skills: s.skills.filter(x => skills.includes(x)) }) };
    dauer.set(neu, dauer.get(s));
    return neu;
  });
  if (dazu.length) {
    let warm = schritte.find(s => s.art === "aufwaermen");
    if (!warm) {
      warm = { art: "aufwaermen", name: "Aufwärmen", ab_minute: 0, uebungen: [...AUFWAERMEN.alle] };
      schritte.unshift(warm);
      dauer.set(warm, WARM_MINUTEN);
    }
    warm.skills = [...(warm.skills ?? []), ...dazu];
    const ersetzt = alt.findIndex(s => s.art === "halten" && weg.includes(s));
    let i = ersetzt >= 0 ? alt.slice(0, ersetzt).filter(s => !weg.includes(s)).length
      : (schritte.findLastIndex(s => s.art === "halten") + 1 || schritte.indexOf(warm) + 1);
    for (const skill of dazu) {
      const neu = haltenNeu(skill, 0);
      dauer.set(neu, DAUER[skill]);
      schritte.splice(i++, 0, neu);
    }
  }
  let minute = 0;
  const neu = schritte.map(s => {
    const schritt = { ...s, ab_minute: minute };
    minute += dauer.get(s);
    return schritt;
  });
  return { ...tag, skill: haltenIn({ schritte: neu }).map(s => s.skill).join(", "), minuten: minute, schritte: neu };
}

/* Ein eigener plan.json kennt die Auswahl nicht: sie steht in den Trainings und wird hier der Reihe nach angewandt. */
export function mitAuswahl(plan, trainings) {
  const wahlen = trainings.flatMap(t => (Array.isArray(t?.auswahl) ? t.auswahl : []).flatMap(wahl => {
    const { ab, skills } = istObjekt(wahl) ? wahl : {};
    if (!istDatum(ab) || !Array.isArray(skills)) return [];
    const gewaehlt = [];
    for (const s of skills) if (SKILLS.includes(s) && !gewaehlt.includes(s) && !voll(gewaehlt, s)) gewaehlt.push(s);
    // Eine Auswahl ohne bekannten Skill würde jeden Tag zum Ruhetag machen.
    return gewaehlt.length ? [{ ab, datum: String(t.datum), skills: gewaehlt }] : [];
  })).sort((a, b) => a.ab.localeCompare(b.ab) || a.datum.localeCompare(b.datum));
  if (!wahlen.length) return plan;

  const uebungsTage = plan.tage.filter(t => !t.ruhetag)
    .map(t => ({ tag: TAGE.indexOf(t.tag), name: (t.danach ?? "").replace(/\s*\d+$/, "") }));
  let tage = plan.tage, vorschau = plan.vorschau?.tage ?? [];
  const frueher = [...(plan.frueher ?? [])], umgebaut = new WeakSet();
  // Leer gewordene Tage behalten intern Aufwärmen und Training, damit ein später gewählter Skill dorthin passt.
  const fertig = t => umgebaut.has(t) && !haltenIn(t).length
    ? { tag: t.tag, ruhetag: true, ...(t.danach && { danach: t.danach }) } : t;

  for (const { ab, skills } of wahlen) {
    const fest = {};
    for (const t of [...tage, ...vorschau]) for (const { skill } of haltenIn(t))
      if (skills.includes(skill)) fest[skill] = [...new Set([...(fest[skill] ?? []), TAGE.indexOf(t.tag)])];
    const belegung = verteile(skills, uebungsTage, fest).plan;
    const neue = Object.keys(DAUER).filter(s => skills.includes(s) && !fest[s]);
    const anwenden = t => {
      const neu = umbauen(t, skills, neue.filter(s => belegung[s].includes(TAGE.indexOf(t.tag))));
      if (neu !== t) umgebaut.add(neu);
      return neu;
    };
    const vorher = tage.map(fertig);
    tage = tage.map(anwenden);
    vorschau = vorschau.map(anwenden);
    // Am selben Tag zählt nur die Aufteilung, die vor der ersten Änderung galt.
    if (frueher.at(-1)?.bis !== ab && JSON.stringify(vorher) !== JSON.stringify(tage.map(fertig))) frueher.push({ bis: ab, tage: vorher });
  }

  const geuebt = new Set(tage.flatMap(haltenIn).map(s => s.skill));
  const { vorschau: davor, ...rest } = plan;
  return structuredClone({
    ...rest,
    tage: tage.map(fertig),
    ...(davor && vorschau.flatMap(haltenIn).some(s => !geuebt.has(s.skill)) && { vorschau: { ...davor, tage: vorschau.map(fertig) } }),
    frueher,
    pfade: { ...PFADE, ...plan.pfade },
    regeln: { einstieg: REGELN.einstieg, ...plan.regeln },
    checklisten: { ...CHECKLISTEN, ...plan.checklisten },
    hinweise: { ...HINWEISE, ...plan.hinweise },
    leichter: { ...LEICHTER, ...plan.leichter },
    beschreibungen: { ...BESCHREIBUNGEN, ...plan.beschreibungen },
    aufwaermen: { ...AUFWAERMEN, ...plan.aufwaermen },
  });
}
