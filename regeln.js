// Reine Rechenregeln: Daten sind "JJJJ-MM-TT" und werden in UTC gerechnet, alles kommt aus dem Plan.
const TAG = 864e5;
const WOCHENTAGE = ["Montag", "Dienstag", "Mittwoch", "Donnerstag", "Freitag", "Samstag", "Sonntag"];
const MONATE = ["Januar", "Februar", "März", "April", "Mai", "Juni", "Juli", "August", "September", "Oktober", "November", "Dezember"];

export const plusTage = (datum, n) => new Date(Date.parse(datum) + n * TAG).toISOString().slice(0, 10);
export const tageZwischen = (a, b) => (Date.parse(b) - Date.parse(a)) / TAG;
export const wochentag = datum => (new Date(Date.parse(datum)).getUTCDay() + 6) % 7;

export function startwert(plan, sekunden) {
  const { anteil_der_testzeit, hoechstens } = plan.regeln.startwert;
  return Math.max(1, Math.min(hoechstens, Math.round(anteil_der_testzeit * sekunden)));
}

const haltenSchritte = tag => (tag.schritte ?? []).filter(s => s.art === "halten");

export function skillStand(plan, trainings, skill, vor) {
  const { aktuell, stufen } = plan.pfade[skill];
  const stufe = stufen[aktuell];
  const grenze = stufe.aufstieg.sekunden;
  const { pause, schmerz: weh, steigern } = plan.regeln;
  const soll = [...plan.tage, ...(plan.vorschau?.tage ?? [])].flatMap(haltenSchritte).find(s => s.skill === skill)?.saetze
    ?? stufe.aufstieg.saetze;
  const gesenkt = ziel => Math.max(1, Math.round(ziel * pause.faktor));

  let ziel = null, verfehlt = 0, leichter = false, schmerzfrei = 0, schmerzFolge = 0;
  let pausiertBis = null, zuletzt = null, letzte = [], vorher = null;
  let nachPause = null, gesperrt = false;

  for (const t of trainings.filter(t => t.datum < vor).sort((a, b) => a.datum.localeCompare(b.datum))) {
    const desSkills = t.saetze.filter(s => s.skill === skill);
    if (!desSkills.length) continue;
    // Die Pause zählt ab dem letzten Training des Skills, egal auf welcher Stufe.
    const luecke = vorher ? tageZwischen(vorher, t.datum) : 0;
    if (desSkills.some(s => s.art !== "schmerz")) vorher = t.datum;
    const schmerz = desSkills.some(s => s.schmerz);
    // Gleich nach einer Schmerzpause wieder Schmerzen: erst abklären lassen.
    if (nachPause && t.datum >= nachPause) {
      if (schmerz && !(plan.pfade[skill].geklaert >= t.datum)) gesperrt = true;
      nachPause = null;
    }
    const passend = desSkills.filter(s => s.stufe === stufe.name);
    if (!passend.length && !schmerz) continue;

    const saetze = passend.filter(s => s.art === "satz");
    const test = passend.filter(s => s.art === "test" && !s.schmerz).sort((a, b) => b.sekunden - a.sekunden)[0];
    if (test) ziel = startwert(plan, test.sekunden);
    const gemacht = test ? [test, ...saetze] : saetze;
    const geschafft = gemacht.filter(s => s.sauber && s.sekunden >= (s.ziel ?? ziel));
    const alle = geschafft.length >= soll;
    const luecken = saetze.map(s => Math.max(0, (s.ziel ?? 0) - s.sekunden)).filter(Boolean);
    const fehlend = luecken.reduce((a, b) => a + b, 0);
    let wiederHoch = false, zielVorher = null;

    // shortcut: ab pause.neuer_test_ab_wochen verlangen die Regeln einen neuen Test, hier erst mal nur der Abzug.
    const pausentag = gemacht.length > 0 && !test && ziel !== null && luecke >= pause.ab_tagen;
    if (pausentag && (schmerz || !alle)) ziel = gesenkt(ziel);

    const warLeichter = leichter;
    if (schmerz) {
      schmerzFolge++;
      schmerzfrei = 0;
      // Schmerz auf einer höheren Stufe: die aktuelle ist schon die leichtere.
      if (desSkills.some(s => s.schmerz && stufen.findIndex(x => x.name === s.stufe) <= aktuell)) leichter = true;
      if (schmerzFolge >= weh.in_folge_bis_pause) {
        pausiertBis = nachPause = plusTage(t.datum, weh.pause_tage);
        schmerzFolge = 0;
      }
    } else {
      schmerzFolge = 0;
      if (leichter) {
        if (t.ende === "fertig" && ++schmerzfrei >= weh.wieder_hoch_nach_trainings) {
          leichter = false;
          wiederHoch = true;
          verfehlt = 0;
          zielVorher = ziel;
          if (ziel !== null) ziel = Math.max(1, Math.round(ziel * weh.wieder_hoch_faktor));
        }
      } else if (ziel !== null) {
        if (alle) {
          if (!pausentag) ziel = Math.min(ziel + steigern.alle_saetze_sauber, grenze);
          verfehlt = 0;
        } else if (geschafft.length < gemacht.length && ++verfehlt >= steigern.nicht_geschafft_in_folge) {
          ziel = Math.max(1, ziel + steigern.dann);
          verfehlt = 0;
        }
      }
    }

    // Sekunden der leichteren und der normalen Stufe sind nicht vergleichbar.
    if (gemacht.length || leichter !== warLeichter) {
      letzte = [];
      for (const s of saetze) if (!!s.leichter === leichter) letzte[s.nr - 1] = s.sekunden;
      if (test && !leichter) letzte[0] = test.sekunden;
      letzte = Array.from(letzte, s => s ?? null);
    }
    zuletzt = { datum: t.datum, fehlend, zusammen: luecken.length > 1, alle, schmerz, wiederHoch, zielVorher };
  }

  const tage = vorher ? tageZwischen(vorher, vor) : 0;
  const tagePause = tage >= pause.ab_tagen ? tage : null;
  return {
    stufe: stufe.name, nr: aktuell + 1, von: stufen.length, figur: stufe.figur, grenze,
    ziel: ziel !== null && tagePause !== null ? gesenkt(ziel) : ziel,
    letzte, leichter, tagePause, zielOhnePause: ziel,
    pausiertBis: gesperrt ? "9999-12-31" : pausiertBis && vor < pausiertBis ? pausiertBis : null,
    gesperrt, zuletzt,
  };
}

function planTag(plan, datum, heute) {
  const basis = plan.tage[wochentag(datum)];
  // shortcut: die Bedingung für die Vorschau-Tage wird noch nicht geprüft, vor ihrem ersten Tag bauen.
  const vorschau = !!plan.vorschau && heute < plan.vorschau.ab && datum >= plan.vorschau.ab;
  const tag = (vorschau && plan.vorschau.tage.find(t => t.tag === basis.tag)) || basis;
  return { tag, vorschau, frei: datum < plan.start || !!tag.ruhetag };
}

function ersterTag(plan, skill, heute) {
  let datum = heute > plan.start ? heute : plan.start;
  for (let i = 0; i < 400; i++, datum = plusTage(datum, 1)) {
    const { tag, frei } = planTag(plan, datum, heute);
    if (!frei && haltenSchritte(tag).some(s => s.skill === skill)) return datum;
  }
  return null;
}

const uebungenVon = e => e.uebungen ?? e.schritte.filter(s => s.art === "test").flatMap(s => s.uebungen);

function testSchritt(plan, u, quelle, abMinute) {
  return {
    art: "test", name: u.name, skill: u.skill, stufe: u.stufe, figur: u.figur,
    versuche: quelle.versuche ?? 2,
    hinweis: [quelle.hinweis, plan.hinweise?.[u.stufe]].filter(Boolean).join(" "),
    skala: plan.pfade[u.skill]?.stufen.find(s => s.name === u.stufe)?.aufstieg.sekunden ?? 60,
    ab_minute: abMinute,
  };
}

function haltenSchritt(plan, s, stand) {
  const { stufen } = plan.pfade[s.skill];
  let name = s.stufe === stand.stufe ? s.name : stand.stufe;
  let { figur } = stand;
  if (stand.leichter) {
    name = plan.leichter?.[stand.stufe] ?? stufen[stand.nr - 2]?.name ?? stand.stufe;
    figur = stufen.find(x => x.name === name)?.figur ?? figur;
  }
  return {
    art: "halten", name, skill: s.skill, stufe: stand.stufe, leichter: stand.leichter, figur,
    stufeNr: stand.nr, stufenVon: stand.von, saetze: s.saetze,
    ziel: stand.leichter ? stand.ziel ?? plan.regeln.schmerz.ziel_ohne_test : stand.ziel,
    ziel_von: s.ziel_von ?? null, ziel_bis: s.ziel_bis ?? null, grenze: stand.grenze,
    hinweis: stand.leichter ? null : plan.hinweise?.[stand.stufe] ?? null,
    letzte: stand.letzte, minuten: s.minuten ?? null, ab_minute: s.ab_minute,
  };
}

const datumsText = datum => Number(datum.slice(8)) + ". " + MONATE[datum.slice(5, 7) - 1];
const sekunden = n => n + (n === 1 ? " Sekunde" : " Sekunden");

export function zeile(skill, stand, heute) {
  if (stand.gesperrt) return `${skill} ist gesperrt, bis du die Schmerzen ärztlich oder in der Physiotherapie hast anschauen lassen.`;
  if (stand.pausiertBis) return `${skill} pausiert bis ${datumsText(stand.pausiertBis)}.`;
  const { zuletzt, ziel } = stand;
  if (!zuletzt) return null;
  if (zuletzt.schmerz) return `${skill}: letztes Mal Schmerzen. Heute eine Stufe leichter, nur schmerzfrei.`;
  if (stand.leichter) return `${skill}: heute noch eine Stufe leichter.`;
  if (ziel === null) return null;
  if (zuletzt.wiederHoch)
    return `Zwei Trainings schmerzfrei. Heute wieder ${stand.stufe}, ${ziel} statt ${sekunden(zuletzt.zielVorher)}.`;
  if (stand.tagePause !== null) return `${stand.tagePause} Tage Pause. Heute ${ziel} statt ${sekunden(stand.zielOhnePause)}.`;
  const wann = tageZwischen(zuletzt.datum, heute) <= 6 ? WOCHENTAGE[wochentag(zuletzt.datum)] : datumsText(zuletzt.datum);
  if (zuletzt.fehlend > 0)
    return `${skill}: Am ${wann} ${zuletzt.fehlend === 1 ? "fehlte" : "fehlten"} ${zuletzt.zusammen ? "zusammen " : ""}${sekunden(zuletzt.fehlend)}.`;
  return zuletzt.alle ? `${skill}: Am ${wann} alle Sätze geschafft. Heute ${sekunden(ziel)}.` : null;
}

export function tagesplan(plan, trainings, datum, heute) {
  const { tag, vorschau, frei } = planTag(plan, datum, heute);
  if (frei) return { datum, frei: true };
  const datei = trainings.find(t => t.datum === datum);
  const halten = haltenSchritte(tag).map(s => {
    const stand = skillStand(plan, trainings, s.skill, datum);
    // Künftige Tage zeigen nur eine Pause, die es heute schon gibt.
    if (datum > heute && stand.tagePause !== null && stand.tagePause - tageZwischen(heute, datum) < plan.regeln.pause.ab_tagen)
      stand.ziel = stand.zielOhnePause;
    const test = !stand.pausiertBis && !stand.leichter && stand.ziel === null && (datum < heute || (datum === heute && datei)
      ? datei?.art === "starttest"
      : datum === ersterTag(plan, s.skill, heute));
    const eintrag = test ? plan.starttest?.find(e => uebungenVon(e).find(u => u.skill)?.skill === s.skill) : null;
    return { s, stand, test, eintrag };
  });

  // Übungen, die mit dem Namen eines Halten-Schritts beginnen, folgen dessen Stufe und Pause.
  const angepasst = schritt => schritt.art !== "aufwaermen" ? schritt : { ...schritt, uebungen: schritt.uebungen.flatMap(u => {
    const h = halten.find(h => u.startsWith(h.s.name));
    if (h?.stand.pausiertBis) return [];
    return [h?.stand.leichter ? haltenSchritt(plan, h.s, h.stand).name + "," + u.slice(h.s.name.length) : u];
  }) };

  // Eigene Testliste: ersetzt die Halten-Schritte, aber nur, wenn sie die aktuelle Stufe auch misst.
  const liste = halten.find(h => h.eintrag?.schritte && uebungenVon(h.eintrag).some(u => u.stufe === h.stand.stufe));
  let schritte;
  if (liste) {
    schritte = [
      ...tag.schritte.filter(s => s.art === "aufwaermen").map(angepasst),
      ...liste.eintrag.schritte.filter(q => q.art === "test")
        .flatMap(q => q.uebungen
          // Was auf einer höheren Stufe zuletzt wehtat, wird nicht gleich wieder getestet.
          .filter(u => !(liste.stand.zuletzt?.schmerz && u.skill === liste.s.skill && u.stufe !== liste.stand.stufe))
          .map(u => testSchritt(plan, u, q, q.ab_minute ?? liste.s.ab_minute))),
    ];
  } else {
    schritte = tag.schritte.flatMap(s => {
      const h = halten.find(h => h.s === s);
      if (!h) return [angepasst(s)];
      if (h.stand.pausiertBis) return [];
      const schritt = haltenSchritt(plan, s, h.stand);
      if (!h.test) return [schritt];
      const { stufe, figur } = h.stand;
      const u = (h.eintrag && uebungenVon(h.eintrag).find(u => u.stufe === stufe))
        || { name: stufe, skill: s.skill, stufe, figur };
      // Für eine Stufe ohne eigenen Testeintrag gelten Hinweis und Versuche des allgemeinen Tests.
      const quelle = h.eintrag?.uebungen ? h.eintrag : plan.starttest?.find(e => e.uebungen) ?? {};
      return [testSchritt(plan, u, quelle, s.ab_minute), { ...schritt, ausTest: true, ziel: null }];
    });
  }

  const wichtig = halten.find(h => h.stand.pausiertBis || h.stand.zuletzt?.schmerz) ?? halten[0];
  return {
    datum, frei: false, vorschau,
    art: schritte.some(s => s.art === "test") ? "starttest" : "training",
    skill: tag.skill,
    minuten: liste ? null : tag.minuten ?? null,
    danach: tag.danach,
    normales_training: tag.normales_training,
    schritte,
    satz: datum === heute && wichtig && !halten.some(h => h.test) ? zeile(wichtig.s.skill, wichtig.stand, heute) : null,
    pausiertBis: halten.find(h => h.stand.pausiertBis)?.stand.pausiertBis ?? null,
  };
}

export function streak(plan, trainings, heute) {
  const { start, auftauen_nach_tagen: nach } = plan.regeln.streak;
  let zahl = start, eingefroren = false, geschafft = 0;
  for (let datum = plan.start; datum <= heute; datum = plusTage(datum, 1)) {
    const { tag, frei } = planTag(plan, datum, heute);
    const halten = frei ? [] : haltenSchritte(tag);
    const pausiert = halten.length > 0 && halten.every(s => skillStand(plan, trainings, s.skill, datum).pausiertBis);
    const ende = trainings.find(t => t.datum === datum)?.ende;
    let ok = frei || pausiert || ende === "fertig" || ende === "schmerz";
    // Heute ist noch offen, solange nicht vorzeitig beendet wurde.
    if (!ok && datum === heute && ende !== "vorzeitig") continue;
    if (!ok) {
      eingefroren = true;
      geschafft = 0;
    } else if (!eingefroren) zahl++;
    else if (++geschafft === nach) {
      zahl += nach;
      eingefroren = false;
      geschafft = 0;
    }
  }
  return { zahl, eingefroren, geschafft };
}
