# Statik

Haltezeiten-Tracker für Front Lever, Planche und Handstand. Läuft als Web-App auf dem iPhone, ohne Build-Schritt und ohne Abhängigkeiten.

- Adresse: https://hlpr14.github.io/statik/ (GitHub Pages, Branch `main`, Wurzelordner)
- Trainingsplan und Trainingsdaten liegen nicht hier, sondern in einem privaten Repo. Die App liest und schreibt dort direkt über die GitHub-API.
- Ohne Schlüssel liegt alles auf dem Gerät. „Mit GitHub sichern“ (`github.js`) legt zusätzlich ein privates Repo `statik-trainings` im eigenen Konto an. Sichtbar erst, wenn `SERVER` und `APP` dort eingetragen sind.
- Die Bestenliste (`liste.js`) läuft über denselben Server: nur mit Code, nur Spitzname, Stufe, beste gefilmte Zeit und seit wann jemand auf seinem Platz steht (rechnet der Server). Austreten löscht den Eintrag. Sichtbar erst, wenn `SERVER` eingetragen ist.
- Der Zugangsschlüssel liegt nur im Speicher des Geräts.
- Ohne Schlüssel läuft die App ganz auf dem Gerät: Plan aus der Einrichtung, Trainings im Speicher des Browsers, Sicherung als Datei.

## Dateien

| Datei | Zweck |
|---|---|
| `index.html` | Seite, Aussehen, CSP |
| `app.js` | Bildschirme, Training, Leiste und Zoom |
| `regeln.js` | Plan-Regeln als reine Funktionen: Tag, Stand, Streak |
| `speicher.js` | Lesen und Schreiben im Daten-Repo, Warteschlange für offline |
| `liste.js` | Bestenliste: eigene Werte, Mitmachen, Senden, Austreten |
| `einrichtung.js` | Einrichtung ohne Schlüssel und „Plan ändern“ |
| `freunde.js` | baut aus den Antworten der Einrichtung einen Plan |
| `inhalt.js` | Stufen, Texte und Regeln für Pläne ohne Daten-Repo |
| `sw.js` | App offline verfügbar machen |
| `DESIGN.md` | Regeln für Farben, Bewegung und Verhalten |
| `test/` | `node --test test/*.test.mjs` |

## Regeln für dieses Repo

- Jedes Update mit neuen Funktionen braucht einen Eintrag in `NEUES` (`inhalt.js`), sonst erfährt es niemand. Reine Fehlerbehebungen nicht.
- Nichts Persönliches hochladen: kein Plan, keine Trainingswerte, keine Videos, kein Schlüssel.
- Unter `hlpr14.github.io` keinen fremden Code hosten. Alle Seiten dort teilen sich den Speicher, in dem auch der Schlüssel liegt.
- Nach jeder Änderung an der App `node --test test/*.test.mjs` laufen lassen und in `sw.js` den `STAND` eintragen, den der Test nennt. Ohne neuen `STAND` kommt die Änderung nicht auf dem Handy an. Neue Dateien vorher in die Liste dort aufnehmen.
