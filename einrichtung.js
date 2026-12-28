// Einrichtung in 8 Schritten und „Plan ändern“. Die DOM-Bausteine kommen aus app.js.
import { verteile, voll } from "./freunde.js";
import { PFADE } from "./inhalt.js";

const ENTWURF = "statik.entwurf";
const SKILLS = Object.keys(PFADE);
const DAYS = ["Mo","Di","Mi","Do","Fr","Sa","So"], LONG = ["Montag","Dienstag","Mittwoch","Donnerstag","Freitag","Samstag","Sonntag"];
const SPLITS = {
  ul:{name:"Upper / Lower", line:"Meist 4 Tage", order:["Upper","Lower"], days:{0:"Upper",1:"Lower",3:"Upper",4:"Lower"}},
  ppl:{name:"Push / Pull / Beine", line:"3 bis 6 Tage", order:["Push","Pull","Beine"], days:{0:"Push",2:"Pull",4:"Beine"}},
  gk:{name:"Ganzkörper", line:"Meist 3 Tage", order:["Ganzkörper"], days:{0:"Ganzkörper",2:"Ganzkörper",4:"Ganzkörper"}},
  own:{name:"Eigener Plan", line:"Du benennst die Tage selbst", order:["Training"], days:{0:"Training",2:"Training",4:"Training"}},
  none:{name:"Kein anderes Training", line:"Nur Skills", order:[""], days:{0:"",2:"",4:""}}
};
const STAND = [["klimmzuege","Klimmzüge"], ["liegestuetze","Liegestütze"], ["dips","Dips"]];
const und = a => new Intl.ListFormat("de").format(a);
const mehrzahl = (n, one, many) => n + " " + (n === 1 ? one : many);
const frisch = () => ({step:1, skills:[], reps:{klimmzuege:null, liegestuetze:null, dips:null}, split:null, days:{}, moved:null});

/* Zähler, der auch „weiß ich nicht“ (null) kann; reps wird direkt geändert */
export function standZaehler(h, btn, reps, dann = () => {}){
  return STAND.map(([key, label]) => {
    const n = h("span", {class:"num", "aria-live":"polite"});
    const show = () => { n.textContent = reps[key] ?? "?"; n.setAttribute("aria-label", reps[key] == null ? "weiß ich nicht" : String(reps[key])); };
    const change = d => () => {
      const v = reps[key];
      reps[key] = v == null ? (d > 0 ? 1 : null) : v + d < 0 ? null : Math.min(60, v + d);
      show(); dann();
    };
    show();
    return h("div", {class:"count"}, h("span", {}, label), btn("round glass", "−", change(-1), {"aria-label":label + " weniger"}), n, btn("round glass", "+", change(1), {"aria-label":label + " mehr"}));
  });
}

export function einrichtungsAblauf({h, btn, P, sheet, figure, figbox, render, blatt, zu, uebernehmen, fertig, abbrechen, kaputt, github, zuGithub}){
  let E = null, dir = "", trotzdem = false;

  /* was aus dem Speicher kommt, muss passen, sonst stürzt jeder Start ab */
  const istTag = k => /^[0-6]$/.test(k);
  const passt = d => Number.isInteger(d.step) && d.step >= 1 && d.step <= 8
    && Array.isArray(d.skills) && d.skills.every((s,i) => SKILLS.includes(s) && !voll(d.skills.slice(0, i), s))
    && (d.split === null ? d.step < 6 : Object.hasOwn(SPLITS, d.split))
    && d.days && typeof d.days === "object" && Object.entries(d.days).every(([k, v]) => istTag(k) && typeof v === "string")
    && d.reps && STAND.every(([k]) => d.reps[k] === null || Number.isInteger(d.reps[k]))
    && (d.moved === null || typeof d.moved === "object" && Object.entries(d.moved).every(([k, v]) => SKILLS.includes(k) && Array.isArray(v) && v.every(istTag)));
  /* ein halb ausgefüllter Stand übersteht das Schließen */
  function entwurf(){
    try {
      const d = {...frisch(), ...JSON.parse(localStorage.getItem(ENTWURF))};
      if (passt(d)) return d;
    } catch {}
    return frisch();
  }
  const merken = () => { if (!E.aendern) try { localStorage.setItem(ENTWURF, JSON.stringify(E)); } catch {} };
  const neu = key => { merken(); render(key); };
  const trainingDays = () => Object.keys(E.days).map(Number).sort((a,b) => a - b);
  const vorschlag = () => verteile(E.skills, trainingDays().map(tag => ({tag, name:E.days[tag]})));
  const belegung = () => E.moved || vorschlag().plan;
  const skillsAn = d => SKILLS.filter(s => belegung()[s]?.includes(d));
  const danach = d => E.split !== "none" && E.days[d] != null ? E.days[d] || "Training" : "";

  /* die beiden schweren Skills mit Tagen, falls es zwei sind */
  const zweiSchwere = p => { const s = SKILLS.filter(x => PFADE[x].schwer && p[x]); return s.length === 2 ? s : null; };
  function grund(){
    const p = belegung(), fl = p["Front Lever"], zwei = zweiSchwere(p);
    if (fl?.length && fl.every(d => E.days[d] === "Lower" || E.days[d] === "Beine")) return "Front Lever liegt auf deinen Beintagen, weil deine Arme dann frisch sind.";
    if (zwei && !p[zwei[0]].some(d => p[zwei[1]].includes(d))) return und(zwei) + " liegen an getrennten Tagen, damit Ellenbogen und Schultern sich erholen.";
    if (Object.values(p).every(d => d.length > 1)) return "Zwischen zwei Terminen mit demselben Skill liegt mindestens ein Tag Pause.";
    return "";
  }
  function warnungen(){
    const p = belegung(), out = E.moved ? [] : [...vorschlag().hints];
    if (E.moved) for (const s of E.skills) if (p[s]?.some(d => p[s].includes((d + 1) % 7))) out.push(s + " liegt an zwei Tagen hintereinander. Sehnen und Gelenke brauchen einen Tag Pause.");
    const zwei = zweiSchwere(p);
    if (zwei && p[zwei[0]].some(d => p[zwei[1]].includes(d))) out.push(und(zwei) + " liegen am selben Tag. Das belastet Ellenbogen und Schultern stark.");
    return out;
  }
  function empfehlungSkills(){
    const schwer = E.skills.filter(s => PFADE[s].schwer).length;
    if (!E.skills.length) return "Empfohlen für den Anfang: Front Lever oder Planche, dazu Handstand.";
    const rat = schwer === 2 ? "Geht, ist aber viel. Beide belasten Ellenbogen und Schultern stark. Leichter ist es, mit einem anzufangen und den anderen nach 4 Wochen ohne Schmerzen dazuzunehmen."
      : schwer && E.skills.includes("Handstand") ? "Gute Kombination. Der Handstand übt vor allem Balance und lässt den Armen genug Erholung."
      : "Guter Anfang. Ein zweiter Skill geht später jederzeit.";
    return [rat, E.skills.includes("Back Lever") && "Fang erst an, wenn Schultern und Ellenbogen schmerzfrei sind.", E.skills.includes("Human Flag") && "Nur an einer fest verankerten Stange."].filter(Boolean).join(" ");
  }
  function empfehlungStand(){
    const {klimmzuege:pull, liegestuetze:push} = E.reps, out = [];
    if (E.skills.includes("Front Lever") && pull != null && pull < 5) out.push("Bei " + mehrzahl(pull, "Klimmzug", "Klimmzügen") + " lohnt sich zuerst mehr Zugkraft. Der Starttest zeigt, ob du mit einem Fuß am Boden anfängst.");
    if (E.skills.includes("Planche") && push != null && push < 10) out.push("Bei " + mehrzahl(push, "Liegestütz", "Liegestützen") + " fängst du am besten mit wenig Vorlage an.");
    /* höchstens zwei Sätze */
    if (out.length > 1) return out.map(t => t.split(". ")[0].replace(/\.?$/, ".")).join(" ");
    return out[0] || "Wo du einsteigst, entscheidet der Starttest.";
  }
  const chevron = d => h("s:svg", {viewBox:"0 0 8 14", "aria-hidden":"true"}, h("s:path", {d}));
  function weekList(){
    return h("div", {class:"week"}, ...DAYS.map((label,d) => {
      const skills = skillsAn(d), training = E.days[d] != null, tag = h("span", {class:"tag"}, label);
      if (!training || !skills.length && !danach(d)) return h("div", {class:"day planday free"}, tag, h("span", {}, "Frei"));
      const text = skills.length
        ? h("span", {}, h("strong", {}, und(skills)), danach(d) ? h("span", {class:"sec"}, "dann " + danach(d)) : null)
        : h("span", {class:"sec"}, danach(d));
      if (!skills.length) return h("div", {class:"day planday glass"}, tag, text);
      const b = btn("day planday glass", null, () => blatt(d), {"data-key":"umzug" + d});
      b.append(tag, text, chevron("M1 1l6 6-6 6"));
      return b;
    }));
  }
  function verschieben(d){
    return sheet("Verschieben", [h("h3", {}, "Verschieben"), ...skillsAn(d).map(skill => h("section", {},
      P("sec", skill + " vom " + LONG[d] + " auf"),
      h("div", {class:"wrap"}, ...trainingDays().filter(x => x !== d).map(x => btn("", DAYS[x], () => {
        const p = structuredClone(belegung()); p[skill] = p[skill].map(y => y === d ? x : y).sort((a,b) => a - b);
        E.moved = p; merken(); zu();
      }, {disabled:belegung()[skill].includes(x) ? "" : null, "aria-label":LONG[x]})))))], () => render("umzug" + d));
  }
  function setSplit(id){
    if (E.split !== id) { E.split = id; E.days = {...SPLITS[id].days}; E.moved = null; }
    neu("split" + id);
  }
  function dayRow(d){
    const on = E.days[d] != null, order = SPLITS[E.split].order;
    const flip = btn("flip", LONG[d], () => {
      if (on) delete E.days[d]; else E.days[d] = order[trainingDays().length % order.length];
      E.moved = null; neu("tag" + d);
    }, {"aria-pressed":String(on), "data-key":"tag" + d});
    let kind = null;
    if (on && E.split === "own") {
      kind = h("input", {value:E.days[d], maxlength:14, "aria-label":"Name für " + LONG[d], autocomplete:"off", autocorrect:"off"});
      kind.addEventListener("input", () => { E.days[d] = kind.value; merken(); });
      kind.addEventListener("focus", () => setTimeout(() => kind.select()));
    } else if (on && order.length > 1) {
      kind = btn("kind", E.days[d], () => { E.days[d] = order[(order.indexOf(E.days[d]) + 1) % order.length]; E.moved = null; neu("art" + d); }, {"data-key":"art" + d, "aria-label":LONG[d] + ": " + E.days[d] + ", Training wechseln"});
    } else if (on && E.split === "gk") kind = h("span", {class:"sec"}, E.days[d]);
    return h("div", {class:"dayline" + (on ? " glass" : "")}, flip, kind);
  }

  function ansicht(){
    E ??= entwurf();
    const n = E.step, weg = E.aendern ? [5,6,7] : [1,2,3,4,5,6,7,8], pos = weg.indexOf(n);
    const go = i => {
      dir = i > pos ? "next" : "prev"; E.step = weg[i];
      const body = document.querySelector(".ebody"); if (body) body.scrollTop = 0;
      neu();
    };
    const meldung = h("p", {class:"sec center", role:"status"});
    let body = [], main = "Weiter", disabled = false, extra = null, action = () => go(pos + 1);
    if (n === 1) {
      const imTab = navigator.standalone === false && navigator.maxTouchPoints > 0 && !trotzdem;
      body = [h("div", {class:"hero"}, figure("tuckLever")), h("h1", {class:"center"}, "Statik"), P("sec center", "Statik plant deine Skills und misst, wie lange du hältst."),
        kaputt() ? P("", "Deine Einrichtung ist beschädigt. Deine Trainings sind noch da. Lies eine Sicherung ein oder richte die App neu ein.") : null,
        imTab ? P("", "Leg Statik zuerst auf den Home-Bildschirm: Tipp links neben der Adresse auf das Menü, dann auf „Teilen“, „Mehr anzeigen“ und „Zum Home-Bildschirm“. Öffne die App von dort. Was du hier in Safari einträgst, sieht sie nicht.") : null];
      main = imTab ? null : "Neu anfangen";
      extra = [imTab ? btn("quietbtn", "Trotzdem hier weiter", () => { trotzdem = true; neu(); }) : null, btn("quietbtn", "Daten übernehmen", uebernehmen, {"data-key":"uebernehmen"})];
    } else if (n === 2) {
      body = [h("h2", {}, "Auf eigene Verantwortung"), P("", "Du trainierst auf eigene Verantwortung. Statik gibt Empfehlungen und ersetzt keinen Trainer und keinen Arzt."), P("", "Hör auf, wenn etwas wehtut. Für Verletzungen übernehme ich keine Haftung.")];
      main = "Verstanden";
    } else if (n === 3) {
      const karte = s => {
        const an = E.skills.includes(s), zu = !an && voll(E.skills, s);
        const b = btn("pick glass", null, () => {
          if (zu) return;
          E.skills = an ? E.skills.filter(x => x !== s) : SKILLS.filter(x => x === s || E.skills.includes(x));
          E.moved = null; neu("skill" + s);
        }, {"aria-pressed":String(an), "aria-disabled":zu ? "true" : null, "data-key":"skill" + s});
        b.append(h("span", {}, h("strong", {}, s), h("small", {}, PFADE[s].braucht)), figbox(PFADE[s].stufen[0].figur));
        return b;
      };
      body = [h("h2", {}, "Was willst du lernen?"), h("h3", {}, "Schwer, höchstens 2"), ...SKILLS.filter(s => PFADE[s].schwer).map(karte),
        h("h3", {}, "Leicht, höchstens 1"), ...SKILLS.filter(s => !PFADE[s].schwer).map(karte), P("sec", empfehlungSkills())];
      disabled = !E.skills.length;
    } else if (n === 4) {
      const tipp = P("sec", empfehlungStand());
      body = [h("h2", {}, "Dein Stand"), P("sec", "Sauber am Stück. Du kannst es später ändern."),
        ...standZaehler(h, btn, E.reps, () => { tipp.textContent = empfehlungStand(); merken(); }), tipp];
    } else if (n === 5) {
      body = [h("h2", {}, "Wie trainierst du sonst?"), ...Object.entries(SPLITS).map(([id,s]) => {
        const b = btn("pick slim glass", null, () => setSplit(id), {"aria-pressed":String(E.split === id), "data-key":"split" + id});
        b.append(h("span", {}, h("strong", {}, s.name), h("small", {}, s.line)));
        return b;
      })];
      disabled = !E.split;
    } else if (n === 6) {
      disabled = trainingDays().length < 2;
      body = [h("h2", {}, "An welchen Tagen?"), h("div", {class:"week"}, ...DAYS.map((_,d) => dayRow(d))), disabled ? P("sec", "Mindestens zwei Tage.") : null];
    } else if (n === 7) {
      body = [h("h2", {}, "Dein Plan"), weekList(), grund() && !warnungen().length ? P("sec", grund()) : null, ...warnungen().map(t => h("p", {role:"status"}, t)),
        E.moved ? btn("quietbtn", "Vorschlag wiederherstellen", () => { E.moved = null; neu(); }) : null];
    } else {
      body = [h("h2", {}, "Trainings sichern"), P("sec", "Deine Trainings liegen nur auf diesem Handy. Löschst du die App, sind sie weg. Sicher sie ab und zu als Datei, unter Heute ganz unten."), meldung];
      main = "Los geht's";
    }
    if (n === (E.aendern ? 7 : 8)) action = () => {
      /* ein leer getippter Name heißt überall „Training“, wie in der Übersicht */
      const tage = Object.fromEntries(trainingDays().map(d => [d, danach(d).trim() || (E.split === "none" ? "" : "Training")]));
      const fehler = fertig({skills:SKILLS.filter(s => E.skills.includes(s)), stand:E.reps, split:E.split, tage, belegung:belegung()}, !E.aendern);
      if (fehler) { meldung.textContent = fehler; if (!meldung.isConnected) document.querySelector(".ebody").append(meldung); }
      return !fehler;
    };
    /* der zweite Knopf schließt ab und öffnet dann den Bildschirm */
    if (n === 8 && github()) { const ab = action; extra = btn("toggle glass", "Auch auf GitHub sichern", () => { if (ab()) zuGithub(); }); }
    if (E.aendern) {
      if (n === 7) main = "Speichern";
      extra = btn("quietbtn", "Abbrechen", () => { E = null; abbrechen(); });
    }
    const back = pos > 0 ? btn("arrow", null, () => go(pos - 1), {"aria-label":"Zurück"}) : h("span", {class:"gap"});
    if (pos > 0) back.append(chevron("M7 1 1 7l6 6"));
    const screen = h("div", {class:"einrichtung " + dir},
      h("div", {class:"top"}, back, h("div", {class:"progress", role:"progressbar", "aria-label":"Schritt " + (pos + 1) + " von " + weg.length, "aria-valuenow":pos + 1, "aria-valuemin":1, "aria-valuemax":weg.length}, h("i", {style:"width:" + (pos + 1) * 100 / weg.length + "%"}))),
      h("div", {class:"ebody"}, ...body.filter(Boolean)),
      h("div", {class:"foot"}, main ? btn("main", main, action, {disabled:disabled ? "" : null}) : null, ...[extra].flat()));
    dir = "";
    return screen;
  }

  return {
    ansicht, verschieben,
    aendern(e){ E = {aendern:true, step:5, skills:[...e.skills], reps:{...e.stand}, split:e.split, days:{...e.tage}, moved:structuredClone(e.belegung)}; },
    vergessen(){ E = null; try { localStorage.removeItem(ENTWURF); } catch {} }
  };
}
