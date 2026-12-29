// Oberfläche von Statik: Plan und Trainings kommen zur Laufzeit, die Regeln aus regeln.js.
import { tokenSetzen, tokenLoeschen, verbindungPruefen, planLaden, trainingsLaden, trainingSpeichern, warteschlangeSenden, zwischenstand, istLokal, hatSchluessel, einrichtungLesen, einrichtungSpeichern, einrichtungKaputt, sicherungErstellen, sicherungEinlesen, HOECHSTENS, githubVerbunden, githubTrennen, githubLaden } from "./speicher.js";
import { verfuegbar, anmeldungStarten, anmeldungOffen, anmeldungPruefen, anmeldungAbbrechen, zugangEinrichten } from "./github.js";
import { aendern, verteile, voll as belegtVoll, neueSkills, mitAuswahl } from "./freunde.js";
import { einrichtungsAblauf, standZaehler } from "./einrichtung.js";
import { plusTage, tageZwischen, wochentag, startwert, skillStand, tagesplan, streak, zeile, offeneVideos, ausblick, klimmzugFrage, ueberspringen, testReicht, istKrank } from "./regeln.js";
import * as BL from "./liste.js";
import { PFADE, PLATZ, NEUES } from "./inhalt.js";

const SITZUNG = "statik.sitzung", STUNDEN = 4 * 36e5;
/* gesetzt, solange der Schlüssel noch nie geprüft wurde */
const UNGEPRUEFT = "statik.ungeprueft";
let plan, trainings, heute, DAY, STEPS = [], T = null;
/* der geladene Plan; "plan" ist er samt gewählter Skills, umgebaut wird immer von hier aus */
let basis = null;
const ableiten = () => { plan = basis && mitAuswahl(basis, trainings); };
const EXIT = () => plan.regeln.abzug_sekunden; /* Sekunden von "raus aus der Übung" bis zum Tippen */
const PAUSE = () => plan.regeln.satzpause_sekunden;
const jetzt = () => new Date().toISOString();
const ortsdatum = () => { const d = new Date(); return [d.getFullYear(), d.getMonth() + 1, d.getDate()].map(n => String(n).padStart(2, "0")).join("-"); };
const MONTHS = ["Januar","Februar","März","April","Mai","Juni","Juli","August","September","Oktober","November","Dezember"];
const DAYS = ["Mo","Di","Mi","Do","Fr","Sa","So"], LONG = ["Montag","Dienstag","Mittwoch","Donnerstag","Freitag","Samstag","Sonntag"];
const datumText = iso => +iso.slice(8) + ". " + MONTHS[+iso.slice(5,7) - 1];
const langText = iso => LONG[wochentag(iso)] + ", " + datumText(iso);
const dateOf = (w,d) => new Date(Date.parse(plan.start) + (w * 7 + d) * 864e5);
const isoOf = (w,d) => plusTage(plan.start, w * 7 + d);
const isoWeek = date => { const t = new Date(date); t.setUTCDate(t.getUTCDate() + 3 - (t.getUTCDay() + 6) % 7); return 1 + Math.floor((t - Date.UTC(t.getUTCFullYear(),0,1)) / 6048e5); };
const range = w => { const a = dateOf(w,0), b = dateOf(w,6); return a.getUTCDate() + "." + (a.getUTCMonth() === b.getUTCMonth() ? "" : " " + MONTHS[a.getUTCMonth()]) + " bis " + b.getUTCDate() + ". " + MONTHS[b.getUTCMonth()]; };
const weekNow = () => Math.floor(tageZwischen(plan.start, heute) / 7);
const weeks = () => Math.max(8, weekNow() + 1);
const clampWeek = w => Math.max(0, Math.min(weeks() - 1, w));
const trainingAm = datum => trainings.find(t => t.datum === datum);
const merkeTraining = t => { trainings = [...trainings.filter(x => x.datum !== t.datum), t].sort((a,b) => a.datum < b.datum ? -1 : 1); };

/* Schritte */
const warmStep = s => s.art === "aufwaermen";
const testStep = s => s.art === "test";
const art = s => testStep(s) ? "test" : "satz";
const anzahl = s => testStep(s) ? s.versuche : s.saetze;
/* nach der Videoprüfung zählt nur die saubere Zeit */
const bester = (s, t) => (t?.saetze || []).filter(x => x.art === "test" && x.skill === s.skill && x.stufe === s.stufe)
  .map(x => ({...x, sekunden:Math.min(x.sekunden, t.videos?.[x.uebung]?.sauber_bis ?? Infinity)})).reduce((a,b) => a && a.sekunden >= b.sekunden ? a : b, null);
function eintraege(s, t = T){
  const r = [];
  for (const x of t?.saetze || []) if (x.uebung === s.name && x.art === art(s)) r[x.nr - 1] = x;
  if (s.ausTest && !r[0]) { const b = bester(s, t); if (b) r[0] = {...b, vonTest:true}; }
  return r;
}
const results = i => eintraege(STEPS[i]);
function zielVon(s){
  if (!s.ausTest) return s.ziel ?? s.ziel_von ?? null;
  const b = bester(s, T);
  return b ? startwert(plan, b.sekunden, plan.pfade[s.skill].stufen.find(x => x.name === s.stufe)) : null;
}
const offen = s => { const r = eintraege(s); let k = 0; while (k < anzahl(s) && r[k]) k++; return k; };
/* bedingte Tests, deren leichtere Stufe nicht gereicht hat */
const entfaellt = i => ueberspringen(plan, STEPS, i, T?.saetze || []);
const voll = s => warmStep(s) || (testStep(s) ? eintraege(s).some(x => x) || entfaellt(STEPS.indexOf(s)) : offen(s) >= s.saetze);
/* noch ein Versuch offen, von dem die nächste Stufe abhängt */
const offenerTest = () => { const s = STEPS[S.step], n = STEPS[S.step + 1]; return !!n?.bedingt && n.skill === s.skill && offen(s) < s.versuche; };
const komplett = () => STEPS.every(voll) && !offenerTest();
const ersterOffen = () => { const i = STEPS.findIndex(s => !voll(s)); return i < 0 ? STEPS.length : i; };
const zaehlt = steps => steps.some(s => !warmStep(s));
const testName = s => s.stufe.replaceAll(" ", "-") + "-Test";
const nurTest = d => d.schritte.some(testStep) && !d.schritte.some(s => s.art === "halten");
/* an Trainingstagen stünde der Test sonst unter demselben Namen wie die Sätze danach */
const titel = (s, steps = STEPS) => testStep(s) && steps.some(x => x.art === "halten" && x.skill === s.skill) ? testName(s) : s.name;
const figName = s => testStep(s) ? s.figur ?? "hollow" : s.figur;

/* state */
let S, ui = {page:"today", sheet:null, back:null, week:0, slide:"", setup:false}, raf = 0, iv = 0, lock = null, schluessel = false, datenFehler = null, neuStand = false;
/* letzter Abgleich mit GitHub und der Bildschirm dazu */
let ghStand = null, gh = null, ghUhr = 0, ghLauf = 0;
const ghMoeglich = () => verfuegbar() && !hatSchluessel();
/* was sich nicht speichern ließ, je Tag */
const verloren = new Map();
const fresh = () => ({started:false, step:0, set:0, ticks:STEPS.map(s => (s.uebungen || []).map(() => false)), phase:"ready", count:5, t0:0, secs:0, clean:true, raw:0, rest:0, restEnd:0, manual:null, aborted:null, finished:false, ton:false});
const stop = () => { cancelAnimationFrame(raf); clearInterval(iv); };
const done = () => S.step >= STEPS.length;
/* im Training führt nichts weg: keine Leiste, kein Streak */
const training = () => S.started && !S.finished;
const cur = () => STEPS[Math.min(S.step, STEPS.length - 1)];
const elapsed = () => S.phase === "holding" ? (performance.now() - S.t0) / 1000 : 0;
const say = t => { document.getElementById("sr").textContent = t; };
/* laufendes Training überlebt Schließen */
function persist(zu = false){
  if (!T || !zu && !training()) return;
  try { localStorage.setItem(SITZUNG, JSON.stringify({training:T, step:S.step, set:S.set, ticks:S.ticks, restEnd:S.phase === "rest" ? S.restEnd : 0, raw:S.phase === "result" ? S.raw : null, secs:S.secs, clean:S.clean, schritte:STEPS, zu})); } catch {}
}
const abgelaufen = t => !(Date.now() - Date.parse(t?.beginn) <= STUNDEN);
const forget = () => localStorage.removeItem(SITZUNG);
/* die Sitzung ist bis zum Speichern die letzte Kopie auf dem Gerät */
function vergiss(datum){
  if (training() && T.datum === datum) return;
  try { if (JSON.parse(localStorage.getItem(SITZUNG))?.training.datum === datum) forget(); } catch {}
}
const wach = () => navigator.wakeLock?.request("screen").then(x => { lock = x; if (!training()) x.release(); }).catch(() => {});
const schlaf = () => { lock?.release().catch(() => {}); lock = null; };
/* ambient läuft neben der Musik her, schweigt dafür bei „Lautlos“ */
let audio = null;
const tonBereit = () => { try { if (navigator.audioSession) navigator.audioSession.type = "ambient"; audio ??= new AudioContext(); audio.resume().catch(() => {}); } catch {} };
function ton(){
  if (audio?.state !== "running") return;
  const o = audio.createOscillator(), g = audio.createGain(), t = audio.currentTime;
  o.frequency.value = 880; g.gain.setValueAtTime(.5, t); g.gain.exponentialRampToValueAtTime(.001, t + .8);
  o.connect(g).connect(audio.destination); o.start(t); o.stop(t + .8);
}
function start(){
  /* iOS erlaubt Ton nur aus dem Tippen heraus */
  tonBereit(); S.ton = false;
  stop(); S.phase = "countdown"; S.count = 5; render();
  const end = performance.now() + 5000;
  iv = setInterval(() => {
    const left = Math.ceil((end - performance.now()) / 1000);
    if (left <= 0) { clearInterval(iv); S.phase = "holding"; S.t0 = performance.now(); say("Halten"); render(); loop(); }
    else if (left !== S.count) { S.count = left; ui.count && ui.count(left); }
  }, 100);
}
function loop(){ ui.tick && ui.tick(elapsed()); raf = requestAnimationFrame(loop); }
function halt(){
  if (S.phase !== "holding") return;
  S.raw = elapsed(); S.secs = Math.max(0, Math.floor(S.raw - EXIT())); S.clean = true; stop(); S.phase = "result"; S.manual = null; say(S.secs + " Sekunden"); render();
}
/* erst ab count < 5, damit ein Doppeltipp auf "Satz starten" nicht sofort abbricht */
function cancel(){ if (S.phase !== "countdown" || S.count >= 5) return; stop(); S.phase = "ready"; render(); }
/* Eintrag von Hand ist keine Phase: eine laufende Pause läuft darunter weiter */
function enter(i){ S.manual = i; ui.back = "set" + i; render(); }
function weiter(){ do S.step++; while (!done() && entfaellt(S.step)); S.set = !done() && !warmStep(cur()) ? offen(cur()) : 0; }
function eintragen(i, entry){
  const s = cur(), id = s.name + "/" + art(s) + "/" + (i + 1);
  const satz = {id, geaendert:jetzt(), uebung:s.name, skill:s.skill ?? null, stufe:s.stufe ?? null, leichter:!!s.leichter, art:art(s), nr:i + 1, ziel:testStep(s) ? null : zielVon(s), ...entry};
  T.saetze = [...T.saetze.filter(x => x.id !== id), satz];
}
/* wirft trainingSpeichern sofort, wird daraus ein abgelehntes Promise.
   Lokal liegt das Training gleich auf dem Gerät oder wird gleich abgewiesen: auf GitHub wartet hier nichts */
function ablegen(t){
  const p = new Promise(ja => ja(trainingSpeichern(t)));
  if (!istLokal()) return p;
  /* nur die Antwort des zuletzt begonnenen Laufs sagt, was oben ist */
  const lauf = ++ghLauf, verbunden = githubVerbunden();
  return new Promise((ja, nein) => {
    p.then(r => { if (lauf === ghLauf && verbunden) ghStand = r; ja(); if (githubVerbunden()) nachziehen(); zeigeStand(); }, nein);
    setTimeout(ja);
  });
}
/* was der Abgleich von GitHub geholt hat; gezeichnet wird nur ausserhalb von Training und Blatt */
function nachziehen(){
  const z = zwischenstand(), vorher = JSON.stringify([plan, trainings]);
  basis = z.plan ?? basis; trainings = z.trainings;
  verloren.forEach(merkeTraining);
  if (training()) merkeTraining(T);
  ableiten();
  if (vorher === JSON.stringify([plan, trainings])) return;
  neuStand = true;
  if (!training() && !sheetEl && !ui.setup) render();
}
/* ein liegengebliebenes Training noch einmal speichern, erst dann gehen seine Kopien */
const nachholen = t => ablegen(t).then(() => { if (verloren.get(t.datum) === t) { verloren.delete(t.datum); vergiss(t.datum); } }, () => {});
/* Speichern darf das Training nie aufhalten. Ergibt, ob es auf dem Gerät liegt */
function speichern(t = T, neu = true){
  if (neu) t.geaendert = jetzt();
  /* bis der Abgleich zurück ist, gilt nichts als oben */
  if (ghStand && !ghStand.fehler) ghStand = null;
  merkeTraining(t); persist();
  if (BL.veraltet(trainings)) frischeListe();
  const gemeldet = r => {
    if (istLokal()) datenFehler = zwischenstand().fehler;
    else if (schluesselFehler(r.fehler)) schluessel = true; else if (!r.fehler) schluessel = false;
    if (verloren.delete(t.datum)) zeichneStand(); else zeigeStand();
    return true;
  };
  return ablegen(t).then(gemeldet, () => { verloren.set(t.datum, t); zeichneStand(); return false; });
}
/* Training zu: die Sitzung geht erst, wenn es gespeichert ist */
function abschliessen(gespeichert){
  const {datum} = T;
  persist(true);
  gespeichert.then(ja => ja && vergiss(datum));
}
/* Angaben neben den Sätzen: krank, Video, Klimmzüge. Eine Datei dafür entsteht erst hier */
function ergaenzen(datum, felder){
  const t = (datum === heute && T) || trainingAm(datum) || {datum, art:DAY.art ?? "training", beginn:jetzt(), ende:null, saetze:[]};
  Object.assign(t, felder);
  if (datum === heute) T = t;
  speichern(t);
}
/* nach so einer Angabe wird der Tag neu berechnet, im Training nur neu gezeichnet */
const angabeZu = () => { ui.sheet = null; training() ? render() : laden(); };
/* im Training steht der Speicherfehler in der Seite, sie wird dafür neu gezeichnet, nie beim Halten */
const zeichneStand = () => { if (training() && S.phase !== "countdown" && S.phase !== "holding") render(); else zeigeStand(); };
function pausieren(){
  S.phase = "rest"; S.rest = Math.ceil((S.restEnd - Date.now()) / 1000);
  clearInterval(iv);
  iv = setInterval(() => {
    const left = Math.ceil((S.restEnd - Date.now()) / 1000);
    if (left <= 0) skip(); else if (left !== S.rest) { S.rest = left; ui.rest && ui.rest(left); }
  }, 200);
}
function save(entry){
  stop();
  const i = S.manual ?? S.set, step = S.step;
  eintragen(i, entry); S.manual = null;
  const next = offen(cur());
  const reichtSchon = testStep(cur()) && plan.regeln.einstieg && testReicht(plan, cur(), entry.sekunden);
  if (next >= anzahl(cur()) || reichtSchon) weiter(); else S.set = next;
  if (komplett()) T.ende = "fertig";
  const gespeichert = speichern();
  if (abgelaufen(T)) { abschliessen(gespeichert); schlaf(); laden(); return; }
  if (done() || warmStep(STEPS[S.step]) && S.step !== step) { S.phase = "ready"; render(); return; } /* keine Pause vor dem Aufwärmen */
  S.restEnd = Date.now() + PAUSE() * 1000; pausieren(); render();
}
function reicht(){
  weiter();
  if (plan.regeln.einstieg && done() && komplett()) { T.ende = "fertig"; speichern(); }
  if (done() || warmStep(cur())) skip(); else render(); /* eine laufende Pause läuft bei der nächsten Übung weiter */
}
function beenden(ende){
  stop(); S.finished = true; S.phase = "ready"; S.manual = null; ui.sheet = null;
  T.ende = ende; if (ende === "fertig") S.step = STEPS.length; abschliessen(speichern()); schlaf();
}
/* die letzte Zeile mit einem Eintrag: alles danach entfällt */
const letzteZeile = () => Math.max(0, STEPS.findLastIndex(s => !warmStep(s) && eintraege(s).some(x => x && !x.vonTest)));
/* Schmerzen: eintragen und das ganze Training beenden, ohne Pause */
function abort(melden){
  const win = snapshot("win out", view.firstChild, sheetEl);
  melden();
  S.step = STEPS.length; beenden("schmerz"); S.aborted = letzteZeile(); say("Training abgebrochen"); render(); win && zoomOut(win);
}
const ANDERES = "Etwas anderes";
function wehSheet(){
  const wahl = new Map();
  const dazu = (uebung, x) => wahl.set(uebung, {uebung, skill:x.skill ?? null, stufe:x.stufe ?? null, leichter:!!x.leichter});
  STEPS.forEach((s,i) => { if (!warmStep(s) && !wahl.has(s.name) && !entfaellt(i)) dazu(s.name, s); });
  for (const x of T.saetze) if (!wahl.has(x.uebung) && x.uebung !== ANDERES) dazu(x.uebung, x);
  dazu(ANDERES, {});
  const neueste = T.saetze.reduce((a,b) => a && a.geaendert > b.geaendert ? a : b, null);
  /* nach einem Satz ist der gemeint, sonst die laufende Übung */
  const vorwahl = S.phase === "rest" || done() ? neueste?.uebung : warmStep(cur()) ? null : cur().name;
  let gewaehlt = wahl.get(vorwahl) ?? wahl.values().next().value;
  const zeilen = [...wahl.values()].map(w => btn("tick-row", w.uebung, e => {
    gewaehlt = w; zeilen.forEach(b => b.setAttribute("aria-pressed", String(b === e.currentTarget)));
  }, {"aria-pressed":String(w === gewaehlt)}));
  const melden = () => {
    const id = gewaehlt.uebung + "/schmerz/1";
    T.saetze = [...T.saetze.filter(x => x.id !== id), {id, geaendert:jetzt(), ...gewaehlt, art:"schmerz", nr:1, ziel:null, gestoppt:null, abzug:0, sekunden:0, sauber:false, schmerz:true}];
  };
  return sheet("Schmerzen", [
    h("h3", {}, "Schmerzen"), P("sec", "Wobei tut es weh?"), h("div", {}, ...zeilen),
    P("sec", "Das ganze Training ist damit für heute beendet."),
    painSlider(() => abort(melden)),
    btn("toggle glass", "Zurück", () => sheetEl.close())
  ], () => { ui.sheet = null; render(); });
}
function schmerzText(){
  const w = T.saetze.filter(x => x.schmerz).reduce((a,b) => a && a.geaendert > b.geaendert ? a : b, null);
  const weiter = "Weiter erst, wenn nichts mehr wehtut.";
  if (!w || w.uebung === ANDERES) return weiter;
  const vorn = "Schmerzen beim " + w.uebung + ". ";
  if (!w.skill) return vorn + weiter;
  /* ab morgen: steht dann eine Pause oder Sperre an, gilt die statt "leichter" */
  const morgen = plusTage(heute, 1), stand = plan.pfade[w.skill] && skillStand(plan, trainings, w.skill, morgen);
  return vorn + (stand?.pausiertBis ? zeile(w.skill, stand, morgen) : "Beim nächsten Mal eine Stufe leichter, nur schmerzfrei.");
}
function finish(){ const win = snapshot("win out", view.firstChild, sheetEl); beenden(komplett() ? "fertig" : "vorzeitig"); render(); win && zoomOut(win); }
const setCount = () => STEPS.reduce((n,s,i) => s.art === "halten" ? [n[0] + results(i).filter(r => r).length, n[1] + s.saetze] : n, [0,0]);
function endSheet(){
  const after = DAY.danach, [made, total] = setCount(), left = total - made;
  const fehlt = STEPS.filter(s => testStep(s) && !voll(s)).map(s => s.name);
  if (offenerTest() && !fehlt.length) fehlt.push(cur().name);
  return sheet("Training beenden", [
    h("h3", {}, after ? "Schon weiter mit " + after + "?" : "Schon beenden?"),
    P("sec", (left === 1 ? "1 Satz fehlt noch." : left ? "Es fehlen noch " + left + " Sätze." : new Intl.ListFormat("de").format(fehlt) + (fehlt.length === 1 ? " fehlt noch." : " fehlen noch.")) + " Das Training in der App ist damit für heute beendet."),
    btn("main", "Weiter trainieren", () => sheetEl.close()),
    btn("toggle glass", "Trotzdem beenden", finish)
  ], () => { ui.sheet = null; render(); });
}
/* ein Tipp, ohne Blatt; das Fieber fragt erst „Bin gesund“ */
function krankMelden(){
  /* über Mitternacht offen geblieben: nichts in den alten Tag schreiben */
  if (ortsdatum() !== heute) return laden();
  ui.vorKrank = {datum:heute, wert:T?.krank ?? null}; ui.back = "krank";
  ergaenzen(heute, {krank:{fieber:T?.krank?.fieber ?? null, offen:true}}); laden();
}
function gesundSheet(){
  const {nach_fieber_tage, faktor} = plan.regeln.pause, meldung = T?.krank;
  const melden = krank => () => { if (ortsdatum() === heute) ergaenzen(heute, {krank}); sheetEl.close(); };
  /* nach einem Neustart bleibt vom Stand davor nur das Fieber */
  /* ist eine ältere Meldung noch offen, war heute vorher „Bin gesund“: ohne die zählte sie wieder */
  const davor = () => ui.vorKrank?.datum === heute ? ui.vorKrank.wert
    : istKrank(trainings.filter(t => t.datum < heute), heute) ? {fieber:meldung.fieber ?? null} : meldung.fieber ? {fieber:meldung.fieber} : null;
  return sheet("Bin gesund", [
    h("h3", {}, "Bin gesund"), P("sec", "Wann hattest du zuletzt Fieber?"),
    h("div", {}, ...[["Heute", heute], ["Gestern", plusTage(heute, -1)], ["Länger her oder gar nicht", null]].map(([text, fieber]) =>
      btn("tick-row", text, melden({fieber})))),
    P("sec klein", "Beim nächsten Training sind es in jedem Skill " + Math.round((1 - faktor) * 100) + "\u00a0% weniger Haltezeit. Nach Fieber geht es frühestens " + nach_fieber_tage + "\u00a0Tage nach dem letzten Fiebertag weiter."),
    meldung?.offen ? btn("toggle glass", "War ein Versehen", () => melden(davor())()) : null
  ], angabeZu);
}
const videoText = v => !v ? "Video prüfen" : !v.haken ? "Nicht gefilmt" : v.sauber_bis == null ? "Video: alles sauber" : "Video: sauber bis " + v.sauber_bis + "\u00a0s";
const videoPille = (datum, uebung, {text, back, ...extra} = {}) => {
  const key = "video" + datum + uebung;
  return btn("pille glass", text ?? videoText(trainingAm(datum)?.videos?.[uebung]), () => openSheet("video:" + datum + ":" + uebung, back ?? key), {"data-key":key, ...extra});
};
/* Zahl mit − und +, etwa: "Eine Sekunde weniger" */
function zaehler(start, max, einheit, eines){
  let wert = start;
  const n = h("span", {class:"num"}, String(wert));
  const change = d => () => { wert = Math.max(0, Math.min(max, wert + d)); n.textContent = wert; };
  const box = h("div", {class:"big zahl"}, btn("round glass", "−", change(-1), {"aria-label":eines + " weniger"}), h("span", {}, n, einheit ? h("span", {class:"sec"}, " " + einheit) : null), btn("round glass", "+", change(1), {"aria-label":eines + " mehr"}));
  box.wert = () => wert;
  return box;
}
function klimmzugSheet(){
  const f = klimmzugFrage(plan, trainings, heute);
  const zahl = zaehler(T.klimmzuege ?? f.letzte ?? f.verbessert, 50, null, "Einen Klimmzug");
  return sheet("Klimmzüge", [
    h("h3", {}, "Klimmzüge"), P("sec", "Wie viele saubere im ersten Satz?"), zahl,
    P("sec klein", "Aus dem vollen Hang, Kinn über die Stange, ohne Schwung. Neutraler Griff oder Obergriff, Chin-ups zählen nicht."),
    P("sec klein", "Ab " + f.verbessert + " zählt es als verbessert. " + f.stufe + " braucht " + f.noetig + "."),
    btn("main", "Speichern", () => { ergaenzen(heute, {klimmzuege:zahl.wert()}); sheetEl.close(); })
  ], angabeZu);
}
function videoSheet(datum, uebung){
  const t = trainingAm(datum), vorher = t?.videos?.[uebung], punkte = plan.checklisten?.[uebung] ?? [];
  const gemessen = (t?.saetze || []).filter(x => x.uebung === uebung && !x.schmerz);
  const versuche = gemessen.filter(x => x.art === "test");
  const max = Math.max(0, ...(versuche.length ? versuche : gemessen).map(x => x.sekunden));
  const haken = punkte.map((_,i) => !!vorher?.haken?.[i]);
  const alle = () => haken.every(Boolean);
  const zahl = zaehler(Math.min(max, vorher?.sauber_bis ?? max), max, "s", "Eine Sekunde");
  /* die Zeile bleibt stehen, damit beim letzten Haken nichts springt */
  const blass = () => zahl.toggleAttribute("inert", alle());
  blass();
  const zeilen = punkte.map((text,i) => btn("tick-row", text, e => {
    haken[i] = !haken[i]; e.currentTarget.setAttribute("aria-pressed", String(haken[i])); blass();
  }, {"aria-pressed":String(haken[i])}));
  const antwort = v => () => { ergaenzen(datum, {videos:{...t.videos, [uebung]:v}}); sheetEl.close(); };
  return sheet("Video prüfen", [
    h("h3", {}, "Video prüfen"), P("sec", uebung + (datum < heute ? ", " + LONG[wochentag(datum)] : "")),
    h("div", {}, ...zeilen), P("sec klein", "Fehlt ein Haken, zählt nur die saubere Zeit."), zahl,
    btn("main", "Speichern", () => antwort({haken, sauber_bis:alle() ? null : zahl.wert()})()),
    btn("toggle glass", "Nicht gefilmt", antwort({haken:null, sauber_bis:null})),
    P("sec klein center", "Das Video bleibt auf deinem Handy.")
  ], angabeZu);
}
function skip(){ stop(); S.phase = "ready"; render(); }
function openSheet(key, back){ ui.sheet = key; ui.back = back; render(); }
function begin(){
  if (S.started) return;
  /* Das Fenster wächst aus der Karte, begrenzt auf den sichtbaren Bereich */
  const card = view.querySelector(".card"), c = card.getBoundingClientRect(), a = app.getBoundingClientRect();
  const r = {left:c.left, right:c.right, top:Math.max(c.top, a.top), bottom:Math.min(c.bottom, a.bottom)};
  const copy = snapshot("cardcopy", card), behind = snapshot("behind", view.firstChild, nav);
  const open = () => warmStep(cur()) ? openSheet("warm:" + S.step, "warm" + S.step) : render();
  /* eine Datei ohne Sätze stammt nur von einer Angabe, ihre Art zählt nicht */
  T = T ? {...T, art:T.saetze.length ? T.art : DAY.art, beginn:jetzt()} : {datum:heute, art:DAY.art, beginn:jetzt(), geaendert:jetzt(), ende:null, saetze:[]};
  S.started = true;
  S.step = T.saetze.length ? ersterOffen() : 0; S.set = warmStep(cur()) ? 0 : offen(cur());
  persist(); wach();
  if (!behind) return open();
  copy.style.cssText = "left:" + (c.left - a.left) + "px;top:" + (c.top - a.top) + "px;width:" + c.width + "px";
  render(); zoomIn(r, behind, copy, open); /* das Blatt kommt erst nach dem Zoom */
}
function warmSheet(i){
  const s = STEPS[i], ticks = S.ticks[i];
  return sheet(s.name, [
    h("h3", {}, s.name), h("div", {}, ...s.uebungen.map((t,k) => {
      const b = btn("tick-row", t, () => { ticks[k] = !ticks[k]; b.setAttribute("aria-pressed", String(ticks[k])); persist(); }, {"aria-pressed":String(ticks[k])});
      return b;
    })), btn("main", "Aufgewärmt", () => { if (S.step === i) weiter(); sheetEl.close(); })
  ], () => { ui.sheet = null; render(); });
}
const list = items => h("ul", {class:"items"}, ...items.map(t => h("li", {}, t)));
const zielText = s => (testStep(s) || s.ziel == null || s.ausTest) && s.ziel_von != null ? s.ziel_von + " bis " + s.ziel_bis : s.ziel;
const holdLine = s => testStep(s) ? s.versuche + " Versuche" : s.kurz ? s.minuten + " Minuten" : s.saetze + " Sätze" + (zielText(s) != null ? ", Ziel " + zielText(s) + "\u00a0s" : "");
/* Tag aus dem Plan; in der Vorschau wird eine geänderte Dauer statt der Sätze genannt */
function tagAm(datum){
  const d = tagesplan(plan, trainings, datum, heute);
  if (d.vorschau) for (const s of d.schritte) if (s.art === "halten" && s.minuten)
    s.kurz = plan.tage[wochentag(datum)].schritte?.some(a => a.skill === s.skill && a.minuten > s.minuten);
  return d;
}
const sekundenText = r => r.map(x => x.art === "schmerz" ? "Schmerzen" : x.sekunden + " s" + (x.schmerz ? " (Schmerzen)" : "")).join(", ");
const RANG = {test:0, satz:1, schmerz:2};
function daySheet(w,i){
  const datum = isoOf(w,i), d = tagAm(datum), title = langText(datum), file = trainingAm(datum);
  const warms = d.schritte.filter(warmStep), tests = d.schritte.filter(testStep), holds = d.schritte.filter(s => s.art === "halten");
  const sec = (name, ...kids) => h("section", {}, h("h4", {}, name), ...kids);
  /* Tests ohne Sätze desselben Skills stehen zusammen in einem Abschnitt */
  const start = tests.filter(s => !s.wechsel && !s.nachtest && !holds.some(x => x.skill === s.skill));
  let body;
  if (datum <= heute && file?.saetze.length) {
    const nach = new Map();
    for (const x of file.saetze) nach.set(x.uebung, [...nach.get(x.uebung) || [], x]);
    body = [...warms.map(s => sec(s.name, list(s.uebungen))),
      ...[...nach].map(([name, r]) => sec(name, P("sec", sekundenText(r.sort((a,b) => RANG[a.art] - RANG[b.art] || a.nr - b.nr))),
        datum < heute && plan.checklisten?.[name] && r.some(x => !x.schmerz) && (file.videos?.[name] || d.schritte.some(s => s.name === name && s.filmen) || fuerListe(datum, name))
          ? h("div", {class:"pillen"}, videoPille(datum, name, {back:"day" + i, disabled:tageZwischen(datum, heute) > 7 ? "" : null})) : null))];
  } else body = d.schritte.map(s => warmStep(s) ? sec(s.name, list(s.uebungen))
    : testStep(s) && (s.wechsel || s.nachtest) ? sec(titel(s, d.schritte), P("sec", holdLine(s)))
    : testStep(s) ? (s !== start[0] ? null : sec("Starttest", P("", s.hinweis), list(start.map((t,k) => t.bedingt ? h("span", {class:"faint"}, t.name + ", falls " + start[k - 1].stufe + " sitzt") : t.name)), ...start.map(t => plan.hinweise?.[t.stufe] ? P("", plan.hinweise[t.stufe]) : null)))
    : sec(s.name, s.hinweis ? P("", s.hinweis) : null, s.ausTest && tests[0] ? P("", tests[0].hinweis) : null, h("div", {class:"exline"}, h("p", {class:"sec"}, holdLine(s)), figbox(s.figur))));
  return sheet(title, [
    h("h3", {}, title), ...body, d.danach ? sec("Danach " + d.danach, d.normales_training ? list(d.normales_training) : null) : null
  ], () => { ui.sheet = null; render(); });
}

/* Streak */
const today = () => streak(plan, trainings, heute);
const dots = n => h("span", {class:"dots"}, ...[0,1,2].map(i => h("i", {class:i < n ? "on" : null})));
const FLAME = "M12 3c1 4 6 5.500 6 11a6 6 0 0 1-12 0c0-2.500 1-4 2-5 .500 1.500 1.500 2.500 2.500 2.500C12 9 10.500 6 12 3z";
const FLAKE = "M12 2v20M3.500 7l17 10M3.500 17l17-10M9.500 3.500 12 6l2.500-2.500M9.500 20.500 12 18l2.500 2.500";
function streakChip(){
  const k = today();
  const b = btn("streak glass", null, () => openSheet("streak", "streak"), {"data-key":"streak", "aria-label":k.eingefroren ? "Streak eingefroren bei " + k.zahl + " Tagen, " + k.geschafft + " von 3 Tagen geschafft" : "Streak: " + k.zahl + " Tage"});
  b.append(h("s:svg", {viewBox:"0 0 24 24", "aria-hidden":"true"}, h("s:path", {d:k.eingefroren ? FLAKE : FLAME})), h("span", {class:"num" + (k.eingefroren ? " sec" : "")}, String(k.zahl)), ...(k.eingefroren ? [dots(k.geschafft)] : []));
  return b;
}
function streakSheet(){
  const k = today(), left = 3 - k.geschafft;
  return sheet("Streak", [
    h("p", {class:"center num" + (k.eingefroren ? " sec" : "")}, String(k.zahl)), P("center", "Tage nach Plan"),
    ...(k.eingefroren ? [dots(k.geschafft), P("center", "Eingefroren. Noch " + left + (left === 1 ? " Tag" : " Tage") + " nach Plan, dann geht es bei " + (k.zahl + 3) + " weiter.")] : []),
    P("sec", "Ruhetage und Krankheitstage zählen mit. Verpasst du ein Training, friert die Zahl ein. Nach drei Tagen nach Plan geht sie weiter, und die drei Tage zählen mit. Brichst du wegen Schmerzen ab, zählt der Tag trotzdem.")
  ], () => { ui.sheet = null; render(); });
}

/* Bestenliste */
const SKILLS = Object.keys(PFADE);
const istMitglied = () => BL.moeglich() && !!BL.mitglied();
/* filmen lohnt sich auch für die Liste */
const fuerListe = (datum, uebung) => istMitglied() && !!plan.checklisten?.[uebung] && BL.verbessert(trainings, datum, uebung);
/* Neues von der Liste wartet wie beim Abgleich */
function frischeListe(){
  BL.auffrischen(trainings).then(({geaendert}) => {
    if (!geaendert) return;
    neuStand = true;
    if (!training() && !sheetEl && !ui.setup) render();
  });
}
/* Streak für den Platz: der erste Tag zählt mit */
const platzTage = seit => Math.max(1, tageZwischen(seit, heute) + 1);
const platzStreak = seit => seit && h("span", {class:"pstreak"}, h("s:svg", {viewBox:"0 0 24 24", "aria-hidden":"true"}, h("s:path", {d:FLAME})),
  platzTage(seit) + (platzTage(seit) === 1 ? "\u00a0Tag" : "\u00a0Tage"));
const seitText = seit => seit ? ", seit " + platzTage(seit) + (platzTage(seit) === 1 ? " Tag" : " Tagen") : "";
/* Fenster auf Heute: der erste Skill von heute, in dem du einen Platz hast, an freien Tagen vom letzten Training */
function rankCard(){
  if (training() || !istMitglied()) return [];
  const dran = DAY.frei ? trainings.filter(t => t.datum <= heute && t.saetze.some(x => x.skill)).at(-1)?.saetze : DAY.schritte;
  for (const skill of SKILLS.filter(s => dran?.some(x => x.skill === s))) {
    const liste = BL.rangliste(skill), i = liste.findIndex(e => e.ich);
    if (i < 0) continue;
    const ich = liste[i], ab = Math.max(0, Math.min(i - 1, liste.length - 3)), drei = liste.slice(ab, ab + 3);
    const reihen = liste.length === 1 ? [P("sec", "Noch niemand sonst.")] : drei.map(e => h("span", {class:"line3" + (e.ich ? " me" : "")},
      h("span", {class:"p"}, e.platz + "."), h("span", {class:"n"}, e.name), h("span", {class:"t"}, e.stufe + " " + e.sekunden + "\u00a0s")));
    const vorlesen = "Bestenliste " + skill + ", dein Platz " + ich.platz + seitText(ich.seit) + ". " + (liste.length === 1 ? "Noch niemand sonst."
      : drei.map(e => "Platz " + e.platz + ": " + e.name + ", " + e.stufe + ", " + e.sekunden + " Sekunden" + seitText(e.seit) + ".").join(" "));
    const b = btn("rank glass", null, () => { ui.listeSkill = skill; openSheet("liste", "rank"); }, {"data-key":"rank", "aria-label":vorlesen});
    b.append(h("span", {class:"mine"}, h("span", {class:"num" + (ich.platz > 9 ? " wide" : "")}, ich.platz + "."), h("span", {}, skill), platzStreak(ich.seit)), h("span", {class:"others"}, ...reihen));
    return [b];
  }
  return [];
}
function listeSheet(){
  let skill = ui.listeSkill ?? SKILLS[0], laedt = true, fehler = null, blatt = null, austritt = false;
  const war = istMitglied();
  const ol = h("ol", {class:"board"}), info = h("p", {class:"sec center", role:"status"}), fuss = h("div", {class:"fuss"});
  const pillen = h("div", {class:"pillen", role:"group", "aria-label":"Skill"});
  const zeigen = () => {
    const liste = BL.rangliste(skill);
    /* nur Skills mit Einträgen, dazu der gewählte; neu gebaut nur, wenn sich das ändert, sonst ginge der Fokus verloren */
    const namen = SKILLS.filter(s => s === skill || BL.rangliste(s).length);
    if (pillen.dataset.namen !== namen.join()) {
      pillen.dataset.namen = namen.join();
      pillen.replaceChildren(...namen.map(s => btn("pille glass", s, () => { skill = ui.listeSkill = s; zeigen(); })));
    }
    [...pillen.children].forEach((b,i) => b.setAttribute("aria-pressed", String(namen[i] === skill)));
    ol.replaceChildren(...liste.map(e => h("li", {class:e.ich ? "me" : null}, h("span", {class:"p num"}, e.platz + "."), h("span", {class:"n"}, h("span", {}, e.name), platzStreak(e.seit)), h("span", {class:"t"}, e.stufe + " " + e.sekunden + "\u00a0s"))));
    /* steht die Liste da, stört ein abgelehntes Senden nicht */
    info.textContent = fehler === "offline" ? "Keine Verbindung." : liste.length ? ""
      : fehler === "bremse" ? "Zu viele Anfragen. Warte kurz." : fehler ? "Das hat nicht geklappt." : laedt ? "Lade …" : "Noch niemand.";
    /* die Liste kommt erst nach dem Öffnen und muss dann rollen können */
    const box = blatt?.firstChild; if (box) box.style.touchAction = box.scrollHeight > box.clientHeight ? "pan-y" : "none";
  };
  const fussZeile = () => {
    if (istMitglied()) {
      let sicher = false;
      const b = btn("quietbtn", "Nicht mehr mitmachen", () => {
        if (!sicher) { sicher = true; b.textContent = "Eintrag löschen?"; return; }
        b.disabled = true; austritt = true;
        BL.aussteigen().then(r => {
          fuss.replaceChildren(h("p", {class:"sec center", role:"status"}, r === "ok" ? "Dein Eintrag ist gelöscht." : r === "offen" ? "Wird gelöscht, sobald du wieder online bist." : "Das hat nicht geklappt."));
          zeigen();
        });
      });
      return b;
    }
    return Object.keys(BL.eigeneWerte(trainings) ?? {}).length ? btn("main", "Mitmachen", () => { ui.sheet = "mitmachen"; render(); })
      : P("sec center", "Mitmachen kannst du, sobald eine gefilmte Zeit alle drei Haken hat.");
  };
  fuss.append(fussZeile());
  zeigen();
  blatt = sheet("Bestenliste", [h("h3", {}, "Bestenliste"), pillen, ol, info, fuss], () => { ui.sheet = null; render(); }, "tall");
  BL.auffrischen(trainings, {holen:true}).then(r => { laedt = false; fehler = r.fehler; if (r.geaendert) neuStand = true;
    if (war && !istMitglied() && !austritt) fuss.replaceChildren(fussZeile());
    zeigen();
  });
  return blatt;
}
const ABSAGE = {code:"Der Code stimmt nicht.", name:"Der Spitzname geht nicht: 2 bis 16 Zeichen, mit einem Buchstaben.", vergeben:"Der Spitzname ist vergeben.",
  voll:"Die Liste ist voll.", bremse:"Zu viele Versuche. Warte kurz.", offline:"Keine Verbindung.", speicher:"Das Handy kann den Eintrag nicht speichern.", fehler:"Das hat nicht geklappt."};
function mitmachenSheet(){
  const feld = (name, extra) => h("input", {class:"feld glass", autocomplete:"off", autocapitalize:"off", autocorrect:"off", spellcheck:"false", placeholder:name, "aria-label":name, ...extra});
  const code = feld("Code"), nick = feld("Spitzname", {maxlength:"16"}), meldung = h("p", {class:"sec center", role:"status"});
  let sendet = false;
  const pruefe = () => { ok.disabled = sendet || !code.value.trim() || !nick.value.trim(); };
  const ok = btn("main", "Eintragen", () => {
    sendet = true; pruefe(); meldung.textContent = "";
    BL.mitmachen({code:code.value, name:nick.value}, trainings).then(r => {
      sendet = false; pruefe();
      if (r !== "ok") { meldung.textContent = ABSAGE[r] ?? ABSAGE.fehler; return; }
      neuStand = true;
      if (!blatt.isConnected) return training() || sheetEl || ui.setup ? null : render();
      const werte = BL.eigeneWerte(trainings) ?? {};
      if (!werte[ui.listeSkill]) ui.listeSkill = SKILLS.find(s => werte[s]);
      ui.sheet = "liste"; render();
    });
  }, {disabled:""});
  for (const f of [code, nick]) f.addEventListener("input", pruefe);
  const blatt = sheet("Mitmachen", [h("h3", {}, "Mitmachen"), P("sec", "Alle sehen dann deinen Spitznamen, deine Stufe, deine beste Zeit und seit wann du auf deinem Platz stehst. Sonst nichts."), code, nick,
    P("sec klein", "Nimm nicht deinen echten Namen. Unter 16 frag vorher deine Eltern."), P("sec klein", "Den Code hast du von dem, der dir Statik gezeigt hat."), meldung, ok],
    () => { ui.sheet = null; render(); });
  return blatt;
}
/* genau einmal, gemerkt sobald die Frage da steht */
function frageSheet(){
  BL.gefragtMerken();
  return sheet("Bestenliste", [h("h3", {}, "Willst du in die Bestenliste?"), P("sec", "Alle sehen dann deinen Spitznamen, deine Stufe, deine beste Zeit und seit wann du auf deinem Platz stehst. Sonst nichts."),
    btn("main", "Mitmachen", () => { ui.sheet = "mitmachen"; render(); }), btn("quietbtn", "Nein danke", () => sheetEl.close())],
    () => { ui.sheet = null; render(); });
}
const darfFragen = () => ui.page === "today" && !ui.sheet && !ui.setup && !training() && BL.moeglich() && !BL.mitglied() && !BL.gefragt()
  && Object.keys(BL.eigeneWerte(trainings) ?? {}).length > 0 && !STEPS.some(s => s.filmen && !T?.videos?.[s.name] && eintraege(s).some(x => x && !x.vonTest && !x.schmerz));
/* Neues nach einem Update: einmal, gemerkt beim Schließen */
const NEU_KEY = "statik.neues", NEUSTE = NEUES.at(-1).nr;
/* falls das Handy sich nichts merken kann: in dieser Sitzung trotzdem nur einmal */
let neuesZu = false;
const gesehen = () => { const n = Number(localStorage.getItem(NEU_KEY)); return Number.isInteger(n) && n > 0 ? n : 0; };
const merkeNeues = () => { neuesZu = true; try { localStorage.setItem(NEU_KEY, NEUSTE); } catch {} };
const darfNeues = () => ui.page === "today" && !ui.sheet && !ui.setup && !training() && !neuesZu && gesehen() < NEUSTE;
function neuesSheet(){
  const punkte = NEUES.filter(n => n.nr > gesehen()).reverse().flatMap(n => n.punkte);
  return sheet("Neu in Statik", [h("h3", {}, "Neu in Statik"), ...punkte.map(([titel, satz]) => h("div", {}, h("h4", {}, titel), P("sec", satz))),
    btn("main", "Weiter", () => sheetEl.close())], () => { merkeNeues(); angabeZu(); });
}

/* Speicherstand */
const schluesselFehler = f => ["token","rechte","zugriff","kein-token"].includes(f?.art);
function standText(){
  if (verloren.size) return "Nicht gespeichert. App offen lassen.";
  if (schluessel) return "Schlüssel prüfen";
  if (istLokal()) return datenFehler ? "Ein Training ist beschädigt" : githubVerbunden() ? ghText() : "Auf diesem Handy gespeichert";
  let n = 0;
  try { n = Object.keys(JSON.parse(localStorage.getItem("statik.warteschlange")) || {}).length; } catch {}
  return n ? n + (n === 1 ? " Training wartet" : " Trainings warten") + " aufs Senden" : "Alles gespeichert";
}
function ghText(){
  const art = ghStand?.fehler?.art;
  if (art === "token") return "GitHub neu verbinden";
  if (art === "zugriff") return "Statik darf dein Repo nicht öffnen";
  if (art === "oeffentlich") return "Dein Repo ist öffentlich, es wird nichts gesendet";
  if (art === "daten") return "Nicht alles auf GitHub gesichert";
  return ghStand && !ghStand.offen && !art ? "Auf GitHub gesichert" : "Auf diesem Handy gespeichert, GitHub folgt";
}
const zeigeStand = () => app.querySelectorAll("[data-stand]").forEach(e => e.textContent = standText());
const GESICHERT = "statik.gesichert";
const gesichertText = () => { const d = localStorage.getItem(GESICHERT); return d ? "Zuletzt gesichert am " + datumText(d) + "." : "Noch nie gesichert."; };
async function sichern(meldung){
  try {
    const name = "statik-" + ortsdatum() + ".json";
    const {text, fehlt} = sicherungErstellen([...verloren.values()]);
    const datei = new File([text], name, {type:"application/json"});
    const teilen = navigator.canShare?.({files:[datei]});
    if (teilen) await navigator.share({files:[datei]});
    else {
      const url = URL.createObjectURL(datei);
      h("a", {href:url, download:name}).click();
      setTimeout(() => URL.revokeObjectURL(url), 10000);
    }
    /* die Datei ist draußen, auch wenn sich das Datum nicht merken lässt */
    try { localStorage.setItem(GESICHERT, ortsdatum()); } catch {}
    const ohne = fehlt.length && "Gesichert, aber ohne " + new Intl.ListFormat("de").format(fehlt.map(datumText)) + (fehlt.length === 1 ? ". Dieses Training ist beschädigt." : ". Diese Trainings sind beschädigt.");
    meldung.textContent = [ohne, !teilen && "Datei geladen. Sieh in Dateien unter Downloads nach."].filter(Boolean).join(" ") || "Zuletzt gesichert am " + datumText(ortsdatum()) + ".";
  } catch (f) {
    if (f.name !== "AbortError") meldung.textContent = "Das Sichern hat nicht geklappt.";
  }
}
/* Knopf, unsichtbare Dateiauswahl und Meldung */
function einlesen(text){
  const meldung = h("p", {class:"sec center", role:"status"});
  const feld = h("input", {type:"file", accept:".json,application/json", hidden:""});
  feld.addEventListener("change", async () => {
    const datei = feld.files[0];
    if (!datei) return;
    let anzahl;
    try {
      /* zu groß gar nicht erst einlesen */
      anzahl = sicherungEinlesen(datei.size > HOECHSTENS ? "" : await datei.text()).trainings;
    } catch (f) {
      feld.value = "";
      meldung.textContent = f.art ? f.message : "Die Datei lässt sich nicht lesen.";
      return;
    }
    /* was noch nicht gespeichert ist, kommt zum Eingelesenen dazu */
    let sitzung = null;
    try { sitzung = JSON.parse(localStorage.getItem(SITZUNG))?.training; } catch {}
    if (sitzung && !verloren.has(sitzung.datum) && (sitzung.saetze?.length || sitzung.ende)) verloren.set(sitzung.datum, sitzung);
    if (!verloren.has(sitzung?.datum)) forget();
    for (const t of [...verloren.values()]) await nachholen(t);
    ui.sheet = null; ui.setup = false; schluessel = false; E.vergessen(); aufbauen(false);
    ui.eingelesen = anzahl + (anzahl === 1 ? " Training eingelesen." : " Trainings eingelesen.");
    openSheet("daten", "daten");
  });
  return [btn("toggle glass", text, () => feld.click()), feld, meldung];
}
function uebernehmenSheet(){
  return sheet("Daten übernehmen", [
    h("h3", {}, "Daten übernehmen"), ...einlesen("Sicherung aus Datei"),
    ghMoeglich() ? btn("toggle glass", "Von GitHub holen", () => { ui.sheet = null; ghOeffnen(); }) : null,
    btn("toggle glass", "Mit Schlüssel verbinden", () => { ui.sheet = null; ui.setup = true; render(); })
  ], () => { ui.sheet = null; render(); });
}
function standSheet(){
  const reps = {klimmzuege:null, liegestuetze:null, dips:null, ...(trainings.filter(t => t.stand).at(-1)?.stand ?? einrichtungLesen()?.stand)};
  return sheet("Stand eintragen", [
    h("h3", {}, "Stand eintragen"), P("sec", "Sauber am Stück. Was du nicht weißt, bleibt auf ?."), ...standZaehler(h, btn, reps),
    btn("main", "Speichern", () => { ergaenzen(heute, {stand:reps, ...(reps.klimmzuege != null && {klimmzuege:reps.klimmzuege})}); sheetEl.close(); })
  ], angabeZu);
}
/* alle 4 Wochen, und früher, wenn nur noch die Klimmzüge fehlen */
function standFaellig(){
  const frage = plan.regeln.stand_frage;
  if (!frage) return false;
  const letzte = trainings.filter(t => t.stand).at(-1)?.datum;
  return letzte !== heute && (tageZwischen(letzte ?? plan.beginn, heute) >= frage.alle_tage
    || Object.keys(plan.pfade).some(k => imPlan(k) && standVon(k).wartet?.klimmzuege));
}
function datenSheet(){
  if (istLokal()) {
    const meldung = h("p", {class:"sec center", role:"status"}, ui.eingelesen ?? gesichertText());
    ui.eingelesen = null;
    return sheet("Daten", [
      h("h3", {}, "Daten"), h("p", {class:"sec", "data-stand":""}, standText()),
      datenFehler ? P("sec", "Lies deine letzte Sicherung ein.") : null,
      btn("main", "Sicherung speichern", () => sichern(meldung)), meldung,
      ...einlesen("Sicherung einlesen"),
      btn("toggle glass", "Plan ändern", () => { E.aendern(einrichtungLesen()); ui.sheet = null; ui.setup = "einrichten"; render(); }),
      ...ghKnoepfe()
    ], () => { ui.sheet = null; render(); });
  }
  let sicher = false;
  const weg = btn("toggle glass", "Schlüssel löschen", () => {
    if (!sicher) { sicher = true; weg.textContent = "Wirklich löschen?"; return; }
    tokenLoeschen(); schluessel = true; sheetEl.close();
  });
  return sheet("Daten", [
    h("h3", {}, "Daten"), h("p", {class:"sec", "data-stand":""}, standText()),
    btn("main", "Jetzt senden", () => abgleichen()),
    btn("toggle glass", "Schlüssel ändern", () => { ui.sheet = null; ui.setup = true; render(); }),
    weg
  ], () => { ui.sheet = null; render(); });
}

/* im Daten-Blatt: verbinden, oder trennen mit zweitem Tipp */
function ghKnoepfe(){
  if (!ghMoeglich()) return [];
  if (!githubVerbunden()) return [btn("toggle glass", "Mit GitHub sichern", () => { ui.sheet = null; ghOeffnen(); })];
  const info = h("p", {class:"sec center", role:"status"});
  let sicher = false;
  const knopf = btn("toggle glass", "GitHub trennen", () => {
    if (!sicher) { sicher = true; knopf.textContent = "Wirklich trennen?"; return; }
    githubTrennen(); ghStand = null; knopf.remove(); info.textContent = "Deine Trainings bleiben auf dem Handy und im Repo."; zeigeStand();
  });
  return [ghStand?.fehler?.art === "token" ? btn("toggle glass", "GitHub neu verbinden", () => { ui.sheet = null; ghOeffnen(); }) : null, knopf, info];
}
/* Blatt von unten. Ohne onClose ist es nicht wegwischbar. */
function sheet(label, kids, onClose, klasse){
  const box = h("div", {class:"sheet glass" + (klasse ? " " + klasse : ""), role:"dialog", "aria-modal":"true", "aria-label":label, tabindex:"-1"}, onClose ? h("div", {class:"grip", "aria-hidden":"true"}) : null, ...kids);
  const scrim = h("div", {class:"scrim"}, box);
  if (!onClose) return scrim;
  let y0 = null, dy = 0, drag = false, trail = [];
  const place = (transform, shade, transition) => { box.style.transform = transform; scrim.style.background = shade; box.style.transition = scrim.style.transition = transition; };
  scrim.close = () => {
    box.style.animation = scrim.style.animation = "none"; place("translateY(100%)", "transparent", "");
    scrim.classList.add("closing"); setTimeout(() => scrim.remove(), matchMedia("(prefers-reduced-motion:reduce)").matches ? 0 : 400);
    sheetEl = sheetKey = null; onClose();
  };
  scrim.addEventListener("click", e => { if (e.target === scrim) scrim.close(); });
  box.addEventListener("pointerdown", e => { if (!e.isPrimary || e.button) return; y0 = e.clientY; dy = 0; drag = false; trail = [[e.timeStamp, y0]]; });
  box.addEventListener("pointermove", e => {
    if (y0 == null) return;
    if (!e.buttons) { y0 = null; return; }
    dy = e.clientY - y0;
    /* Capture erst ab 8 px, damit Tippen im Blatt weiter geht */
    if (!drag) { if (Math.abs(dy) < 8) return; drag = true; box.setPointerCapture(e.pointerId); box.style.animation = scrim.style.animation = "none"; }
    trail.push([e.timeStamp, e.clientY]); while (trail.length > 2 && e.timeStamp - trail[0][0] > 100) trail.shift();
    place("translateY(" + (dy > 0 ? dy : dy * .06) + "px)", "rgba(0,0,0," + .55 * (1 - Math.max(0, dy) / box.offsetHeight) + ")", "none");
  });
  const end = e => {
    if (y0 == null) return;
    y0 = null;
    if (!drag) return;
    setTimeout(() => drag = false); /* der Klick nach dem Zug kommt noch davor */
    const [t, y] = trail[0], speed = (e.clientY - y) / Math.max(1, e.timeStamp - t);
    if (e.type === "pointerup" && dy > 0 && (dy > 120 || speed > .5)) scrim.close(); else place("", "", "");
  };
  box.addEventListener("pointerup", end); box.addEventListener("pointercancel", end);
  box.addEventListener("click", e => { if (drag) { e.stopPropagation(); e.preventDefault(); } }, true);
  return scrim;
}

/* dom helpers */
function h(tag, props, ...kids){
  const e = tag === "svg" || tag.startsWith("s:") ? document.createElementNS("http://www.w3.org/2000/svg", tag.replace("s:","")) : document.createElement(tag);
  for (const [k,v] of Object.entries(props || {})) {
    if (k === "on") e.addEventListener("click", v);
    else if (v != null) e.setAttribute(k, v);
  }
  e.append(...kids.filter(k => k != null && k !== false));
  return e;
}
const btn = (cls, text, on, extra) => h("button", {type:"button", class:cls, on, ...extra}, text);
const P = (cls, text) => h("p", {class:cls}, text);
const setLine = () => cur().name + (testStep(cur()) ? ", Versuch " : ", Satz ") + (S.set + 1) + " von " + anzahl(cur());
function resultsText(s,i){
  /* nach dem Ende gilt nur das Aufwärmen als gemacht, auf das noch ein Satz folgte */
  if (warmStep(s)) return S.step > i && (!S.finished || i < letzteZeile()) ? "Aufgewärmt" : s.uebungen.length + " Übungen";
  const r = eintraege(s);
  return r.length ? Array.from(S.finished ? r.filter(x => x) : r, x => x == null ? "offen" : x.sekunden + " s" + (x.schmerz ? " (Schmerzen)" : "")).join(", ") : holdLine(s);
}

/* figure */
const POSE = {
  frogstand:[94,146,27.5,242.5,22,170], lean:[105,105,-29,-29,-29,159], tuckPlanche:[116,116,5,228,2,170],
  advTuckPlanche:[124,124,0,265,0,170], straddlePlanche:[135,135,0,0,0,170], fullPlanche:[140,140,0,0,0,170],
  wallHandstand:[81.5,81.5,81.5,81.5,81.5,244.5], handstand:[90,90,90,90,90,250], tuckLever:[244,244,0,128,-30,180],
  advTuckLever:[236,236,0,90,0,180], hollow:[-12,-12,-16,14,14,140], oneLegLever:[234,234,0,0,0,180], straddleLever:[225,225,0,0,0,180], fullLever:[220,220,0,0,0,180],
  tuckSit:[74,74,-90,140,250,100], oneLegSit:[74,74,-90,180,180,100], lSit:[74,74,-90,180,180,100], vSit:[60,60,-110,125,125,80],
  bentElbow:[116,165,0,0,90,175], straddleElbow:[116,165,0,0,0,175], fullElbow:[116,165,0,2,2,175],
  germanHang:[250,250,-60,-85,-85,200], backTuck:[244,244,0,232,30,165], backAdvTuck:[236,236,0,270,0,165], backStraddle:[225,225,0,0,0,165], backFull:[220,220,0,0,0,165],
  flagVertical:[39.4,39.4,80,90,90,270], flagTuck:[39.4,39.4,0,128,-30,180], flagStraddle:[39.4,39.4,0,0,0,180], flagFull:[39.4,39.4,0,0,0,180]
};
/* Posen auf Parallettes; Levers hängen an der Stange, der Rest steht mit den Händen am Boden */
const PARALLETTES = ["lean","tuckPlanche","advTuckPlanche","straddlePlanche","fullPlanche","tuckSit","oneLegSit","lSit","vSit"];
const HAENGT = ["germanHang","backTuck","backAdvTuck","backStraddle","backFull"];
const NAMES = {
  hollow:"Hollow Hold", frogstand:"Frogstand", lean:"Planche Lean", tuckPlanche:"Tuck Planche", advTuckPlanche:"Advanced Tuck Planche", straddlePlanche:"Straddle Planche", fullPlanche:"Volle Planche",
  wallHandstand:"Handstand an der Wand", handstand:"Freier Handstand", tuckLever:"Tuck Front Lever", advTuckLever:"Advanced Tuck Front Lever", oneLegLever:"Front Lever mit einem Bein", straddleLever:"Straddle Front Lever", fullLever:"Voller Front Lever",
  tuckSit:"L-Sit mit gebeugten Knien", oneLegSit:"L-Sit mit einem Bein", lSit:"L-Sit", vSit:"V-Sit",
  bentElbow:"Ellenbogenhebel mit gebeugten Knien", straddleElbow:"Straddle Ellenbogenhebel", fullElbow:"Voller Ellenbogenhebel",
  germanHang:"German Hang", backTuck:"Tuck Back Lever", backAdvTuck:"Advanced Tuck Back Lever", backStraddle:"Straddle Back Lever", backFull:"Voller Back Lever",
  flagVertical:"Senkrechte Flag", flagTuck:"Tuck Human Flag", flagStraddle:"Straddle Human Flag", flagFull:"Volle Human Flag"
};
/* vector: fore, upper, torso, head, then leg A and leg B each as thigh, shin, length factor, then support (1 = bar above) */
function vec(name){
  const [f,u,t,th,sh,hd] = POSE[name];
  let A = [th,sh,1], B = [th,sh,1];
  if (name.startsWith("straddle") || name === "backStraddle") { A = [11,11,.75]; B = [-11,-11,.75]; }
  if (name === "flagStraddle") { A = [30,30,1]; B = [-30,-30,1]; } /* von vorn: Beine in voller Länge */
  if (name === "oneLegLever") { A = [0,0,1]; B = [128,-30,1]; }
  if (name === "oneLegSit") B = [140,250,1];
  return [f,u,t,hd,...A,...B, name.endsWith("Lever") || HAENGT.includes(name) ? 1 : 0];
}
const add = (p, len, deg) => [p[0] + len * Math.cos(deg * Math.PI/180), p[1] - len * Math.sin(deg * Math.PI/180)];
function joints(v){
  const hand = [0,0], el = add(hand,28,v[0]), sho = add(el,30,v[1]), hip = add(sho,52,v[2]), head = add(sho,27,v[3]);
  const leg = i => { const k = add(hip,46*v[i+2],v[i]); return [hip,k,add(k,46*v[i+2],v[i+1])]; };
  return {hand,el,sho,hip,head,A:leg(4),B:leg(7)};
}
function figure(name, lot){
  if (!Object.hasOwn(POSE, name)) return null;
  /* Hollow Hold liegt: der Boden ist unter dem unteren Rücken, nicht unter den Händen */
  const v = vec(name), j = joints(v), lever = v[10], para = PARALLETTES.includes(name), back = name === "hollow", ground = back ? j.hip[1] + 8 : para ? 19 : 5;
  const flag = name.startsWith("flag"), oben = [0,-75]; /* zweite Hand an der senkrechten Stange */
  /* Kontaktpunkte neben den Händen */
  const extra = name === "frogstand" ? [j.A[1], "Knie auf den Ellenbogen"] : name === "lean" ? [j.A[2], "Zehen am Boden"] : name === "wallHandstand" ? [j.A[2], "Zehen an der Wand"] : null;
  const contacts = back ? [[j.hip[0], ground]] : flag ? [j.hand, oben] : extra ? [j.hand, extra[0]] : [j.hand];
  const namen = back ? ["unterer Rücken am Boden"] : flag ? ["untere Hand an der Stange", "obere Hand an der Stange"] : ["Hände " + (lever ? "an der Klimmzugstange" : para ? "auf den Parallettes" : "am Boden"), ...(extra ? [extra[1]] : [])];
  const svg = h("svg", {class:"fig", role:"img", "aria-label":NAMES[name] + ", Kontakt: " + namen.join(", "), preserveAspectRatio:"xMidYMid meet"});
  svg.kontakte = contacts.map((p, i) => [p, namen[i]]);
  const line = (pts, w, c) => h("s:polyline", {points:pts.map(p => p.map(n => n.toFixed(1))).join(" "), fill:"none", stroke:c, "stroke-width":w, "stroke-linecap":"round", "stroke-linejoin":"round"});
  /* each limb: page-coloured rim first, so overlapping limbs stay apart */
  const limb = (parts, col) => [...parts.map(([pts,w]) => line(pts, w+5, "#000")), ...parts.map(([pts,w]) => line(pts, w, col))];
  const leg = L => [[[L[0],L[1]],13], [[L[1],L[2]],10]];
  const joint = (pt, r) => h("s:circle", {cx:pt[0], cy:pt[1], r, fill:"#fff"}); /* re-joins the limb the rim cut off */
  const head = (r, col) => h("s:circle", {cx:j.head[0], cy:j.head[1], r, fill:col});
  const sline = (x1,y1,x2,y2,w=2.5*k,c="#6E6E74") => h("s:line", {x1,y1,x2,y2,stroke:c,"stroke-width":w,"stroke-linecap":"round"});
  const gear = (x1,y1,x2,y2,w) => sline(x1,y1,x2,y2,w,"#8E8E93");
  const pts = [j.hand,j.el,j.sho,j.hip,...j.A,...j.B, ...(flag ? [oben] : [])];
  const xs = pts.map(p => p[0]).concat(j.head[0]-11, j.head[0]+11), ys = pts.map(p => p[1]).concat(j.head[1]-11, j.head[1]+11);
  const wall = name === "wallHandstand" ? 36 : null;
  if (name.endsWith("andstand")) xs.push(-40, wall ?? 40); /* Handstände sind schmal, der Boden braucht Breite */
  /* in großen Posen größer zeichnen, damit der Kern auch in kleinen Figuren sichtbar bleibt */
  const k = Math.max(1, (Math.max(...xs) - Math.min(...xs)) / 160, (Math.max(...ys) - Math.min(...ys)) / 130);
  if (lever) { ys.push(-42); }
  if (para) { xs.push(-30, 30); ys.push(ground); }
  for (const [x,y] of contacts) { xs.push(x - 11*k, x + 11*k); ys.push(y - 11*k, y + 11*k); }
  if (lever) svg.append(gear(0,0,0,-40,5)); /* von der Seite ist die Stange nur ein Punkt */
  else if (flag) { svg.append(gear(0, Math.min(...ys), 0, Math.max(...ys) + 14, 5)); ys.push(Math.max(...ys) + 14); }
  else {
    svg.append(sline(Math.min(...xs), ground, wall ?? Math.max(...xs), ground));
    if (wall) svg.append(sline(wall, ground, wall, Math.min(...ys)));
    if (para) svg.append(gear(-26,0,26,0,6), ...[-1,1].flatMap(d => [gear(18*d,2,22*d,16,5), gear(18*d,17,27*d,17,3)]));
  }
  /* Lot durch die Hände, Bogen und Gradzahl: macht die Neigung der Arme sichtbar, wo es auf sie ankommt */
  let grad = null, arc = null;
  if (lot && (para || lever) && !name.endsWith("Sit") && name !== "germanHang") {
    const ende = lever ? Math.max(...ys) + 14 : Math.min(...ys) - 14;
    ys.push(ende);
    const l = sline(0, 0, 0, ende, 2*k, "#A1A1A8"); l.setAttribute("stroke-dasharray", 5*k + " " + 5*k); svg.append(l);
    const lotrecht = lever ? 270 : 90, neigung = Math.abs(v[1] - lotrecht), bogen = add(j.hand, 34, v[1]);
    arc = h("s:path", {d:"M" + add(j.hand, 34, lotrecht) + "A34 34 0 0 " + (lever ? 1 : 0) + " " + bogen, fill:"none", stroke:"#A1A1A8", "stroke-width":2*k});
    /* Schriftgröße so, dass sie im Blatt 15 px hat: Maße der .figbox dort */
    const fs = 15 * Math.max((Math.max(...xs) - Math.min(...xs) + 12) / (Math.min(innerWidth, 430) - 40), (Math.max(...ys) - Math.min(...ys) + 12) / (innerHeight > 700 ? 170 : 130));
    /* links neben dem Arm: je schräger er ist, desto mehr Abstand brauchen die Ecken der Zahl */
    const rad = neigung * Math.PI/180, x = bogen[0] - 7/Math.cos(rad) - fs/2*Math.tan(rad) - 2;
    grad = h("s:text", {x, y:bogen[1] - (lever ? fs*.3 : 0), "text-anchor":"end", "dominant-baseline":"central", "font-size":fs, "font-weight":600, fill:"#fff"}, Math.round(neigung / 5) * 5 + "°");
    xs.push(x - 1.9*fs);
  }
  const disc = ([cx,cy], r, fill) => h("s:circle", {cx, cy, r:r*k, fill});
  svg.ring = 10.5*k;
  svg.append(...limb(leg(j.B), "#5A5A60"), ...limb([[[j.sho,j.hip],17]], "#fff"), ...limb(leg(j.A), "#fff"), joint(j.hip, 6.5), ...(arc ? [arc] : []), /* über Rumpf und Beinen, sonst verdecken sie den Bogen */
    ...limb([[[j.hand,j.el,j.sho],8], ...(flag ? [[[oben,j.sho],8]] : [])], "#fff"), joint(j.sho, 8.5), head(13.5, "#000"), head(11, "#fff"),
    ...contacts.flatMap(c => [disc(c, 10.5, "#000"), disc(c, 8, "#fff"), disc(c, 3.8, "#000")]));
  if (grad) svg.append(grad);
  const x0 = Math.min(...xs)-6, y0 = Math.min(...ys)-6;
  svg.setAttribute("viewBox", [x0, y0, Math.max(...xs)+6-x0, Math.max(...ys)+6-y0].join(" "));
  return svg;
}
const figbox = (name, lot) => h("div", {class:"figbox"}, figure(name, lot));

/* wie "Ausschalten" beim iPhone: nur vom Knopf aus und erst ab 90 % */
function painSlider(fire){
  const knob = h("span", {class:"knob"}, h("svg", {viewBox:"0 0 24 24", "aria-hidden":"true"}, h("s:path", {d:"M6 6l12 12M18 6 6 18"}))), txt = h("span", {class:"txt"}, "Wischen zum Abbrechen");
  const el = h("div", {class:"slide", role:"slider", tabindex:"0", "aria-label":"Training wegen Schmerzen abbrechen", "aria-valuemin":"0", "aria-valuemax":"100", "aria-valuenow":"0"}, txt, knob);
  let x0 = null, p = 0;
  const way = () => el.clientWidth - 56;
  const set = v => { p = Math.max(0, Math.min(1, v)); knob.style.transform = "translateX(" + p * way() + "px)"; txt.style.opacity = 1 - p; el.setAttribute("aria-valuenow", String(Math.round(p * 100))); };
  el.addEventListener("pointerdown", e => {
    e.stopPropagation(); /* sonst schließt die Wischgeste des Blatts mit */
    if (!e.isPrimary || e.button || !knob.contains(e.target)) return;
    x0 = e.clientX - p * way(); el.setPointerCapture(e.pointerId); el.classList.add("drag");
  });
  el.addEventListener("pointermove", e => { if (x0 != null) set((e.clientX - x0) / way()); });
  const end = e => {
    if (x0 == null) return;
    if (e.type === "pointerup") set((e.clientX - x0) / way());
    x0 = null; el.classList.remove("drag");
    if (e.type === "pointerup" && p >= .9) fire(); else set(0);
  };
  el.addEventListener("pointerup", end); el.addEventListener("pointercancel", end);
  el.addEventListener("keydown", e => {
    const d = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
    if (!d) return;
    e.preventDefault(); set(Math.round(p * 10 + d) / 10); if (p === 1) fire();
  });
  return el;
}

/* result sheet, shared */
function resultSheet(){
  const hand = S.manual != null, s = cur(), test = testStep(s);
  let secs = hand ? results(S.step)[S.manual]?.sekunden ?? (test ? 0 : zielVon(s) ?? 0) : S.secs, clean = hand ? results(S.step)[S.manual]?.sauber ?? true : S.clean;
  /* nach dem Halten überlebt jede Änderung einen Neustart */
  const merk = () => { if (!hand) { S.secs = secs; S.clean = clean; persist(); } };
  const n = h("span", {class:"num"}, String(secs));
  const change = d => () => { secs = Math.max(0, secs + d); n.textContent = secs; merk(); };
  const q = test ? P("sec", "Zähl nur die Zeit mit sauberer Form.") : h("div", {class:"seg", role:"group", "aria-label":"Ausführung"}, ...["Sauber","Nicht sauber"].map((t,i) => btn("", t, e => {
    clean = i === 0; [...q.children].forEach(c => c.setAttribute("aria-pressed", String(c === e.currentTarget))); merk();
  }, {"aria-pressed":String((i === 0) === clean)})));
  /* solange der Schieber offen ist, gibt es kein Speichern */
  let slide;
  const entry = schmerz => ({gestoppt:hand ? null : Math.round(S.raw * 10) / 10, abzug:hand ? 0 : EXIT(), sekunden:secs, sauber:clean, schmerz});
  const store = btn("main", "Speichern", () => save(entry(false)));
  const back = btn("toggle glass", "Zurück", () => { slide.replaceWith(p); back.replaceWith(store); p.focus({preventScroll:true}); });
  const p = btn("toggle glass", "Schmerzen", () => {
    slide = painSlider(() => abort(() => eintragen(S.manual ?? S.set, entry(true))));
    p.replaceWith(slide); store.replaceWith(back); slide.focus({preventScroll:true});
  });
  return sheet("Ergebnis", [
    P("sec", s.name + (test ? ", Versuch " : ", Satz ") + ((S.manual ?? S.set) + 1) + ", Sekunden"),
    h("div", {class:"big"}, btn("round glass", "−", change(-1), {"aria-label":"Eine Sekunde weniger"}), n, btn("round glass", "+", change(1), {"aria-label":"Eine Sekunde mehr"})),
    hand ? null : P("sec", "Getippt nach " + Math.floor(S.raw) + " s, " + EXIT() + " s fürs Rauskommen abgezogen."),
    q, p, store
  ], hand ? () => { S.manual = null; render(); } : null);
}
/* halten: countdown, holding, result nach Timer */
function holdScreen(){
  const s = cur(), counting = S.phase === "countdown", holding = S.phase === "holding";
  const surface = h("div", {class:"surface"}), tint = h("div", {class:"tint"}), gloss = h("div", {class:"gloss"}), giant = h("span", {class:"giant num"}), real = h("p", {}, "Echtzeit"), netNum = h("span", {class:"num"}), net = h("p", {class:"net"}, netNum, "ohne Rauskommen"), hint = h("p", {class:"hint"});
  /* Test: keine Ziellinie, Höhe nach Skala, Gelb erst über dem anderen Versuch */
  const test = testStep(s), ziel = test ? null : zielVon(s), r = results(S.step);
  const fertig = ziel ? ziel + EXIT() : Infinity, puffer = "du hast " + EXIT() + " s Puffer";
  const n = test ? r.findIndex((x,k) => x && k !== S.set) : -1;
  const lastV = test ? r[n]?.sekunden : s.letzte?.[S.set], scale = test ? s.skala : ziel;
  const pct = t => Math.min(100, t / scale * 78), from = test && n < 0 ? 100 : pct(lastV ?? ziel); /* Gelb erst ab dem letzten Mal */
  /* nahe am Ziel oder darüber würden sich die Beschriftungen überdecken */
  const near = !test && lastV != null && lastV >= ziel * .9;
  const mark = lastV != null && !near ? h("div", {class:"line last", style:"top:" + Math.max(22, 100 - pct(lastV)) + "%" + (test ? ";padding-right:6px" : "")}, test ? "Versuch " + (n + 1) + ",\n" + lastV + " s" : "Letztes\nMal " + lastV + " s") : null;
  const ink = h("div", {class:"ink"},
    test ? null : h("div", {class:"line", style:"top:22%"}, "Ziel " + ziel + " s" + (near ? ", letztes Mal " + lastV + " s" : "")),
    mark, h("div", {class:"head"}, setLine()), figbox(figName(s)), h("div", {class:"readout"}, giant, real, net), hint);
  /* gleiche Form wie die Fläche, unten weiß (ändert bei multiply nichts), darüber gelb */
  tint.style.background = "linear-gradient(to top,#fff calc(32px + " + from + "*var(--hoch)),var(--accent) 0)";
  const paint = (t, fill = t) => {
    giant.textContent = Math.floor(t);
    netNum.textContent = Math.max(0, Math.floor(t - EXIT())) + " s";
    surface.style.height = tint.style.height = gloss.style.height = "calc(" + pct(fill) + "% + 32px)";
    if (holding) {
      if (t >= fertig && !S.ton) { S.ton = true; ton(); say("Ziel geschafft"); }
      hint.textContent = t >= fertig ? "Ziel geschafft. Komm ganz in Ruhe raus, " + puffer + ". Dann tippen." : "Komm erst raus, dann tippen.";
    }
  };
  if (counting) {
    giant.textContent = S.count; giant.classList.add("dim"); real.style.visibility = net.style.visibility = "hidden"; hint.textContent = ziel ? "Halte bis zum Ton. Danach ganz in Ruhe raus, " + puffer + ". Tippen bricht ab." : "Gleich geht's los. Tippen bricht ab.";
    ui.count = n => giant.textContent = n;
  } else {
    if (holding) paint(elapsed()); else paint(S.raw, S.secs);
    if (holding) ui.tick = paint;
  }
  const act = counting ? cancel : holding ? halt : null;
  return h(act ? "button" : "div", {type:act ? "button" : null, class:"tap", on:act, "aria-label":counting ? "Abbrechen" : holding ? "Stoppen" : null}, surface, ink, tint, gloss);
}

/* zeitachse */
/* erster Trainingstag ab diesem Datum */
function naechsterTag(ab){
  for (let k = 0; k < 14; k++) {
    const d = tagAm(plusTage(ab, k));
    if (!d.frei) return d;
  }
  return null;
}
function nextText(){
  const d = naechsterTag(plusTage(heute, 1));
  if (!d) return "";
  const test = d.minuten == null && d.schritte.some(testStep);
  const was = istLokal() && !test ? "Nächster Skill-Tag: " : "Nächstes Training: ";
  return was + LONG[wochentag(d.datum)] + ", " + (test ? "Starttest" : istLokal() ? new Intl.ListFormat("de").format(d.skill.split(", ")) : d.skill) + ".";
}
function timeline(day, steps){
  const tl = h("div", {class:"timeline" + (training() ? "" : " card glass")}), intro = !S.started;
  steps.forEach((s,i) => {
    const eigen = steps === STEPS, active = training() && i === S.step, isWarm = warmStep(s);
    const off = S.aborted != null ? i > S.aborted : S.finished && i >= S.step && !eintraege(s).some(r => r);
    const again = isWarm && eigen && i < S.step && !S.finished;
    if (eigen && entfaellt(i)) {
      /* steht die leichtere Stufe fest, verschwindet die höhere */
      const davor = steps.slice(0, i).findLast(q => testStep(q) && q.skill === s.skill);
      if (S.finished || done() || steps.indexOf(davor) < S.step) return;
      tl.append(h("div", {class:"row quiet blass"}, h("div", {class:"min"}), h("div", {class:"exline"}, h("div", {}, h("strong", {}, titel(s, steps)), h("div", {}, "Falls " + davor.stufe + " sitzt")), figbox(figName(s)))));
      return;
    }
    const text = [h("strong", {}, ...mitHilfe(titel(s, steps), !isWarm && !training() ? hilfe(figName(s), steps === STEPS ? i : null) : null)), h("div", {class:"num"}, off ? "entfällt" : eigen ? resultsText(s,i) : isWarm ? s.uebungen.length + " Übungen" : holdLine(s))];
    if (eigen && !active && (s.filmen || fuerListe(heute, s.name) || istMitglied() && T?.videos?.[s.name]) && eintraege(s).some(x => x && !x.vonTest && !x.schmerz)) text.push(h("div", {class:"pillen"}, videoPille(heute, s.name)));
    const content = active ? (isWarm ? warmTile(s,i) : tile(s,i))
      : !isWarm ? h("div", {class:"exline"}, h("div", {}, ...text), figbox(figName(s)))
      : again ? btn("warmrow", null, () => openSheet("warm:" + i, "warm" + i), {"data-key":"warm" + i})
      : h("div", {}, ...text);
    if (again && !active) content.append(...text);
    tl.append(h("div", {class:"row" + (active ? "" : intro ? " quiet intro" : " quiet")}, h("div", {class:"min"}, String(i && s.ab_minute === steps[i - 1].ab_minute ? "" : s.ab_minute ?? "")), content,
      !i && eigen && canStart() ? btn("startbtn", icon(h("s:path", {d:"M9 6.5v11l9-5.5z"})), begin, {"aria-label":"Training starten", "data-key":"start"}) : null));
  });
  if (day.danach) tl.append(h("div", {class:"row quiet" + (intro ? " intro" : ""), style:"min-height:44px"}, h("div", {class:"min"}, String(day.minuten ?? "")), h("div", {}, S.aborted != null ? day.danach + " entfällt" : "Danach " + day.danach)));
  return tl;
}
/* was heute noch einzutragen ist: die älteste fehlende Videoantwort und montags die Klimmzüge */
function offeneAngaben(){
  const o = offeneVideos(plan, trainings, heute)[0];
  const frage = T?.ende && T.ende !== "schmerz" && klimmzugFrage(plan, trainings, heute);
  const pillen = [
    o && videoPille(o.datum, o.uebung, {text:"Video prüfen: " + o.uebung}),
    frage && btn("pille glass", T.klimmzuege == null ? "Klimmzüge eintragen" : "Klimmzüge: " + T.klimmzuege, () => openSheet("klimmzuege", "klimmzuege"), {"data-key":"klimmzuege"})
  ].filter(Boolean);
  if (standFaellig()) pillen.push(btn("pille glass", "Stand eintragen", () => openSheet("stand", "stand"), {"data-key":"stand"}));
  return pillen.length ? [h("div", {class:"pillen"}, ...pillen)] : [];
}
/* so steht es nach allem, was bis heute eingetragen ist */
const standVon = name => skillStand(plan, trainings, name, plusTage(heute, 1));
/* Name des Trainingstags an Tagen ohne Skill */
const trainingsName = datum => datum < (plan.beginn ?? plan.start) ? null : (plan.frueher?.find(f => datum < f.bis)?.tage ?? plan.tage)[wochentag(datum)].danach;
const kraftZeilen = () => STEPS.filter(s => s.art === "halten" && s.leichter).filter(s => { const k = skillStand(plan, trainings, s.skill, heute); return k.kraft && !k.nachtest; })
  .map(s => P("sec", "Heute mit " + s.name + ". Ab " + s.saetze + " × " + plan.regeln.einstieg.leichter_bis + " Sekunden testest du " + (plan.pfade[s.skill].stufen[s.stufeNr - 1].uebung ?? s.stufe) + " neu."));
/* nach dem Training: was beim nächsten Mal kommt. Erst wenn die Videos von heute beantwortet sind */
function ausblickZeilen(){
  if (S.aborted != null || !(done() || S.finished)) return [];
  const ungeprueft = skill => STEPS.some(s => s.skill === skill && s.filmen && !T.videos?.[s.name] && eintraege(s).some(x => x && !x.vonTest && !x.schmerz));
  const skills = new Set((T?.saetze || []).filter(x => x.art !== "schmerz" && x.skill && !ungeprueft(x.skill)).map(x => x.skill));
  if (T?.klimmzuege != null) skills.add(Object.keys(plan.pfade).find(k => imPlan(k) && plan.pfade[k].stufen.some(s => s.klimmzuege)));
  return [...skills].flatMap(k => {
    const text = plan.pfade[k] && ausblick(standVon(k));
    return text ? [P("sec", k + ": " + text)] : [];
  });
}
function todayView(){
  const weh = () => btn("streak glass", "Schmerzen", () => openSheet("weh", "weh"), {"data-key":"weh"});
  const krank = istKrank(trainings, heute);
  /* wer heute schon trainiert hat, war nicht krank */
  const melden = training() || !krank && (T?.saetze.length || T?.ende) ? null
    : krank ? btn("pille glass gesund", "Bin gesund", () => openSheet("gesund", "krank"), {"data-key":"krank"})
    : btn("pille glass", "Bin krank", krankMelden, {"data-key":"krank"});
  const title = text => h("div", {class:"title"}, h("h2", {}, text), melden, training() ? weh() : streakChip());
  if (DAY.frei) {
    if (DAY.krank) return [title("Heute Pause"), P("sec", "Tipp auf „Bin gesund“, sobald es dir wieder gut geht."), ...offeneAngaben(), ...rankCard()];
    if (heute >= plan.start) return [...(DAY.krankBis
      ? [title("Heute Pause"), P("sec", "Nach Fieber geht es frühestens am " + langText(DAY.krankBis) + " weiter."), P("sec", nextText())]
      : [title("Heute " + (trainingsName(heute) || "frei")), P("sec", nextText())]), ...offeneAngaben(), ...rankCard()];
    const first = naechsterTag(plan.start);
    return [title("Heute frei"), P("sec", "Los geht es am " + langText(first?.datum ?? plan.start) + "."), ...(first ? [timeline(first, first.schritte)] : []), ...rankCard()];
  }
  const out = [title(S.aborted != null ? "Training abgebrochen" : S.finished && done() ? "Fertig für heute." : S.finished ? "Training beendet" : done() ? "Fertig für heute." : S.started ? "Training" : DAY.minuten == null || nurTest(DAY) ? "Heute Starttest" : "Heute, " + DAY.minuten + " Minuten")];
  if (training() && verloren.size) out.push(P("sec", standText()));
  const [made, total] = setCount();
  if (S.aborted != null) out.push(P("sec", schmerzText()));
  else if (done()) out.push(P("sec", "Alle Sätze sind eingetragen."));
  else if (S.finished) {
    const tests = STEPS.filter((s,i) => testStep(s) && !entfaellt(i));
    out.push(P("sec", total ? made + " von " + total + " Sätzen gemacht." : tests.filter(s => eintraege(s).some(x => x)).length + " von " + tests.length + " Übungen getestet."));
  } else {
    const kraft = kraftZeilen();
    if (kraft.length) out.push(...kraft);
    else if (S.step <= 1 && DAY.satz) out.push(P("sec", DAY.satz));
  }
  out.push(...ausblickZeilen());
  if (!training()) out.push(...offeneAngaben());
  out.push(timeline(DAY, STEPS), ...rankCard());
  return out;
}
const canStart = () => ui.page === "today" && !S.started && !DAY.frei && zaehlt(STEPS);
function home(){
  const root = h("div", {style:"position:absolute;inset:0"});
  const sc = h("div", {class:"screen " + ui.page + (training() ? " training" : "")});
  if (ui.page === "paths" && ui.skills) sc.append(h("div", {class:"title"}, btn("pille glass", "Zurück", () => skillsOeffnen(false), {"data-key":"zurueck"}), h("h2", {}, "Skills")), ...skillsView());
  else if (ui.page === "paths") sc.append(h("div", {class:"title"}, h("h2", {}, "Pfade"), btn("pille glass", "Skills", () => skillsOeffnen(true), {"data-key":"skills"}), BL.moeglich() ? btn("pille glass", "Bestenliste", () => { ui.listeSkill = ui.pick?.[0]; openSheet("liste", "liste"); }, {"data-key":"liste"}) : null), ...pathsView());
  else if (ui.page === "plan") sc.append(...planView());
  else sc.append(...todayView());
  if (!training()) sc.append(h("div", {class:"meta stand"}, btn("", standText(), () => openSheet("daten", "daten"), {"data-key":"daten", "data-stand":""})));
  root.append(sc, ...(training() ? [endButton()] : []));
  return root;
}
/* der einzige Weg aus dem Training; in der Pause gesperrt */
function endButton(){
  const rest = S.phase === "rest";
  const b = btn((done() ? "main go" : "toggle glass") + " endbtn", DAY.danach ? "Weiter mit " + DAY.danach + " " : "Training beenden", () => komplett() ? finish() : openSheet("end", "end"), {"data-key":"end", disabled:rest ? "" : null});
  if (rest || DAY.danach) b.append(h("small", {}, rest ? "erst nach der Pause" : "beendet das Training in der App"));
  return b;
}
function warmTile(s,i){
  const go = btn("main go", s.name + " öffnen", () => openSheet("warm:" + i, "warm" + i), {"data-key":"warm" + i});
  ui.mounted = () => go.scrollIntoView({block:"nearest"});
  return h("div", {class:"tile glass"}, h("h3", {}, s.name), P("sec", s.uebungen.length + " Übungen"), h("div", {style:"margin-top:10px"}, go));
}
function turnWeek(step, back){
  const w = clampWeek(ui.week + step);
  if (w === ui.week) return;
  ui.slide = w > ui.week ? "next" : "prev"; ui.week = w; ui.back = back; render();
}
const chevron = d => h("s:svg", {viewBox:"0 0 8 14", "aria-hidden":"true"}, h("s:path", {d}));
function planView(){
  const w = ui.week, now = clampWeek(weekNow()), ab = plan.vorschau && Math.floor(tageZwischen(plan.start, plan.vorschau.ab) / 7);
  const arrow = (step, key, label, path) => {
    const b = btn("arrow glass", null, () => turnWeek(step, key), {"data-key":key, "aria-label":label, disabled:(step < 0 ? w === 0 : w === weeks() - 1) ? "" : null});
    b.append(chevron(path)); return b;
  };
  const week = h("div", {class:"week " + ui.slide}, ...DAYS.map((_,d) => weekRow(w,d)));
  ui.slide = "";
  let from = null, swiped = false;
  week.addEventListener("pointerdown", e => { from = [e.clientX, e.clientY]; swiped = false; });
  week.addEventListener("pointermove", e => {
    if (!from || !e.buttons) return;
    const dx = e.clientX - from[0], dy = e.clientY - from[1];
    if (Math.abs(dx) > 50 && Math.abs(dx) > 1.5 * Math.abs(dy)) { from = null; swiped = true; turnWeek(dx < 0 ? 1 : -1); }
  });
  week.addEventListener("click", e => { if (swiped) { e.stopPropagation(); e.preventDefault(); } }, true);
  return [
    h("div", {class:"title"}, h("h2", {}, "KW " + isoWeek(dateOf(w,0))), arrow(-1, "prev", "Vorige Woche", "M7 1 1 7l6 6"), arrow(1, "next", "Nächste Woche", "M1 1l6 6-6 6")),
    h("p", {class:"sec"}, range(w), DAYS.some((_,d) => tagesplan(plan, trainings, isoOf(w,d), heute).vorschau) ? h("span", {class:"chip"}, "Vorschau") : null),
    week,
    w === now ? "" : btn("toggle glass", "Zu dieser Woche", () => turnWeek(now - w, "tab-plan"), {style:"width:100%;margin-top:10px"}),
    ab != null ? P("sec note", vorschauText(w < ab)) : ""
  ];
}
const inTagen = (tage, k) => !!tage?.some(t => t.schritte?.some(s => s.skill === k));
const imPlan = k => inTagen(plan.tage, k), geplant = k => inTagen(plan.vorschau?.tage, k);
/* Skills, die erst die Vorschau bringt */
const spaeter = () => Object.keys(plan.pfade).filter(k => geplant(k) && !imPlan(k));
function vorschauText(vorher){
  if (vorher || !plan.vorschau.hinweis) return spaeter().join(", ") + " startet frühestens am " + datumText(plan.vorschau.ab) + ".";
  return plan.vorschau.hinweis;
}
function weekRow(w,i){
  const datum = isoOf(w,i), d = tagAm(datum), isToday = datum === heute, past = datum < heute;
  const tag = h("span", {class:"tag"}, DAYS[wochentag(datum)] + " " + dateOf(w,i).getUTCDate() + ".", isToday ? h("small", {}, "Heute") : null);
  if (d.frei) return h("div", {class:"day free"}, tag, h("span", {}, d.krankBis || d.krank ? "Krank" : trainingsName(datum) || "Frei"));
  const holds = d.schritte.filter(s => s.art === "halten"), tests = d.schritte.filter(testStep);
  const nurTests = tests.length && !holds.length;
  const short = holds.map(s => tests.some(t => t.stufe === s.stufe) ? testName(s) : s.ziel_von != null && !s.leichter ? s.saetze + " × " + s.stufe : s.name).join(", ");
  const sub = nurTests ? tests.filter(s => !s.bedingt).map(s => s.name).join(", ") : !d.danach ? short : (short ? short + ", dann " : "Danach ") + d.danach;
  const file = trainingAm(datum), ende = file?.ende, ok = ende === "fertig" || ende === "schmerz";
  const miss = !ok && past && zaehlt(d.schritte) ? (ende || file?.saetze.length ? "früher beendet" : "verpasst") : null;
  const key = "day:" + w + ":" + i;
  const b = btn("day" + (isToday ? " today glass" : "") + (ok ? " done" : ""), null, () => openSheet(key, "day" + i), {"data-key":"day" + i, "aria-current":isToday ? "date" : null});
  const mark = chevron(ok ? "M1 7.500 3 10l4.500-6.500" : "M1 1l6 6-6 6");
  if (ok) { mark.removeAttribute("aria-hidden"); mark.setAttribute("role", "img"); mark.setAttribute("aria-label", "nach Plan"); }
  b.append(tag, h("span", {}, h("strong", {}, nurTests ? "Starttest" : d.skill), h("span", {class:"sec"}, sub)), h("span", {class:miss ? "faint" : "sec num"}, miss ?? (d.minuten ? d.minuten + " Min." : "")), mark);
  return b;
}
/* weiß bis zum Wert vom letzten Mal, gelb nur das Stück darüber */
function todayBar(secs, last, pct){
  const edge = secs > last ? parseFloat(pct(last)) / parseFloat(pct(secs)) * 100 + "%" : null;
  return h("i", {class:"now", style:"width:" + pct(secs) + (edge ? ";background:linear-gradient(90deg,#fff " + edge + ",var(--accent) " + edge + ")" : "")});
}
/* Fragezeichen neben dem Namen, öffnet die richtige Ausführung. i = Schritt von heute, falls die leichtere Form dran ist */
const hilfe = (figur, i) => plan.beschreibungen?.[figur] ? btn("hilfe", "?", () => openSheet("form:" + figur + ":" + (i ?? ""), "form" + figur + (i ?? "")), {"aria-label":"Ausführung " + NAMES[figur], "data-key":"form" + figur + (i ?? "")}) : null;
/* letztes Wort und ? brechen nicht getrennt um */
function mitHilfe(name, knopf){
  if (!knopf) return [name];
  const i = name.lastIndexOf(" ") + 1;
  return [name.slice(0, i), h("span", {class:"fest"}, name.slice(i), knopf)];
}
/* Welche Zeile der Beschreibung zu welchem Kontaktpunkt gehört, Reihenfolge wie in figure() */
const KONTAKTZEILE = {frogstand:["Hände","Arme"], lean:["Griff","Körper"], wallHandstand:["Hände","Körper"], handstand:["Hände"], hollow:["Rücken"],
  bentElbow:["Hände"], straddleElbow:["Hände"], fullElbow:["Hände"],
  ...Object.fromEntries(["flagVertical","flagTuck","flagStraddle","flagFull"].map(f => [f, ["Untere Hand","Obere Hand"]]))};
function formSheet(figur, i){
  const s = i === "" ? null : STEPS[+i];
  const paare = plan.beschreibungen[figur], zeilen = paare.map(([wo, wie]) => h("div", {}, h("dt", {}, wo), h("dd", {}, wie))), dl = h("dl", {class:"form"}, ...zeilen);
  const box = figbox(figur, true), svg = box.firstChild, {x, y, width, height} = svg.viewBox.baseVal;
  const welche = KONTAKTZEILE[figur] ?? (PARALLETTES.includes(figur) ? ["Griff"] : ["Arme"]), punkte = [];
  /* Einheiten der viewBox in CSS umgerechnet (preserveAspectRatio meet), stimmt so auch nach dem Drehen */
  const mass = d => d + " * min(" + 100 / width + "cqw, " + 100 / height + "cqh)", lage = d => "calc(50% + " + mass(d) + ")";
  svg.kontakte.forEach(([[px, py], name], k) => {
    const nr = paare.findIndex(([wo]) => wo === welche[k]), zeile = zeilen[nr];
    if (!zeile) return;
    const knopf = btn("punkt", "", () => {
      const an = knopf.getAttribute("aria-pressed") !== "true";
      punkte.forEach(b => b.setAttribute("aria-pressed", String(an && b === knopf)));
      zeilen.forEach(z => z.classList.toggle("an", an && z === zeile));
      dl.classList.toggle("wahl", an);
      zeile.scrollIntoView({block:"nearest"});
    }, {"aria-label":name[0].toUpperCase() + name.slice(1) + ": " + paare[nr][1], "aria-pressed":"false", style:"left:" + lage(px - x - width / 2) + ";top:" + lage(py - y - height / 2) + ";--ring:calc(" + mass(svg.ring) + ")"});
    punkte.push(knopf); box.append(knopf);
  });
  return sheet("Ausführung " + NAMES[figur], [
    h("h3", {}, NAMES[figur]), s?.leichter && s.name !== NAMES[figur] ? P("sec", "Heute leichter: " + s.name + ". Alles andere bleibt gleich.") : null,
    box, dl
  ], () => { ui.sheet = null; render(); });
}
function tile(s,i){
  const t = h("div", {class:"tile glass"}), test = testStep(s), ziel = test ? null : zielVon(s), r = results(i), label = test ? "Versuch " : "Satz ";
  t.append(h("header", {}, h("div", {}, h("h3", {}, ...mitHilfe(titel(s), hilfe(figName(s), i))), P("sec", test ? s.versuche + " Versuche" : "Stufe " + s.stufeNr + " von " + s.stufenVon + ", Ziel\u00a0" + ziel + "\u00a0s")), figbox(figName(s))));
  const max = test ? s.skala : ziel * 1.25, pct = v => Math.min(100, v / max * 100) + "%";
  for (let k = 0; k < anzahl(s); k++) {
    const x = r[k], last = test ? null : s.letzte?.[k];
    /* Gelb ab dem letzten Mal, ohne ein solches ab der Ziellinie; im Test ab dem anderen Versuch */
    const base = test ? r.find((y,j) => y && j !== k && j < k)?.sekunden ?? Infinity : last ?? ziel;
    const row = btn("setrow" + (test ? " versuch" : ""), null, () => enter(k), {"data-key":"set" + k, disabled:x?.vonTest ? "" : null,
      "aria-label":label + (k+1) + (x?.vonTest ? ", aus dem Test" : " eintragen") + (last != null ? ", letztes Mal " + last + " Sekunden" : "") + (x ? ", heute " + x.sekunden : "")});
    row.append(...(test ? [h("span", {class:"sec"}, label + (k+1))] : []),
      h("span", {class:"t"}, last != null ? h("i", {class:"ghost", style:"width:" + pct(last)}) : null, todayBar(x ? x.sekunden : 0, base, pct), test ? null : h("span", {class:"tick"}), x?.vonTest ? h("small", {class:"aus"}, "aus dem Test") : null),
      h("span", {class:"num"}, x ? x.sekunden + " s" : ""));
    t.append(row);
  }
  if (test) t.append(h("p", {class:"faint", style:"color:var(--sec)"}, s.hinweis));
  else t.append(s.hinweis ? h("p", {class:"faint", style:"color:var(--sec)"}, s.hinweis) : "", h("p", {class:"faint"}, (s.letzte?.some(v => v != null) ? "Grau ist letztes Mal. " : "") + "Zeile antippen, um Sekunden einzutragen. Für den Ton am Ziel das Handy laut stellen."));
  let go;
  if (S.phase === "rest") {
    const rest = h("span", {class:"num"}, String(S.rest)); ui.rest = x => rest.textContent = x;
    go = btn("main", "Weiter", skip);
    t.append(h("p", {style:"text-align:center;font-size:28px;margin:8px 0"}, "Pause ", rest, " s"), go);
  } else {
    go = btn("main go", label + (S.set + 1) + " starten", start);
    t.append(h("div", {style:"margin-top:10px"}, go));
  }
  if (test && r.some(x => x)) t.append(h("div", {style:"margin-top:8px"}, btn("main toggle glass", "Reicht, weiter", reicht, {style:"background:var(--glass);color:#fff"})));
  ui.mounted = () => go.scrollIntoView({block:"nearest"});
  return t;
}
function pathsView(){
  const detail = h("div", {class:"detail", "aria-live":"polite"});
  const bricks = [];
  const limit = s => s.aufstieg.saetze + " × " + s.aufstieg.sekunden + " s";
  const skills = sichtbar(), stand = Object.fromEntries(skills.map(name => [name, standVon(name)]));
  if (!skills.length) return [P("sec center", "Noch kein Skill ausgewählt.")];
  const status = (name,i) => {
    const {stufen} = plan.pfade[name], aktuell = jetzigeStufe(name, stand[name]);
    if (i < aktuell) return "Geschafft.";
    if (i === aktuell) return spaeter().includes(name) ? "Startet frühestens am " + datumText(plan.vorschau.ab) + "." : ["Hier bist du.", !stand[name].aufgestiegen && ausblick(stand[name])].filter(Boolean).join(" ");
    return "Noch gesperrt." + (stufen[i].bedingung ? " Offen: " + stufen[i].bedingung + "." : "");
  };
  /* zwei Tipps; jeder andere Baustein baut den Knopf neu und nimmt die Rückfrage zurück */
  const zurueck = (name, stufe) => {
    let sicher = false;
    const b = btn("pille glass", "Zurück auf diese Stufe", () => {
      if (!sicher) { sicher = true; b.textContent = "Wirklich zurück?"; return; }
      ergaenzen(heute, {stufen:{...T?.stufen, [name]:stufe}}); laden();
    });
    return h("div", {class:"pillen"}, b);
  };
  const pick = (name, i) => {
    ui.pick = [name, i];
    const p = plan.pfade[name], s = p.stufen[i];
    detail.replaceChildren(figbox(s.figur), h("h3", {}, ...mitHilfe(s.name, hilfe(s.figur))), P("", (i === p.stufen.length - 1 ? "Ziel: " : "Aufstieg ab ") + limit(s) + (s.vorlaeufig ? " (vorläufig)" : "")), P("sec", status(name, i)), ...(imPlan(name) && i < stand[name].nr - 1 ? [zurueck(name, s.name)] : []));
    bricks.forEach(([b, key]) => b.setAttribute("aria-pressed", String(key === name + i)));
  };
  /* ab vier Skills laufen die Türme im Kreis: dieselbe Reihe RUNDEN-mal, angesagt und per Tab erreichbar ist nur die mittlere */
  const kreis = skills.length > 3, n = skills.length;
  const towers = h("div", {class:kreis ? "towers" : "towers still"}, ...Array.from({length:kreis ? RUNDEN : 1}, (_,k) => skills.map(name => {
    const p = plan.pfade[name], kopie = kreis && k !== MITTE;
    const col = h("div", {class:"col", ...(kopie && {"aria-hidden":"true"})}, h("h3", {}, name), ...p.stufen.map((s,i) => {
      const aktuell = jetzigeStufe(name, stand[name]), state = i < aktuell ? "passed" : i === aktuell ? "current" : "locked";
      const b = btn("brick " + state + (i === p.stufen.length - 1 ? " goal" : ""), null, () => { pick(name, i); zeig("smooth"); }, {"aria-label":name + ": " + s.name + ", " + limit(s) + ". " + status(name, i), ...(kopie && {tabindex:"-1"})});
      /* Chrome holt halb sichtbare Türme beim Tabben nicht selbst ins Bild */
      b.addEventListener("focus", () => { if (b.matches(":focus-visible")) zeig("auto"); });
      b.append(h("span", {}, s.name));
      bricks.push([b, name + i]);
      return b;
    }));
    const zeig = behavior => kreis && col.scrollIntoView({inline:"nearest", block:"nearest", behavior:calm.matches ? "auto" : behavior});
    return col;
  })).flat());
  if (!skills.includes(ui.pick?.[0]) || !plan.pfade[ui.pick[0]].stufen[ui.pick[1]]) ui.pick = firstPick();
  pick(...ui.pick);
  if (kreis) {
    /* mit Nachkommastellen: offsetLeft rundet, über 40 Türme läuft das auseinander */
    const breite = () => towers.children[1].getBoundingClientRect().left - towers.children[0].getBoundingClientRect().left;
    /* welcher Turm links steht, als Zahl über alle Runden */
    const links = () => towers.scrollLeft / breite();
    towers.addEventListener("scroll", () => ui.links = Math.round(links()) % n);
    /* Steht die Ansicht, geht es ungesehen in die mittlere Runde zurück.
       shortcut: ohne scrollend (Safari vor 26.2) ist nach zehn Runden Schluss, sonst eigene Ruheerkennung bauen */
    towers.addEventListener("scrollend", () => {
      const turm = links(), k = Math.floor(Math.round(turm) / n);
      /* ein neuer Fingertipp meldet auch mitten im Einrasten scrollend: dann nicht springen */
      if (k !== MITTE && Math.abs(turm - Math.round(turm)) < .02) towers.scrollLeft += (MITTE - k) * n * breite();
    });
    /* nach dem Neuzeichnen dieselbe Stelle, der gewählte Turm immer im Bild */
    ui.mounted = () => {
      const j = skills.indexOf(ui.pick[0]);
      if (ui.links == null || (j - ui.links + n) % n > 2) ui.links = j;
      towers.scrollLeft = (MITTE * n + ui.links % n) * breite();
    };
  }
  return [detail, h("div", {class:"rahmen"}, towers)];
}
const RUNDEN = 21, MITTE = 10;
/* Index der Stufe, auf der man steht; nach dem Ziel liegen alle dahinter */
const jetzigeStufe = (name, stand) => stand.geschafft ? plan.pfade[name].stufen.length : stand.nr - 1;
/* Türme gibt es nur für das, was man übt, demnächst übt oder geschafft hat */
const sichtbar = () => Object.keys(plan.pfade).filter(k => imPlan(k) || geplant(k) || standVon(k).geschafft);
const firstPick = () => {
  const skills = sichtbar(), name = skills.find(imPlan) ?? skills[0];
  return name && [name, Math.min(jetzigeStufe(name, standVon(name)), plan.pfade[name].stufen.length - 1)];
};

/* Skills wählen und aufhören. ui.skills hält die Vormerkungen, bis gespeichert ist */
const und = a => new Intl.ListFormat("de").format(a);
const aktuelleSkills = () => istLokal() ? einrichtungLesen().skills : Object.keys(PFADE).filter(k => plan.pfade[k] && (imPlan(k) || geplant(k)));
const fertigeSkills = () => Object.keys(PFADE).filter(k => plan.pfade[k] && standVon(k).geschafft);
function wechsel(){
  const aktuell = aktuelleSkills(), fertig = fertigeSkills(), {weg, dazu} = ui.skills;
  return {aktuell, fertig, weg:[...weg], dazu:[...dazu], besetzt:[...aktuell.filter(k => !fertig.includes(k) && !weg.has(k)), ...dazu]};
}
function skillsOeffnen(an){
  view.querySelector(".screen").scrollTop = 0;
  ui.skills = an ? {weg:new Set(), dazu:new Set(), meldung:""} : null;
  ui.back = an ? "zurueck" : "skills"; render();
}
function skillsView(){
  const {weg, dazu, meldung} = ui.skills, {aktuell, fertig, besetzt} = wechsel();
  const alle = Object.keys(PFADE), gleich = (a, b) => !!PFADE[a].schwer === !!PFADE[b].schwer;
  /* zählt nach jeder Änderung neu, "besetzt" ist der Stand beim Zeichnen */
  const anzahlIn = k => wechsel().besetzt.filter(x => gleich(x, k)).length;
  const waehlen = (k, an) => { an(); ui.skills.meldung = ""; ui.back = "zeile" + k; render(); };
  const zeile = k => {
    const ziel = (plan.pfade[k] ?? PFADE[k]).stufen.at(-1), geschafft = fertig.includes(k), dran = aktuell.includes(k);
    const an = dazu.has(k), zu = !dran && !an && belegtVoll(besetzt, k);
    const inhalt = [h("div", {class:"figbox", "aria-hidden":"true"}, figure(PFADE[k].stufen[0].figur)),
      h("span", {class:"mitte"}, h("b", {}, k), h("small", {}, dran || geschafft ? "Ziel: " + ziel.name + (ziel.aufstieg.saetze > 1 ? ", " + ziel.aufstieg.saetze + "\u00a0×\u00a0" + ziel.aufstieg.sekunden + "\u00a0s" : "") : PFADE[k].braucht)),
      h("span", {class:"stand"}, geschafft ? "Geschafft" : dran ? (weg.has(k) ? "Hörst du auf" : "Übst du") : an ? "Ausgewählt" : zu ? "" : "Auswählen")];
    if (geschafft) return h("div", {class:"zeile passed"}, ...inhalt);
    const b = dran ? btn("zeile uebt glass", null, () => waehlen(k, () => {
      if (!weg.delete(k)) return weg.add(k);
      /* der Platz ist wieder belegt: die zuletzt gewählten fallen zurück */
      for (const x of [...dazu].reverse()) if (gleich(x, k) && anzahlIn(k) > PLATZ[PFADE[k].schwer ? "schwer" : "leicht"]) dazu.delete(x);
    }), {"aria-pressed":String(weg.has(k)), "data-key":"zeile" + k})
      : btn("zeile glass", null, () => waehlen(k, () => { if (!dazu.delete(k) && !zu) dazu.add(k); }), {"aria-pressed":String(an), "aria-disabled":String(zu), "data-key":"zeile" + k});
    b.append(...inhalt);
    return b;
  };
  const gruppe = (titel, schwer) => {
    const liste = alle.filter(k => !!PFADE[k].schwer === schwer), platz = PLATZ[schwer ? "schwer" : "leicht"];
    return h("div", {role:"group", "aria-label":titel}, h("h3", {class:"gruppe"}, titel, h("span", {}, besetzt.filter(k => !!PFADE[k].schwer === schwer).length + " von " + platz + " belegt")), ...liste.map(zeile));
  };
  const frei = alle.some(k => !belegtVoll(besetzt, k));
  const out = [P("sec satz", frei || dazu.size ? "Such dir etwas aus. Danach bleibst du dabei, bis du das Ziel erreicht hast." : "Ein Platz wird frei, sobald du ein Ziel erreichst. Willst du mit einem Skill aufhören, tipp ihn an."),
    gruppe("Schwer", true), gruppe("Leicht", false)];
  if (weg.size || dazu.size) {
    const leer = !neueSkills(wechsel()).length;
    out.push(h("div", {class:"haupt"}, leer ? P("sec center", "Ein Skill muss bleiben.") : null, meldung ? h("p", {class:"center", role:"status"}, meldung) : null,
      btn("main", dazu.size ? "Damit starten" : "Aufhören", () => weg.size ? openSheet("aufhoeren", "speichern") : skillsSpeichern(), {"data-key":"speichern", disabled:leer ? "" : null})));
  }
  return out;
}
function aufhoerenSheet(){
  const namen = und([...ui.skills.weg]);
  return sheet("Mit " + namen + " aufhören?", [h("h3", {}, "Mit " + namen + " aufhören?"), P("sec", "Du hast das Ziel noch nicht erreicht. Dein Stand bleibt gespeichert, falls du wieder anfängst."),
    btn("main", "Ja, aufhören", () => { sheetEl.close(); skillsSpeichern(); }), btn("quietbtn", "Weiter üben", () => sheetEl.close())],
    () => { ui.sheet = null; render(); });
}
function skillsSpeichern(){
  /* über Mitternacht offen geblieben: nichts in den alten Tag schreiben */
  if (ortsdatum() !== heute) return laden();
  const w = wechsel(), skills = neueSkills(w), neu = w.dazu[0];
  if (istLokal()) {
    const e = einrichtungLesen(), tage = Object.entries(e.tage).map(([tag, name]) => ({tag:+tag, name}));
    const fehler = einrichten({skills, belegung:verteile(skills, tage, e.belegung).plan}, false, "paths");
    if (fehler) { ui.skills.meldung = fehler; return render(); }
  } else {
    /* eine zweite Wahl nach dem Training gilt erst ab morgen, die von heute früh bleibt dann stehen */
    const ab = giltAb();
    ergaenzen(heute, {auswahl:[...[].concat(trainingAm(heute)?.auswahl ?? []).filter(a => a?.ab !== ab), {ab, skills}]});
    ableiten(); laden();
  }
  view.querySelector(".screen").scrollTop = 0;
  ui.skills = null; ui.links = null;
  ui.pick = neu ? [neu, jetzigeStufe(neu, standVon(neu))] : firstPick();
  render();
}

/* shell */
const app = document.getElementById("app"), view = h("div", {id:"view"});
/* die Leiste wird nur einmal gebaut, sonst kann die Auswahl nicht gleiten */
const icon = (...shapes) => h("s:svg", {viewBox:"0 0 24 24", "aria-hidden":"true"}, ...shapes);
const dot = y => h("s:circle", {cx:12, cy:y, r:2.5, style:"fill:currentColor"});
const block = (x,y,width) => h("s:rect", {x, y, width, height:5, rx:1.5});
const tab = (page, text, image) => {
  const go = () => {
    view.querySelector(".screen").scrollTop = 0;
    if (page === "plan") ui.week = clampWeek(weekNow());
    if (page === "paths") { ui.pick = firstPick(); ui.links = null; }
    ui.skills = null; ui.page = page; render();
  };
  const b = btn("", null, go, {"data-page":page});
  b.go = go; b.setAttribute("data-key", "tab-" + page); b.append(image, text); return b;
};
const PAGES = ["today","plan","paths"];
const pill = h("span", {class:"pill"});
const nav = h("nav", {class:"nav"}, pill,
  tab("today", "Heute", icon(h("s:path", {d:"M12 3v18"}), dot(5), dot(12), dot(19))),
  tab("plan", "Plan", icon(h("s:rect", {x:4, y:5, width:16, height:15.5, rx:3}), h("s:path", {d:"M4 10h16M8.5 3v4M15.5 3v4"}))),
  tab("paths", "Pfade", icon(block(3,16,18), block(5.5,9.5,13), block(8,3,8))));
const tabs = [...nav.querySelectorAll("button")];
const lensRow = () => h("span", {class:"tabrow"}, ...tabs.map(b => h("span", {}, ...[...b.childNodes].map(n => n.cloneNode(true)))));
/* RINGS Ringe zu je RIM px um die Mitte (der letzte Eintrag), von außen nach innen */
const RINGS = 8, RIM = 1.5;
const rings = Array.from({length:RINGS + 1}, () => h("span", {}, lensRow()));
const lens = h("span", {class:"lens", "aria-hidden":"true", hidden:""}, ...rings);
nav.prepend(h("span", {class:"bar", "aria-hidden":"true"})); nav.append(lens);
app.append(view, nav);
/* Die Markierung: Position x (Mitte in der Leiste) und Abheben l hängen an Federn, jederzeit umlenkbar */
const calm = matchMedia("(prefers-reduced-motion:reduce)");
let x = null, vx = 0, l = 0, vl = 0, finger = null, settling = false, frame = 0, last = null;
const cellW = () => (nav.offsetWidth - 8) / 3, center = i => 4 + cellW() * (i + .5);
function aim(){
  if (!finger) return center(PAGES.indexOf(ui.page));
  const lo = center(0), hi = center(2), p = finger.x;
  return p < lo ? lo - Math.min(10, (lo - p) * .25) : p > hi ? hi + Math.min(10, (p - hi) * .25) : p;
}
/* Pillenform als Pfad, für die Ringe und das Loch in den Reitern */
function capsule(L, T, w, height){
  const r = height / 2;
  return "M" + (L + r) + " " + T + "H" + (L + w - r) + "A" + r + " " + r + " 0 0 1 " + (L + w - r) + " " + (T + height) + "H" + (L + r) + "A" + r + " " + r + " 0 0 1 " + (L + r) + " " + T + "Z";
}
function draw(){
  const cell = cellW(), s = Math.min(1, Math.abs(vx) / 1400);
  const w = cell * (1 + .15 * l) * (1 + .3 * s * l), height = (54 + 22 * l) * (1 - .15 * s * l), left = x - w/2, top = 31 - height/2, up = l > .005;
  pill.style.transform = "translateX(" + (x - 4 - cell/2) + "px)";
  pill.style.opacity = up ? Math.max(0, 1 - l * 2) : "";
  nav.style.transform = up ? "scale(" + (1 + .03 * l) + ")" : "";
  lens.hidden = !up; nav.classList.toggle("lift", up);
  if (up) {
    lens.style.cssText = "width:" + w + "px;height:" + height + "px;transform:translate(" + left + "px," + top + "px);--l:" + Math.min(1, l);
    rings.forEach((ring, i) => {
      /* außen 1:1, so schließt der Inhalt an die echten Reiter an; innen 1.2 */
      const k = 1 + .2 * l * i / RINGS, d = i * RIM, row = ring.firstChild;
      ring.style.clipPath = "path(evenodd,'" + capsule(d, d, w - 2*d, height - 2*d) + (i < RINGS ? capsule(d + RIM, d + RIM, w - 2*(d + RIM), height - 2*(d + RIM)) : "") + "')";
      row.style.width = nav.offsetWidth + "px";
      row.style.transform = "translate(" + (w/2 - k * x) + "px," + (height/2 - k * 31) + "px) scale(" + k + ")";
    });
  }
  /* die echten Reiter bekommen ein Loch in Lupenform, sonst sieht man alles doppelt */
  tabs.forEach(b => {
    const L = left - b.offsetLeft, T = top - b.offsetTop;
    b.style.clipPath = up ? "path(evenodd,'M-99 -99H999V999H-99Z" + capsule(L, T, w, height) + "')" : "";
  });
}
function tick(now){
  let dt = last == null ? 1/60 : Math.min((now - last) / 1000, 1/30);
  last = now;
  const to = aim(), [k, c] = finger ? [700, 48] : [380, 27];
  if (settling && Math.abs(x - to) < 8) settling = false;
  const up = finger || settling ? 1 : 0;
  for (; dt > 0; dt -= 1/240) {
    const d = Math.min(dt, 1/240);
    vx += (k * (to - x) - c * vx) * d; x += vx * d;
    vl += (420 * (up - l) - 41 * vl) * d; l += vl * d;
  }
  const rest = !settling && Math.abs(to - x) < .3 && Math.abs(vx) < 4 && Math.abs(up - l) < .004 && Math.abs(vl) < .05;
  if (rest) { x = to; l = up; vx = vl = 0; last = null; }
  draw();
  frame = rest ? 0 : requestAnimationFrame(tick);
}
const wake = () => { frame ||= requestAnimationFrame(tick); };
/* nach render(), Größenänderung: versteckt, neu oder ohne Bewegung sitzt die Pille sofort, sonst gleitet sie */
function place(){
  if (nav.hidden || x == null || calm.matches) {
    cancelAnimationFrame(frame); frame = 0; last = finger = null; settling = false; vx = l = vl = 0;
    if (nav.hidden) { x = null; lens.hidden = true; nav.style.transform = pill.style.opacity = ""; nav.classList.remove("lift"); tabs.forEach(b => b.style.clipPath = ""); return; }
    x = center(PAGES.indexOf(ui.page)); draw();
  } else wake();
}
/* Finger in Koordinaten der unvergrößerten Leiste */
const local = e => { const r = nav.getBoundingClientRect(); return (e.clientX - r.left - r.width/2) * nav.offsetWidth / r.width + nav.offsetWidth/2; };
let released = -1e9;
nav.addEventListener("pointerdown", e => {
  if (!e.isPrimary || e.button || calm.matches) return;
  nav.setPointerCapture(e.pointerId); finger = {id:e.pointerId, x:local(e)}; wake();
});
nav.addEventListener("pointermove", e => { if (finger?.id === e.pointerId) { finger.x = local(e); wake(); } });
const drop = e => {
  if (finger?.id !== e.pointerId) return;
  const i = Math.max(0, Math.min(2, Math.floor((local(e) - 4) / cellW())));
  finger = null; settling = true; released = e.timeStamp; wake();
  if (e.type === "pointerup") tabs[i].go();
};
nav.addEventListener("pointerup", drop); nav.addEventListener("pointercancel", drop);
/* der Klick nach der Geste darf nicht noch einmal wechseln; Tastatur und VoiceOver (detail 0) gehen durch */
nav.addEventListener("click", e => { if (e.detail && e.timeStamp - released < 400) e.stopPropagation(); }, true);
addEventListener("resize", () => { x = null; place(); });
/* sonst verschluckt iOS Safari den ersten Tipp nach dem Wegwischen eines Blatts */
app.addEventListener("pointerdown", () => {});
let sheetEl = null, sheetKey = null;
/* Trainingsfenster: wächst aus der Tageskarte und zieht sich zum Reiter "Heute" zusammen.
   Animiert werden nur #view selbst und Kopien daneben, render() darf also jederzeit dazwischen. */
let layers = [], anims = [];
function endZoom(){ anims.forEach(a => a.cancel()); layers.forEach(e => e.remove()); anims = []; layers = []; view.classList.remove("win"); }
/* stumme Kopie ohne IDs und data-key; null bei reduzierter Bewegung */
function snapshot(cls, ...els){
  endZoom();
  if (matchMedia("(prefers-reduced-motion:reduce)").matches) return null;
  const c = h("div", {class:cls, "aria-hidden":"true", inert:""}, ...els.filter(Boolean).map(e => e.cloneNode(true)));
  c.querySelector(".scrim")?.classList.add("closing"); /* die Kopie zählt nicht als offenes Blatt */
  c.querySelectorAll("[id],[data-key]").forEach(e => { e.removeAttribute("id"); e.removeAttribute("data-key"); });
  c.scroll = view.querySelector(".screen")?.scrollTop || 0;
  c.sheetScroll = sheetEl?.firstChild.scrollTop || 0;
  return c;
}
function layer(e, before){ app.insertBefore(e, before || null); layers.push(e); const sc = e.querySelector(".screen"); if (sc) sc.scrollTop = e.scroll; const sh = e.querySelector(".sheet"); if (sh) sh.scrollTop = e.sheetScroll; }
function move(e, frames, extra){ const a = e.animate(frames, {duration:650, easing:"cubic-bezier(.4,0,.1,1)", fill:"forwards", ...extra}); anims.push(a); return a; }
/* clip-path von Rechteck r bis Vollbild; s gleicht die Skalierung aus, damit der Ausschnitt auf r liegt */
function frames(r, radius, scale){
  const a = app.getBoundingClientRect(), W = a.width, H = a.height;
  return [0, .9, 1].map(p => {
    const s = scale + (1 - scale) * p, mix = (from, to) => from + (to - from) * p;
    const x = v => W/2 + (v - W/2) / s, y = v => H/2 + (v - H/2) / s;
    const l = mix(r.left - a.left, 0), t = mix(r.top - a.top, 0), rt = mix(r.right - a.left, W), b = mix(r.bottom - a.top, H);
    const edge = p === 1 ? [0,0,0,0] : [y(t), W - x(rt), H - y(b), x(l)];
    return {offset:p, clipPath:"inset(" + edge.map(v => v + "px").join(" ") + " round " + (p === 1 ? 0 : p ? 32 : radius / s) + "px)", transform:"scale(" + s + ")", backgroundColor:p === 1 ? "#000" : p ? "#1c1c1e" : "#141416"}; /* Start in Kartenfarbe, dann heller als der Grund, sonst sieht man das Fenster nicht wachsen */
  });
}
const AWAY = {transform:"scale(.88)", filter:"brightness(.45)"}, HERE = {transform:"none", filter:"none"};
function zoomIn(r, behind, copy, then){
  view.classList.add("win"); layer(behind, view); layer(copy);
  move(view, frames(r, 28, .92), {fill:"none"}).onfinish = () => { endZoom(); then(); };
  move(behind, [HERE, AWAY]);
  /* nacheinander statt übereinander, sonst stehen zwei Texte ineinander */
  move(copy, [{opacity:1}, {opacity:0}], {duration:160, easing:"linear"});
  move(view.firstChild, [{opacity:0}, {opacity:0, offset:.3}, {opacity:1}], {duration:340, easing:"linear", fill:"none"});
}
function zoomOut(win){
  layer(win);
  const to = nav.querySelector('[data-page="today"]').getBoundingClientRect();
  /* Inhalt schrumpft gleichmäßig mit, oben bündig: nur ein Ausschnitt wäre Schwarz auf Schwarz und unsichtbar */
  const a = app.getBoundingClientRect(), k = to.width / a.width;
  move(win, [0, .1, 1].map(p => {
    const s = 1 + (k - 1) * p, height = a.height + (to.height - a.height) * p;
    return {offset:p, transform:"translate(" + (to.left - a.left) * p + "px," + (to.top - a.top) * p + "px) scale(" + s + ")",
      clipPath:"inset(0px 0px " + (a.height - height / s) + "px 0px round " + (p === 1 ? 27 / s : p ? 32 : 0) + "px)", backgroundColor:p ? "#1c1c1e" : "#000"};
  })).onfinish = endZoom;
  move(win, [{opacity:1}, {opacity:1, offset:.3}, {opacity:0}], {easing:"linear"});
  move(view, [AWAY, HERE], {fill:"none"});
}

/* das Blatt bleibt beim Neuzeichnen stehen, damit es nicht neu hereingleitet */
function syncSheet(){
  const key = S.manual != null ? "hand" + S.manual : S.phase === "result" ? "result" : ui.sheet;
  if (key === sheetKey) return false;
  sheetEl?.remove(); sheetKey = key;
  const [kind, a, b] = (key || "").split(":");
  sheetEl = !key ? null : kind === "aufhoeren" ? aufhoerenSheet() : kind === "warm" ? warmSheet(+a) : kind === "day" ? daySheet(+a, +b) : kind === "streak" ? streakSheet() : kind === "daten" ? datenSheet() : kind === "end" ? endSheet() : kind === "weh" ? wehSheet() : kind === "gesund" ? gesundSheet() : kind === "liste" ? listeSheet() : kind === "mitmachen" ? mitmachenSheet() : kind === "frage" ? frageSheet() : kind === "neu" ? neuesSheet() : kind === "klimmzuege" ? klimmzugSheet() : kind === "video" ? videoSheet(a, key.split(":").slice(2).join(":")) : kind === "umzug" ? E.verschieben(+a) : kind === "uebernehmen" ? uebernehmenSheet() : kind === "stand" ? standSheet() : kind === "leer" ? leerSheet() : kind === "form" ? formSheet(a, b) : resultSheet();
  if (sheetEl) {
    app.append(sheetEl);
    const box = sheetEl.firstChild;
    if (sheetEl.close) box.style.touchAction = box.scrollHeight > box.clientHeight ? "pan-y" : "none";
  }
  return true;
}
function setupScreen(){
  const feld = h("input", {type:"password", class:"feld glass", autocomplete:"off", autocapitalize:"off", autocorrect:"off", spellcheck:"false", "aria-label":"Schlüssel", placeholder:"Schlüssel"});
  const meldung = h("p", {class:"sec center", role:"status"});
  const TEXT = {
    "kein-zugriff":"Kein Zugriff auf statik-daten. Wähle beim Schlüssel genau dieses Repo aus.",
    "nur-lesen":"Der Schlüssel darf nur lesen. Stell Contents auf „Read and write“.",
    "token-ungueltig":"Der Schlüssel ist ungültig oder abgelaufen.",
    offline:"Keine Verbindung. Versuch es gleich noch einmal.",
    fehler:"Das hat nicht geklappt. Versuch es später noch einmal."
  };
  const verbinden = async () => {
    if (knopf.disabled) return;
    let zurueck;
    /* ein vorhandener, geprüfter Schlüssel darf das Zeichen nie bekommen */
    const neu = !hatSchluessel();
    try { zurueck = tokenSetzen(feld.value); } catch { meldung.textContent = "Das ist kein passender Schlüssel. Er beginnt mit github_pat_."; return; }
    if (neu) try { localStorage.setItem(UNGEPRUEFT, "1"); } catch {}
    knopf.disabled = weg.disabled = true; meldung.textContent = "Verbinde …";
    let r = await verbindungPruefen();
    if (r === "ok") {
      localStorage.removeItem(UNGEPRUEFT);
      const geladen = await planLaden(pruefen);
      if (geladen.plan && !geladen.fehler) {
        const t = await trainingsLaden();
        feld.value = ""; basis = geladen.plan; trainings = t.trainings; ableiten(); schluessel = false; ui.setup = false; laden(); abgleichen(); return;
      }
      r = "fehler";
    }
    zurueck(); if (!hatSchluessel()) localStorage.removeItem(UNGEPRUEFT);
    knopf.disabled = weg.disabled = false; meldung.textContent = TEXT[r] ?? TEXT.fehler;
  };
  const knopf = btn("main", "Verbinden", verbinden);
  feld.addEventListener("keydown", e => { if (e.key === "Enter") verbinden(); });
  /* iOS: die App vom Home-Bildschirm hat einen eigenen Speicher, ein Schlüssel im Safari-Tab hilft ihr nicht */
  const imTab = navigator.standalone === false && navigator.maxTouchPoints > 0;
  const weg = btn("toggle glass", "Zurück", () => {
    ui.setup = false;
    if (plan) return laden();
    tokenLoeschen(); localStorage.removeItem(UNGEPRUEFT); aufbauen(false);
  });
  /* ohne Plan darf "Zurück" nur einen nie geprüften Schlüssel löschen */
  const darfZurueck = plan || !hatSchluessel() || localStorage.getItem(UNGEPRUEFT);
  return h("div", {class:"screen setup"}, h("h2", {}, "Statik verbinden"),
    imTab ? P("sec", "Leg Statik zuerst auf den Home-Bildschirm: Tipp links neben der Adresse auf das Menü, dann auf „Teilen“, „Mehr anzeigen“ und „Zum Home-Bildschirm“. Öffne die App von dort und verbinde sie erst dann. Was du hier in Safari einträgst, sieht sie nicht.") : null,
    P("sec", "Füge den Schlüssel ein, den du auf GitHub für statik-daten erzeugt hast. Er bleibt auf diesem Gerät."),
    feld, knopf, meldung, darfZurueck ? weg : null);
}
/* Mit GitHub sichern: ein Schritt je Ansicht. Ohne Plan ist es ein neues Handy, dann wird geholt */
const GH_FEHLER = {offline:"Keine Verbindung. Versuch es gleich noch einmal.", oeffentlich:"Dein Repo statik-trainings ist öffentlich. Stell es auf privat.", speicher:"Der Speicher ist voll.", fehler:"Das hat nicht geklappt. Versuch es später noch einmal."};
/* gh bleibt dasselbe Objekt, solange der Bildschirm offen ist: daran erkennen Antworten, ob sie noch gelten */
function ghZeigen(neu){ Object.assign(gh, {meldung:""}, neu); if (ui.setup === "github") render(); ghTakt(); }
function ghOeffnen(){
  const offen = anmeldungOffen();
  gh = {}; ui.setup = "github"; ui.sheet = null;
  ghZeigen(offen ? {schritt:2, ...offen} : {schritt:1});
}
/* auch die Anmeldung endet hier, sonst öffnete jeder Start den Bildschirm wieder */
/* ohne Plan kann eben die Einrichtung von GitHub gekommen sein: neu aufbauen */
function ghZurueck(){ clearTimeout(ghUhr); anmeldungAbbrechen(); gh = null; ui.setup = false; if (plan) laden(); else aufbauen(false); }
/* solange die Seite sichtbar ist, jede Sekunde fragen; den Takt von GitHub hält anmeldungPruefen ein */
function ghTakt(){
  clearTimeout(ghUhr);
  if (ui.setup === "github" && gh.schritt === 2 && !gh.ende) ghUhr = setTimeout(ghNachsehen, 1000);
}
let ghLaeuft = false;
async function ghNachsehen(){
  if (ui.setup !== "github" || document.visibilityState !== "visible") return;
  if (ghLaeuft) return ghTakt();
  /* verbunden, das Holen läuft: ein zweites Einrichten brächte „Zurück“ mittendrin wieder */
  if (gh.schritt === 3) return gh.was?.art === "ok" ? undefined : ghEinrichten();
  if (gh.schritt !== 2 || gh.ende) return;
  const sitzung = gh;
  ghLaeuft = true;
  const r = await anmeldungPruefen().catch(() => "fehler");
  ghLaeuft = false;
  if (ui.setup !== "github" || gh !== sitzung) return ghTakt();
  if (r === null) return ghTakt();
  if (r === "ok") { ghZeigen({schritt:3, was:null}); return ghEinrichten(); }
  const ende = {abgelaufen:"Der Code ist abgelaufen.", abgelehnt:"Die Anmeldung wurde abgelehnt.", fehler:GH_FEHLER.fehler}[r];
  if (ende && !anmeldungOffen()) return ghZeigen({ende});
  /* der Code gilt noch: weiterfragen */
  const meldung = r === "offline" || r === "fehler" ? GH_FEHLER[r] : "";
  if (meldung !== gh.meldung) ghZeigen({meldung}); else ghTakt();
}
async function ghAnmelden(){
  const sitzung = gh;
  try {
    const a = await anmeldungStarten();
    if (gh === sitzung) ghZeigen({schritt:2, ...a, ende:null});
  } catch (f) {
    if (gh === sitzung) ghZeigen({schritt:1, ende:null, meldung:GH_FEHLER[f.art] ?? GH_FEHLER.fehler});
  }
}
async function ghEinrichten(){
  if (ghLaeuft) return;
  const sitzung = gh;
  ghLaeuft = true;
  const r = await zugangEinrichten().catch(() => ({art:"fehler"}));
  ghLaeuft = false;
  if (ui.setup !== "github" || gh !== sitzung) return;
  if (r.art === "ok") return ghFertig(r.stand);
  if (r.art === "token") { anmeldungAbbrechen(); return ghZeigen({schritt:1, meldung:"Melde dich noch einmal an."}); }
  ghZeigen({was:r, meldung:GH_FEHLER[r.art] ?? ""});
}
async function ghFertig(stand){
  const sitzung = gh;
  clearTimeout(ghUhr);
  ghZeigen({was:{art:"ok"}});
  let geholt = null;
  if (!plan) {
    geholt = await githubLaden().catch(() => ({fehler:{}}));
    if (gh !== sitzung) return;
    if (geholt.fehler) return ghZeigen({was:{art:"fehler"}, meldung:GH_FEHLER[geholt.fehler.art] ?? GH_FEHLER.fehler});
  }
  ghStand = stand ?? null;
  gh = null; ui.setup = false; E.vergessen(); aufbauen(false);
  if (!plan) { ui.eingelesen = null; ui.geholt = geholt?.trainings ?? 0; return openSheet("leer", null); }
  if (geholt?.trainings != null) ui.eingelesen = geholt.trainings + (geholt.trainings === 1 ? " Training von GitHub geholt." : " Trainings von GitHub geholt.");
  openSheet("daten", "daten");
  abgleichen();
}
function ghScreen(){
  const link = (klasse, text, href, extra = {}) => h("a", {class:klasse, href, target:"_blank", rel:"noopener", ...extra}, text);
  const status = text => h("p", {class:"sec center", role:"status"}, text);
  let kids;
  if (gh.schritt === 1) {
    const los = btn("main", "Bei GitHub anmelden", () => { los.disabled = true; ghAnmelden(); });
    kids = [P("sec", "Deine Trainings liegen dann zusätzlich in einem privaten Repo in deinem GitHub-Konto. Mit einem neuen Handy holst du sie dir zurück."),
      los, link("quietbtn link", "Noch kein Konto? Hier anlegen", "https://github.com/signup"), status(gh.meldung),
      P("faint center", "Die Anmeldung läuft über einen kleinen Server von Statik. Er speichert davon nichts.")];
  } else if (gh.schritt === 2) {
    kids = gh.ende ? [status(gh.ende), btn("main", "Neuen Code holen", () => { anmeldungAbbrechen(); ghAnmelden(); })]
      : [h("p", {class:"code"}, gh.code), P("sec center", "Gib diesen Code auf GitHub ein und komm danach hierher zurück."),
        /* Kopieren im selben Tipp; scheitert es, steht der Code ja da */
        link("main link", "Code kopieren und GitHub öffnen", gh.adresse, {on:() => { navigator.clipboard?.writeText(gh.code).catch(() => {}); }}),
        status(gh.meldung || "Warte auf GitHub …")];
  } else {
    const art = gh.was?.art, weiter = () => { ghZeigen({was:null}); ghEinrichten(); };
    if (art === "ok" || !art) kids = [status(art ? "Hole deine Trainings …" : "Richte ein …")];
    else if (art === "installieren") kids = [P("sec", "Erlaub Statik jetzt, das Repo anzulegen."), link("main link", "Auf GitHub erlauben", gh.was.adresse),
      P("sec", "Neues Konto: Nimm „All repositories“. Hast du schon andere Repos, wähl „Only select repositories“ und dort ein unwichtiges. GitHub verlangt eins, Statik benutzt es nicht."), btn("toggle glass", "Weiter", weiter)];
    else if (art === "freigeben") kids = [P("sec", "Statik darf dein Repo statik-trainings nicht öffnen. Gib es in den Einstellungen der App frei."),
      link("main link", "Repo freigeben", gh.was.adresse), btn("toggle glass", "Weiter", weiter)];
    else kids = [status(gh.meldung), btn("main", "Weiter", weiter)];
  }
  /* während geholt wird, gibt es kein Zurück */
  return h("div", {class:"screen setup"}, h("h2", {}, "Mit GitHub sichern"), ...kids,
    gh.was?.art === "ok" ? null : btn("toggle glass", "Zurück", () => {
      if (gh.schritt === 2 && !gh.ende) { anmeldungAbbrechen(); return ghZeigen({schritt:1}); }
      ghZurueck();
    }));
}
/* neues Handy ohne Einrichtung im Konto: die Verbindung bleibt, weiter mit der Einrichtung */
function leerSheet(){
  const n = ui.geholt;
  const text = !n ? "In deinem Konto liegt noch nichts." : n + (n === 1 ? " Training geholt. Richte Statik noch ein, es bleibt erhalten." : " Trainings geholt. Richte Statik noch ein, sie bleiben erhalten.");
  return sheet("Von GitHub holen", [h("h3", {}, "Von GitHub holen"), P("sec", text), btn("main", "Weiter", () => sheetEl.close())], () => { ui.sheet = null; render(); });
}
/* wer heute schon fertig ist, bekommt die neue Aufteilung ab morgen */
const giltAb = () => trainingAm(ortsdatum())?.ende ? plusTage(ortsdatum(), 1) : ortsdatum();
/* Einrichtung für Freunde: speichern, dann mit dem gebauten Plan neu aufbauen */
function einrichten(antworten, neu, seite = "today"){
  const ab = giltAb();
  try { einrichtungSpeichern(neu ? {version:1, beginn:ortsdatum(), ...antworten} : aendern(einrichtungLesen(), antworten, ab)); }
  catch (f) { return f.message; }
  if (neu) navigator.storage?.persist?.().catch(() => {});
  E.vergessen(); ui.setup = false; ui.page = seite; schluessel = false; aufbauen(false);
  /* vor dem ersten Training: sonst gälte eine neue Einrichtung mehr als die alte im Repo */
  if (githubVerbunden()) abgleichen();
}
const E = einrichtungsAblauf({h, btn, P, sheet, figure, figbox, kaputt:einrichtungKaputt,
  render:key => { ui.sheet = null; ui.back = key ?? null; render(); },
  blatt:d => openSheet("umzug:" + d, "umzug" + d),
  zu:() => sheetEl.close(),
  uebernehmen:() => openSheet("uebernehmen", "uebernehmen"),
  github:ghMoeglich, zuGithub:() => ghOeffnen(),
  fertig:einrichten,
  abbrechen:() => { ui.setup = false; render(); }
});
/* die Tastatur verkleinert auf dem iPhone nur den sichtbaren Ausschnitt, nicht die Seite */
const tastatur = () => app.style.setProperty("--tastatur", Math.max(0, innerHeight - visualViewport.height - visualViewport.offsetTop) + "px");
for (const e of ["resize", "scroll"]) window.visualViewport?.addEventListener(e, tastatur);
/* sonst schließt der Tipp auf einen Knopf erst die Tastatur, die Seite rutscht weg und der Tipp geht verloren */
document.addEventListener("mousedown", e => { if (document.activeElement?.matches("input") && e.target.closest("button")) e.preventDefault(); });
function render(){
  /* Neues vom Abgleich wartet, bis nichts mehr offen ist */
  if (neuStand && plan && !training() && !sheetEl && !ui.sheet && !ui.setup) { neuStand = false; return laden(); }
  ui.tick = ui.rest = ui.count = ui.mounted = null;
  const scroll = view.querySelector(".screen,.ebody")?.scrollTop || 0;
  const hold = S.phase === "countdown" || S.phase === "holding" || S.phase === "result";
  view.replaceChildren(ui.setup === "einrichten" ? E.ansicht() : ui.setup === "github" ? ghScreen() : ui.setup ? setupScreen() : hold ? holdScreen() : home());
  nav.hidden = ui.setup || hold || training();
  tabs.forEach(b => b.dataset.page === ui.page ? b.setAttribute("aria-current", "page") : b.removeAttribute("aria-current"));
  place();
  const opened = syncSheet();
  view.inert = nav.inert = !!sheetEl;
  const sc = view.querySelector(".screen,.ebody"); if (sc) sc.scrollTop = scroll;
  ui.mounted && ui.mounted();
  /* Fokus: ins neue Blatt, danach zurück zum Auslöser. Auf die Hauptaktion nur per Tastatur, sonst trüge sie nach einem Neustart einen Rahmen */
  let target = null;
  if (sheetEl) { if (opened) target = document.body.dataset.kb && sheetEl.querySelector(".main") || sheetEl.firstChild; }
  else if (ui.back) { target = app.querySelector('[data-key="' + CSS.escape(ui.back) + '"]'); ui.back = null; }
  else if (document.activeElement === document.body && document.body.dataset.kb) target = view.querySelector(".startbtn,.main,.tap");
  target?.focus({preventScroll:true});
  persist();
}
/* Zustand für heute aus Plan und Trainings */
function laden(){
  stop(); heute = ortsdatum();
  /* wer ganz neu anfängt, kennt nichts Altes */
  if (!plan && localStorage.getItem(NEU_KEY) === null) merkeNeues();
  if (!plan) { ui.setup = hatSchluessel() ? true : "einrichten"; STEPS = []; S = fresh(); return render(); }
  DAY = tagAm(heute); STEPS = DAY.schritte || []; T = trainingAm(heute) ?? null; S = fresh();
  if (T?.ende && !DAY.frei) {
    S.started = S.finished = true;
    if (T.ende === "schmerz") S.aborted = letzteZeile();
    S.step = T.ende === "vorzeitig" ? ersterOffen() : STEPS.length;
  }
  ui.week = clampWeek(ui.week);
  if (darfNeues()) ui.sheet = "neu";
  else if (darfFragen()) ui.sheet = "frage";
  render();
}
/* Schließen mitten im Training: höchstens 4 Stunden lang geht es im Trainingsfenster weiter */
function fortsetzen(){
  let z = null;
  try { z = JSON.parse(localStorage.getItem(SITZUNG)); } catch {}
  if (!z) return false;
  const t = z.training, da = trainingAm(t.datum);
  /* liegt der Stand der Sitzung noch nirgends, wird er zuerst gespeichert */
  const gespeichert = (t.saetze.length || t.ende) && !(Date.parse(da?.geaendert) >= Date.parse(t.geaendert)) ? speichern(t, false) : null;
  /* ein offenes Ergebnis verfällt nicht */
  if (z.zu || !plan || !(z.raw != null || !abgelaufen(t)) || !["fertig", null].includes(t.ende)) {
    if (gespeichert) gespeichert.then(ja => ja && vergiss(t.datum)); else forget();
    return false;
  }
  T = t; heute = t.datum; merkeTraining(T); STEPS = z.schritte; DAY = {...tagAm(heute), frei:false, schritte:STEPS};
  S = {...fresh(), started:true, step:z.step, set:z.set, ticks:z.ticks, restEnd:z.restEnd};
  if (z.raw != null) { S.raw = z.raw; S.secs = z.secs ?? Math.max(0, Math.floor(z.raw - EXIT())); S.clean = z.clean ?? true; S.phase = "result"; }
  else if (S.restEnd > Date.now()) pausieren();
  render(); wach();
  return true;
}
let zuletzt = 0, laeuft = false;
async function abgleichen(){
  /* während der Einrichtung gibt es nichts abzugleichen */
  if (laeuft || !plan && !hatSchluessel() && !istLokal()) return;
  laeuft = true; zuletzt = Date.now();
  try {
    const hatte = !!plan, vorher = JSON.stringify([plan, trainings]);
    const offen = [...verloren.values()];
    for (const t of offen) await nachholen(t);
    const lauf = ++ghLauf, verbunden = githubVerbunden();
    const a = await warteschlangeSenden(), b = await planLaden(pruefen), c = await trainingsLaden();
    if (!istLokal()) ghStand = null; else if (lauf === ghLauf && verbunden) ghStand = a;
    schluessel = !istLokal() && [a, b, c].some(r => schluesselFehler(r.fehler));
    basis = b.plan ?? basis; trainings = c.trainings;
    if (hatSchluessel() && b.plan && !b.fehler) localStorage.removeItem(UNGEPRUEFT);
    datenFehler = istLokal() ? c.fehler : null;
    verloren.forEach(merkeTraining);
    if (training()) merkeTraining(T);
    ableiten();
    if (vorher !== JSON.stringify([plan, trainings])) neuStand = true;
    if (!hatte && plan) { ui.week = clampWeek(weekNow()); if (ui.setup !== "github") ui.setup = false; }
    if (neuStand && plan && !training() && !sheetEl && !ui.setup) render(); else if (offen.length && !verloren.size) zeichneStand(); else zeigeStand();
    if (plan) frischeListe();
  } catch {} finally { laeuft = false; }
}
addEventListener("online", abgleichen);
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState !== "visible") return;
  if (training() && S.phase !== "result" && abgelaufen(T)) {
    stop(); if (verloren.has(T.datum)) persist(true); else forget(); schlaf(); ui.sheet = null; laden(); zuletzt = 0;
  } else if (training()) wach();
  else if (!ui.setup && ortsdatum() !== heute) { ui.sheet = null; laden(); zuletzt = 0; }
  ghNachsehen();
  if (Date.now() - zuletzt > 60000) abgleichen();
});
addEventListener("keydown", e => { document.body.dataset.kb = "1"; if (e.key === "Escape") sheetEl?.close?.(); });

/* wirft, wenn die App mit diesem Plan nicht zeichnen könnte */
function pruefen(p){
  const bekannt = s => !s.figur || Object.hasOwn(POSE, s.figur);
  const tage = Array.from({length:56}, (_,i) => tagesplan(p, [], plusTage(p.start, i), p.start));
  streak(p, [], plusTage(p.start, 55));
  const { abzug_sekunden, satzpause_sekunden, startwert: sw, steigern, pause, schmerz, streak: serie, aufstieg, klimmzug_frage: frage } = p.regeln;
  const zahlen = [abzug_sekunden, satzpause_sekunden, sw.anteil_der_testzeit, sw.hoechstens, steigern.alle_saetze_sauber, steigern.nicht_geschafft_in_folge, steigern.dann,
    pause.ab_tagen, pause.faktor, pause.nach_fieber_tage, aufstieg.trainings_in_folge, schmerz.in_folge_bis_pause, schmerz.pause_tage, schmerz.wieder_hoch_nach_trainings, schmerz.wieder_hoch_faktor, schmerz.ziel_ohne_test, serie.start, serie.auftauen_nach_tagen];
  const gut = tage.every(t => (t.schritte ?? []).every(bekannt)) && zahlen.every(Number.isFinite)
    && Object.values(p.pfade).every(({aktuell, stufen}) => stufen[aktuell]
      && stufen.every(s => typeof s.name === "string" && Number.isFinite(s.aufstieg.sekunden) && Object.hasOwn(POSE, s.figur)
        && [s.klimmzuege, s.start_hoechstens].every(x => x === undefined || Number.isFinite(x))));
  const b = p.beschreibungen, formOk = b === undefined || b !== null && typeof b === "object" && !Array.isArray(b)
    && Object.values(b).every(v => Array.isArray(v) && v.length && v.every(z => Array.isArray(z) && z.length === 2 && z.every(x => typeof x === "string")));
  const c = p.checklisten, checkOk = c === undefined || c !== null && typeof c === "object" && !Array.isArray(c)
    && Object.values(c).every(v => Array.isArray(v) && v.length && v.every(x => typeof x === "string" && x));
  const frageOk = frage === undefined || typeof frage?.tag === "string" && [frage.nach_gezaehlten_wochen, frage.verbessert_ab].every(Number.isFinite);
  if (!gut || !formOk || !checkOk || !frageOk) throw new Error("Plan unvollständig");
}
function aufbauen(mitSitzung){
  let fehler;
  ({plan:basis, trainings, fehler} = zwischenstand());
  datenFehler = istLokal() ? fehler : null;
  verloren.forEach(merkeTraining);
  ableiten();
  heute = ortsdatum();
  if (plan) ui.week = clampWeek(weekNow());
  if (!(mitSitzung && fortsetzen())) laden();
}
/* ein kaputter Zwischenstand darf den Abgleich nicht verhindern, der ihn heilt */
try { aufbauen(true); } catch {
  try { aufbauen(false); } catch { basis = plan = null; trainings = []; laden(); }
}
/* mitten in der Anmeldung geschlossen: dort geht es weiter */
if (ghMoeglich() && !training() && anmeldungOffen()) ghOeffnen();
abgleichen();
navigator.serviceWorker?.register("sw.js").catch(() => {});
