// Reine Rechenregeln: Daten sind "JJJJ-MM-TT" und werden in UTC gerechnet, alles kommt aus dem Plan.
const TAG = 864e5;
const WOCHENTAGE = ["Montag", "Dienstag", "Mittwoch", "Donnerstag", "Freitag", "Samstag", "Sonntag"];
const MONATE = ["Januar", "Februar", "März", "April", "Mai", "Juni", "Juli", "August", "September", "Oktober", "November", "Dezember"];

export const plusTage = (datum, n) => new Date(Date.parse(datum) + n * TAG).toISOString().slice(0, 10);
export const tageZwischen = (a, b) => (Date.parse(b) - Date.parse(a)) / TAG;
export const wochentag = datum => (new Date(Date.parse(datum)).getUTCDay() + 6) % 7;

// Eine Stufe darf mit start_hoechstens ihren eigenen Deckel haben.
export function startwert(plan, sekunden, stufe) {
  const { anteil_der_testzeit, hoechstens } = plan.regeln.startwert;
  return Math.max(1, Math.min(stufe?.start_hoechstens ?? hoechstens, Math.round(anteil_der_testzeit * sekunden)));
}

const haltenSchritte = tag => (tag.schritte ?? []).filter(s => s.art === "halten");
const montag = datum => plusTage(datum, -wochentag(datum));
const halbeZeit = (plan, sekunden) => Math.ceil(plan.regeln.einstieg.anteil * sekunden);
// Eindeutiger Name für Schritte und Nachschlagen: Stufen verschiedener Skills können gleich heißen.
const uebungsName = stufe => stufe.uebung ?? stufe.name;

export function skillStand(plan, trainings, skill, vor) {
  const { aktuell, stufen } = plan.pfade[skill];
  const { pause, schmerz: weh, steigern, aufstieg } = plan.regeln;
  const imPlan = [...plan.tage, ...(plan.vorschau?.tage ?? []), ...(plan.frueher ?? []).flatMap(f => f.tage)].flatMap(haltenSchritte).find(s => s.skill === skill)?.saetze;
  const gesenkt = ziel => Math.max(1, Math.round(ziel * pause.faktor));

  // Die Stufe wird beim Durchlaufen hergeleitet, alles hier gilt nur für die jeweilige Stufe.
  let nr, stufe, grenze, soll, ziel, verfehlt, letzte, folge, gefilmt, nochmal, bereit;
  // kraft: leichtere Form, weil die Kraft fehlt (getrennt von „leichter“ nach Schmerzen).
  let kraft, nachtest, marke;
  const stelle = (i, start) => {
    nr = i;
    stufe = stufen[i];
    grenze = stufe.aufstieg.sekunden;
    soll = imPlan ?? stufe.aufstieg.saetze;
    ziel = start;
    verfehlt = folge = 0;
    letzte = [];
    gefilmt = nochmal = bereit = kraft = nachtest = marke = false;
  };
  stelle(aktuell, null);
  let leichter = false, schmerzfrei = 0, schmerzFolge = 0;
  let pausiertBis = null, zuletzt = null, vorher = null;
  let erreicht = false;
  let nachPause = null, gesperrt = false;
  let zuege = plan.kraft?.klimmzuege ?? 0, aufgestiegen = null;
  let einstieg = !!plan.pfade[skill].einstieg;
  const getestet = {}, wochen = {};
  // Am Anfang einer Stufe weniger Sätze; die laufende Woche zählt noch nicht mit.
  const amAnfang = datum => !!stufe.anfang && [...(wochen[stufe.name] ?? [])].filter(m => m !== montag(datum)).length < stufe.anfang.wochen;
  const wechselFaellig = () => !!stufe.wechseltest && bereit && !leichter && zuege >= (stufen[nr + 1].klimmzuege ?? 0);
  // Höchste Stufe mit halber Zielzeit; gleiche Figur wie davor heißt: deren Test zählt mit.
  const einstufen = (desSkills, klimmzuege) => {
    let hoechste = -1, wert, basis, offen = true;
    for (const [i, x] of stufen.entries()) {
      if (klimmzuege < (x.klimmzuege ?? 0)) break;
      if (!i || x.figur !== stufen[i - 1].figur) {
        const zeiten = desSkills.filter(s => s.stufe === x.name && s.art === "test" && !s.schmerz).map(s => s.sekunden);
        wert = zeiten.length ? Math.max(...zeiten) : null;
      }
      if (wert === null) break;
      getestet[x.name] = Math.min(startwert(plan, wert, x), x.aufstieg.sekunden);
      const reicht = wert >= halbeZeit(plan, x.aufstieg.sekunden);
      // Die erste Stufe wird auch ohne die halbe Zeit geübt, danach ist aber Schluss.
      if (offen && (!i || reicht)) [hoechste, basis] = [i, wert];
      offen &&= reicht;
    }
    return hoechste < 0 ? null : { i: hoechste, sekunden: basis };
  };
  const meldungen = trainings.filter(t => t.krank);
  const krankSeit = datum => vorher !== null && meldungen.some(t => t.datum > vorher && t.datum <= datum);
  const steigen = () => {
    const naechste = stufen[nr + 1];
    if (naechste && gefilmt && folge >= aufstieg.trainings_in_folge) bereit = true;
    if (!bereit || stufe.wechseltest || zuege < (naechste.klimmzuege ?? 0)) return;
    const von = stufe.name;
    stelle(nr + 1, getestet[naechste.name] ?? weh.ziel_ohne_test);
    aufgestiegen = von;
  };

  for (const t of trainings.filter(t => t.datum <= vor).sort((a, b) => a.datum.localeCompare(b.datum))) {
    // Nur saubere Zeit zählt; Kopien, die Eingabe bleibt unberührt.
    const desSkills = t.saetze.filter(s => s.skill === skill).map(s => {
      const bis = t.videos?.[s.uebung]?.sauber_bis;
      return bis != null && s.sekunden > bis ? { ...s, sekunden: bis } : s;
    });
    const zurueck = stufen.findIndex(s => s.name === t.stufen?.[skill]);
    const absteigen = () => {
      if (zurueck < 0 || zurueck >= nr) return;
      stelle(zurueck, stufen[zurueck].aufstieg.sekunden);
      aufgestiegen = null;
      erreicht = false;
      if (!zuletzt?.schmerz) zuletzt = null;
    };
    if (t.datum < vor) {
      zuege = Math.max(zuege, t.klimmzuege ?? 0);
      steigen();
    }
    // Am Tag selbst gilt „zurück“ nur, solange die höhere Stufe heute noch nicht trainiert wurde.
    if (t.datum < vor || !desSkills.some(s => s.stufe === stufe.name)) absteigen();
    if (t.datum === vor) break;
    if (!desSkills.length) continue;
    // Die Pause zählt ab dem letzten Training des Skills, egal auf welcher Stufe.
    const luecke = vorher ? tageZwischen(vorher, t.datum) : 0;
    const krank = krankSeit(t.datum);
    if (desSkills.some(s => s.art !== "schmerz")) vorher = t.datum;
    const schmerz = desSkills.some(s => s.schmerz);
    // Gleich nach einer Schmerzpause wieder Schmerzen: erst abklären lassen.
    if (nachPause && t.datum >= nachPause) {
      if (schmerz && !(plan.pfade[skill].geklaert >= t.datum)) gesperrt = true;
      nachPause = null;
    }
    for (const x of stufen) {
      const tests = desSkills.filter(s => s.stufe === x.name && s.art === "test" && !s.schmerz);
      if (tests.length) getestet[x.name] = startwert(plan, Math.max(...tests.map(s => s.sekunden)), x);
    }
    let eingestuft = false;
    if (einstieg) {
      const platz = einstufen(desSkills, Math.max(zuege, t.klimmzuege ?? 0));
      if (platz) {
        stelle(platz.i, getestet[stufen[platz.i].name]);
        einstieg = false;
        eingestuft = true;
        if (!platz.i && !schmerz && platz.sekunden < plan.regeln.einstieg.leichter_unter) {
          kraft = true;
          ziel = plan.regeln.einstieg.leichter_unter;
          grenze = plan.regeln.einstieg.leichter_bis;
        }
      }
    }
    const wechselTag = wechselFaellig();
    const versuche = wechselTag ? desSkills.filter(s => s.stufe === stufen[nr + 1].name && s.art === "test") : [];
    const nachtestTag = nachtest;
    // Testtage steuern weder Ziel noch Serie, dort entscheidet nur der Test.
    const testTag = eingestuft || wechselTag || nachtestTag;
    const anfang = amAnfang(t.datum);
    const noetig = anfang ? Math.min(soll, stufe.anfang.saetze) : soll;

    const passend = desSkills.filter(s => s.stufe === stufe.name);
    if (!passend.length && !schmerz && !versuche.length) continue;
    if (passend.some(s => s.art !== "schmerz")) (wochen[stufe.name] ??= new Set()).add(montag(t.datum));
    marke = false;

    const saetze = passend.filter(s => s.art === "satz");
    const test = passend.filter(s => s.art === "test" && !s.schmerz).sort((a, b) => b.sekunden - a.sekunden)[0];
    if (test && !kraft) ziel = getestet[stufe.name];
    const haken = passend.map(s => t.videos?.[s.uebung]?.haken).filter(Boolean);
    const formFehler = haken.some(h => h.includes(false));
    const gemacht = test ? [test, ...saetze] : saetze;
    const geschafft = gemacht.filter(s => s.sauber && s.sekunden >= (s.ziel ?? ziel));
    const alle = geschafft.length >= noetig;
    const luecken = saetze.map(s => Math.max(0, (s.ziel ?? 0) - s.sekunden)).filter(Boolean);
    const fehlend = luecken.reduce((a, b) => a + b, 0);
    let wiederHoch = false, zielVorher = null;

    // shortcut: ab pause.neuer_test_ab_wochen verlangen die Regeln einen neuen Test, hier erst mal nur der Abzug.
    const pausentag = !testTag && gemacht.length > 0 && !test && ziel !== null && (luecke >= pause.ab_tagen || krank);
    if (pausentag && (schmerz || !alle)) ziel = gesenkt(ziel);

    const warLeichter = leichter;
    if (schmerz) {
      schmerzFolge++;
      schmerzfrei = 0;
      // Schmerz auf einer höheren Stufe: die aktuelle ist schon die leichtere.
      if (desSkills.some(s => s.schmerz && stufen.findIndex(x => x.name === s.stufe) <= nr)) leichter = true;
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
      } else if (ziel !== null && !testTag) {
        if (alle) {
          if (!pausentag) ziel = Math.min(ziel + steigern.alle_saetze_sauber, grenze);
          verfehlt = 0;
        } else if (!formFehler && geschafft.length < gemacht.length && ++verfehlt >= steigern.nicht_geschafft_in_folge) {
          ziel = Math.max(1, ziel + steigern.dann);
          verfehlt = 0;
        }
      }
    }

    // Verlangt die Stufe weniger Sätze als der Tagesplan (freier Handstand: einen), reichen die.
    const grenzeErreicht = !schmerz && !warLeichter && !formFehler
      && gemacht.filter(s => s.sauber && s.sekunden >= grenze).length >= Math.min(noetig, stufe.aufstieg.saetze);
    if (grenzeErreicht && nr === stufen.length - 1) erreicht = true;
    if (schmerz) bereit = nachtest = false;
    if (testTag && !schmerz) {
      // Ergebnis folgt unten.
    } else if (kraft) {
      if (grenzeErreicht) nachtest = true;
    } else if (grenzeErreicht && !stufe.vorlaeufig && !anfang) {
      folge++;
      if (haken.length) gefilmt = true;
    } else if (schmerz || formFehler || gemacht.length && !(pausentag && alle)) {
      // Ein sauberes Training mit gesenktem Ziel unterbricht die Serie nicht.
      folge = 0;
      gefilmt = false;
    }
    if (gemacht.length) {
      nochmal = formFehler;
      aufgestiegen = null;
    }

    // Sekunden der leichteren und der normalen Stufe sind nicht vergleichbar.
    if (gemacht.length || leichter !== warLeichter) {
      letzte = [];
      for (const s of saetze) if (!!s.leichter === (leichter || kraft)) letzte[s.nr - 1] = s.sekunden;
      if (test && !leichter && !kraft) letzte[0] = test.sekunden;
      letzte = Array.from(letzte, s => s ?? null);
    }
    zuletzt = { datum: t.datum, fehlend, zusammen: luecken.length > 1, alle, schmerz, wiederHoch, zielVorher, formFehler };
    if (nachtestTag && !schmerz && test) {
      if (test.sekunden >= plan.regeln.einstieg.leichter_unter) {
        stelle(nr, getestet[stufe.name]);
        letzte = [test.sekunden];
      } else {
        ziel = plan.regeln.einstieg.leichter_bis;
        nachtest = false;
      }
    }
    // Mit Schmerzen ist „bereit“ schon gelöscht, die Marke bleibt dann stehen.
    if (versuche.length && !schmerz) {
      const beste = Math.max(...versuche.map(s => s.sekunden));
      if (beste >= stufe.wechseltest.ab) {
        const von = stufe.name;
        stelle(nr + 1, Math.min(startwert(plan, beste, stufen[nr + 1]), stufen[nr + 1].aufstieg.sekunden));
        aufgestiegen = von;
      } else {
        ziel = stufe.wechseltest.sonst;
        bereit = gefilmt = false;
        folge = verfehlt = 0;
        marke = true;
      }
    }
    steigen();
    absteigen();
  }

  const tage = vorher ? tageZwischen(vorher, vor) : 0;
  const tagePause = tage >= pause.ab_tagen ? tage : null;
  const krank = krankSeit(vor);
  const naechste = stufen[nr + 1];
  const wechsel = wechselFaellig();
  if (wechsel) ziel = stufe.wechseltest.sonst;
  const heutigesZiel = !wechsel && ziel !== null && (tagePause !== null || krank) ? gesenkt(ziel) : ziel;
  const filmen = !leichter && !kraft && (nochmal || !!naechste && !stufe.vorlaeufig && !bereit && !gefilmt
    && folge >= aufstieg.trainings_in_folge - 1 && heutigesZiel === grenze);
  return {
    stufe: stufe.name, nr: nr + 1, von: stufen.length, figur: stufe.figur, grenze,
    ziel: heutigesZiel,
    letzte, leichter: leichter || kraft, tagePause, zielOhnePause: ziel, krank, filmen, aufgestiegen,
    einstieg, zuege, kraft, nachtest, wechsel, marke: marke && !wechsel,
    ...(wechsel && { wechselStufe: naechste.name }),
    ...(amAnfang(vor) && { saetze: Math.min(soll, stufe.anfang.saetze) }),
    wartet: bereit && !wechsel ? { stufe: naechste.name, klimmzuege: naechste.klimmzuege } : null,
    pausiertBis: gesperrt ? "9999-12-31" : pausiertBis && vor < pausiertBis ? pausiertBis : null,
    gesperrt, zuletzt, geschafft: erreicht,
  };
}

// Nach Fieber gesperrt; Tage vor der Meldung werden nie nachträglich gesperrt.
function krankBis(plan, trainings, datum) {
  const bis = trainings.filter(t => t.krank?.fieber && t.datum <= datum)
    .map(t => plusTage(t.krank.fieber, plan.regeln.pause.nach_fieber_tage)).sort().at(-1);
  return bis > datum ? bis : null;
}

// „Bin krank“ gilt, bis „Bin gesund“ es ablöst: es zählt die letzte Meldung bis zu diesem Tag.
export const istKrank = (trainings, datum) => trainings.filter(t => t.krank && t.datum <= datum)
  .sort((a, b) => a.datum.localeCompare(b.datum)).at(-1)?.krank.offen === true;

function planTag(plan, trainings, datum, heute) {
  const basis = (plan.frueher?.find(f => datum < f.bis)?.tage ?? plan.tage)[wochentag(datum)];
  // shortcut: die Bedingung für die Vorschau-Tage wird noch nicht geprüft, vor ihrem ersten Tag bauen.
  const vorschau = !!plan.vorschau && heute < plan.vorschau.ab && datum >= plan.vorschau.ab;
  const tag = (vorschau && plan.vorschau.tage.find(t => t.tag === basis.tag)) || basis;
  const bis = krankBis(plan, trainings, datum);
  // Was an einem kranken Tag schon trainiert wurde, bleibt stehen.
  const krank = datum <= heute && istKrank(trainings, datum) && !trainings.some(t => t.datum === datum && t.saetze.length);
  return { tag, vorschau, frei: datum < plan.start || datum < plan.beginn || !!tag.ruhetag || !!bis || krank, krankBis: bis, krank };
}

function ersterTag(plan, trainings, skill, heute) {
  let datum = heute > plan.start ? heute : plan.start;
  for (let i = 0; i < 400; i++, datum = plusTage(datum, 1)) {
    const { tag, frei } = planTag(plan, trainings, datum, heute);
    if (!frei && haltenSchritte(tag).some(s => s.skill === skill)) return datum;
  }
  return null;
}

const uebungenVon = e => e.uebungen ?? e.schritte.filter(s => s.art === "test").flatMap(s => s.uebungen);

function testSchritt(plan, u, quelle, abMinute) {
  const stufe = plan.pfade[u.skill]?.stufen.find(s => s.name === u.stufe);
  return {
    art: "test", name: u.name, skill: u.skill, stufe: u.stufe, figur: u.figur,
    versuche: quelle.versuche ?? 2,
    hinweis: [quelle.hinweis, plan.hinweise?.[stufe?.uebung ?? u.stufe]].filter(Boolean).join(" "),
    skala: stufe?.aufstieg.sekunden ?? 60,
    ab_minute: abMinute,
    filmen: !!plan.checklisten?.[u.name],
  };
}

// Ein Test je Stufe von leicht nach schwer; ab der zweiten nur, wenn die davor gereicht hat.
function einstiegsTests(plan, s, stand) {
  const { stufen } = plan.pfade[s.skill];
  const schritte = [];
  for (const [i, x] of stufen.entries()) {
    if (stand.zuege < (x.klimmzuege ?? 0)) break;
    if (i && x.figur === stufen[i - 1].figur) continue;
    const u = { name: x.name === s.stufe ? s.name : uebungsName(x), skill: s.skill, stufe: x.name, figur: x.figur };
    // Zählt der Test für mehrere Stufen, reicht ein Versuch erst, wenn er auch für die höchste reicht.
    const hoechste = stufen.slice(i).findLast((y, k, rest) => rest.slice(0, k + 1).every(z => z.figur === x.figur));
    schritte.push({ ...testSchritt(plan, u, plan.regeln.einstieg, s.ab_minute), ...(i && { bedingt: true }),
      ...(hoechste !== x && { ab: halbeZeit(plan, hoechste.aufstieg.sekunden) }) });
  }
  return schritte;
}

export const testReicht = (plan, schritt, sekunden) => sekunden >= (schritt.ab ?? halbeZeit(plan, schritt.skala));

export function ueberspringen(plan, schritte, i, saetze) {
  const { bedingt, skill } = schritte[i];
  return !!bedingt && schritte.slice(0, i).some(q => q.art === "test" && q.skill === skill
    && !saetze.some(x => x.art === "test" && x.skill === skill && x.stufe === q.stufe && !x.schmerz && testReicht(plan, q, x.sekunden)));
}

// Zwischentest vor den Sätzen: Wechsel zur nächsten Stufe oder neuer Test nach der Kraftform.
function zwischenTest(plan, s, stand) {
  const { stufen } = plan.pfade[s.skill];
  const x = stufen[stand.wechsel ? stand.nr : stand.nr - 1];
  const { versuche, ab } = stand.wechsel ? stufen[stand.nr - 1].wechseltest
    : { versuche: plan.regeln.einstieg.versuche, ab: plan.regeln.einstieg.leichter_unter };
  const u = { name: x.name === s.stufe ? s.name : uebungsName(x), skill: s.skill, stufe: x.name, figur: x.figur };
  return { ...testSchritt(plan, u, { versuche }, s.ab_minute), ab, ...(stand.wechsel ? { wechsel: true } : { nachtest: true }) };
}

function haltenSchritt(plan, s, stand) {
  const { stufen } = plan.pfade[s.skill];
  const uebung = uebungsName(stufen[stand.nr - 1]);
  let name = s.stufe === stand.stufe ? s.name : uebung;
  let { figur } = stand;
  if (stand.leichter) {
    name = plan.leichter?.[uebung] ?? (stufen[stand.nr - 2] ? uebungsName(stufen[stand.nr - 2]) : uebung);
    figur = stufen.find(x => uebungsName(x) === name)?.figur ?? figur;
  }
  const filmen = stand.filmen && !!plan.checklisten?.[name];
  return {
    art: "halten", name, filmen, skill: s.skill, stufe: stand.stufe, leichter: stand.leichter, figur,
    stufeNr: stand.nr, stufenVon: stand.von, saetze: stand.saetze ?? s.saetze,
    ziel: stand.leichter ? stand.ziel ?? plan.regeln.schmerz.ziel_ohne_test : stand.ziel,
    ziel_von: s.ziel_von ?? null, ziel_bis: s.ziel_bis ?? null, grenze: stand.grenze,
    hinweis: stand.leichter ? null
      : [filmen && FILMEN, plan.hinweise?.[uebung]].filter(Boolean).join(" ") || null,
    letzte: stand.letzte, minuten: s.minuten ?? null, ab_minute: s.ab_minute,
  };
}

const FILMEN = "Bitte einen Satz filmen.";
const klimmzugText = w => `Für ${w.stufe} fehlen noch ${w.klimmzuege} saubere Klimmzüge.`;
const datumsText = datum => Number(datum.slice(8)) + ". " + MONATE[datum.slice(5, 7) - 1];
const sekunden = n => n + (n === 1 ? " Sekunde" : " Sekunden");

export function zeile(skill, stand, heute) {
  if (stand.gesperrt) return `${skill} ist gesperrt, bis du die Schmerzen ärztlich oder in der Physiotherapie hast anschauen lassen.`;
  if (stand.pausiertBis) return `${skill} pausiert bis ${datumsText(stand.pausiertBis)}.`;
  const { zuletzt, ziel } = stand;
  if (stand.wechsel) return `Heute zuerst der Test für ${stand.wechselStufe}.`;
  if (stand.nachtest) return `Heute zuerst wieder ${stand.stufe} testen.`;
  if (!zuletzt) return null;
  if (zuletzt.schmerz) return `${skill}: letztes Mal Schmerzen. Heute eine Stufe leichter, nur schmerzfrei.`;
  if (stand.leichter) return `${skill}: heute noch eine Stufe leichter.`;
  if (ziel === null) return null;
  if (stand.aufgestiegen) return `${stand.aufgestiegen} geschafft. Heute ${stand.stufe}, ${sekunden(ziel)}.`;
  if (zuletzt.wiederHoch)
    return `Zwei Trainings schmerzfrei. Heute wieder ${stand.stufe}, ${ziel} statt ${sekunden(zuletzt.zielVorher)}.`;
  if (stand.marke) return `Marke 2 bis 3 cm nach vorn. Heute ${sekunden(ziel)}.`;
  if (stand.tagePause !== null) return `${stand.tagePause} Tage Pause. Heute ${ziel} statt ${sekunden(stand.zielOhnePause)}.`;
  if (stand.krank) return `Nach der Krankheit heute ${ziel} statt ${sekunden(stand.zielOhnePause)}.`;
  const wann = tageZwischen(zuletzt.datum, heute) <= 6 ? WOCHENTAGE[wochentag(zuletzt.datum)] : datumsText(zuletzt.datum);
  if (zuletzt.formFehler) return `${skill}: Im Video vom ${wann} fehlte ein Haken. Heute ${sekunden(ziel)}.`;
  if (stand.wartet) return `${skill}: Grenze geschafft. ${klimmzugText(stand.wartet)}`;
  if (zuletzt.fehlend > 0)
    return `${skill}: Am ${wann} ${zuletzt.fehlend === 1 ? "fehlte" : "fehlten"} ${zuletzt.zusammen ? "zusammen " : ""}${sekunden(zuletzt.fehlend)}.`;
  return zuletzt.alle ? `${skill}: Am ${wann} alle Sätze geschafft. Heute ${sekunden(ziel)}.` : null;
}

export function ausblick(stand) {
  if (stand.pausiertBis) return null;
  if (stand.nachtest) return `Nächstes Mal wieder ${stand.stufe} testen.`;
  if (stand.leichter) return null;
  if (stand.geschafft) return "Ziel erreicht. Unter Pfade kannst du einen neuen Skill wählen.";
  if (stand.wechsel) return `Nächstes Mal zuerst der Test für ${stand.wechselStufe}.`;
  if (stand.aufgestiegen) return `Nächstes Mal ${stand.stufe}.`;
  if (stand.wartet) return klimmzugText(stand.wartet);
  return stand.filmen ? "Nächstes Mal filmen." : null;
}

export function tagesplan(plan, trainings, datum, heute) {
  const { tag, vorschau, frei, krankBis, krank } = planTag(plan, trainings, datum, heute);
  if (frei) return { datum, frei: true, ...(krankBis && { krankBis }), ...(krank && { krank }) };
  // Eine Datei nur mit Meldung oder Antworten ist noch kein Training.
  const datei = trainings.find(t => t.datum === datum && (t.saetze.length || t.ende));
  const halten = haltenSchritte(tag).map(s => {
    const stand = skillStand(plan, trainings, s.skill, datum);
    // Künftige Tage zeigen nur eine Pause, die es heute schon gibt.
    if (datum > heute && !stand.krank && stand.tagePause !== null && stand.tagePause - tageZwischen(heute, datum) < plan.regeln.pause.ab_tagen)
      stand.ziel = stand.zielOhnePause;
    const test = !stand.pausiertBis && !stand.leichter && stand.ziel === null && (datum < heute || (datum === heute && datei)
      ? datei?.art === "starttest"
      : datum === ersterTag(plan, trainings, s.skill, heute));
    const eintrag = test && !stand.einstieg ? plan.starttest?.find(e => uebungenVon(e).find(u => u.skill)?.skill === s.skill) : null;
    return { s, stand, test, eintrag };
  });

  // Die Dehnübungen eines Skills wachsen mit seiner Stufe.
  const dehnen = skill => {
    const stand = halten.find(h => h.s.skill === skill)?.stand;
    if (!stand || stand.pausiertBis) return [];
    return plan.aufwaermen[skill]?.[stand.leichter ? 0 : Math.ceil(stand.nr / stand.von * 3) - 1] ?? [];
  };
  // Übungen, die mit dem Namen eines Halten-Schritts beginnen, folgen dessen Stufe und Pause.
  const angepasst = schritt => schritt.art !== "aufwaermen" ? schritt : { ...schritt, uebungen: [...new Set([...schritt.uebungen.flatMap(u => {
    const h = halten.find(h => u.startsWith(h.s.name));
    if (h?.stand.pausiertBis) return [];
    return [h?.stand.leichter ? haltenSchritt(plan, h.s, h.stand).name + "," + u.slice(h.s.name.length) : u];
  }), ...(schritt.skills ?? []).flatMap(dehnen)])] };

  // Eigene Testliste: ersetzt die Halten-Schritte, aber nur, wenn sie die aktuelle Stufe auch misst.
  const liste = halten.find(h => h.eintrag?.schritte && uebungenVon(h.eintrag).some(u => u.stufe === h.stand.stufe));
  let schritte;
  // Wechsel- und Nachtest kommen ausgeruht: direkt nach dem Aufwärmen, vor allem anderen.
  const zwischen = [];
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
      if (h.test && h.stand.einstieg) return einstiegsTests(plan, s, h.stand);
      if (h.stand.wechsel || h.stand.nachtest) zwischen.push(zwischenTest(plan, s, h.stand));
      if (!h.test) return [schritt];
      const { stufe, figur } = h.stand;
      const u = (h.eintrag && uebungenVon(h.eintrag).find(u => u.stufe === stufe))
        || { name: uebungsName(plan.pfade[s.skill].stufen[h.stand.nr - 1]), skill: s.skill, stufe, figur };
      // Für eine Stufe ohne eigenen Testeintrag gelten Hinweis und Versuche des allgemeinen Tests.
      const quelle = h.eintrag?.uebungen ? h.eintrag : plan.starttest?.find(e => e.uebungen) ?? {};
      return [testSchritt(plan, u, quelle, s.ab_minute), { ...schritt, ausTest: true, ziel: null, filmen: false }];
    });
  }

  if (zwischen.length) {
    const i = schritte.findIndex(s => s.art !== "aufwaermen");
    const ab = haltenSchritte(tag)[0].ab_minute;
    schritte.splice(i < 0 ? schritte.length : i, 0, ...zwischen.map(s => ({ ...s, ab_minute: ab })));
  }

  const wichtig = halten.find(h => h.stand.pausiertBis || h.stand.zuletzt?.schmerz)
    ?? (plan.regeln.einstieg && halten.find(({ stand }) => stand.marke || stand.aufgestiegen || stand.wechsel || stand.nachtest))
    ?? halten[0];
  const satz = datum === heute && wichtig && !halten.some(h => h.test)
    ? [zeile(wichtig.s.skill, wichtig.stand, heute), schritte.some(s => s.art === "halten" && s.filmen) && FILMEN]
      .filter(Boolean).join(" ") || null
    : null;
  return {
    datum, frei: false, vorschau,
    art: schritte.some(s => s.art === "test" && !s.wechsel && !s.nachtest) ? "starttest" : "training",
    skill: tag.skill,
    minuten: liste ? null : tag.minuten ?? null,
    danach: tag.danach,
    normales_training: tag.normales_training,
    schritte,
    satz,
    pausiertBis: halten.find(h => h.stand.pausiertBis)?.stand.pausiertBis ?? null,
  };
}

// Filmbare Schritte der letzten 7 Tage, für die noch keine Antwort da ist.
export function offeneVideos(plan, trainings, heute) {
  const ab = plusTage(heute, -7);
  return trainings.filter(t => t.datum >= ab && t.datum < heute)
    .sort((a, b) => a.datum.localeCompare(b.datum))
    .flatMap(t => (tagesplan(plan, trainings, t.datum, heute).schritte ?? [])
      .filter(s => s.filmen && !t.videos?.[s.name] && t.saetze.some(x => x.uebung === s.name && !x.schmerz))
      .map(s => ({ datum: t.datum, uebung: s.name })));
}

export function klimmzugFrage(plan, trainings, heute) {
  const frage = plan.regeln.klimmzug_frage;
  if (!frage || WOCHENTAGE[wochentag(heute)].slice(0, 2) !== frage.tag) return null;
  const geuebt = plan.tage.flatMap(haltenSchritte).map(s => s.skill);
  const skill = Object.keys(plan.pfade).find(k => geuebt.includes(k) && plan.pfade[k].stufen.some(s => s.klimmzuege));
  if (!skill) return null;
  const { stufen } = plan.pfade[skill];
  const i = stufen.findIndex(s => s.klimmzuege);
  const { name: stufe, klimmzuege: noetig } = stufen[i];
  const frueher = trainings.filter(t => t.datum < heute).sort((a, b) => a.datum.localeCompare(b.datum));
  const werte = frueher.map(t => t.klimmzuege).filter(n => n != null);
  const stand = skillStand(plan, trainings, skill, heute);
  if (stand.nr > i || plan.kraft?.klimmzuege >= noetig || werte.some(n => n >= noetig)) return null;
  const wochen = new Set(frueher.filter(t => t.saetze.some(s => s.skill === skill && s.art !== "schmerz"))
    .map(t => plusTage(t.datum, -wochentag(t.datum))));
  if (wochen.size < frage.nach_gezaehlten_wochen && !stand.wartet) return null;
  return { letzte: werte.at(-1) ?? null, stufe, noetig, verbessert: frage.verbessert_ab };
}

export function streak(plan, trainings, heute) {
  const { start, auftauen_nach_tagen: nach } = plan.regeln.streak;
  let zahl = start, eingefroren = false, geschafft = 0;
  for (let datum = plan.beginn ?? plan.start; datum <= heute; datum = plusTage(datum, 1)) {
    const { tag, frei } = planTag(plan, trainings, datum, heute);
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
