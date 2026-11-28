# Trainingsplan Gerald

Die Trainings-App aus Cowork als eigenständige Web-App (PWA). Läuft offline, kann am iPhone
auf den Home-Bildschirm gelegt werden und braucht keinen Server außer einem einfachen Webhosting.

## Funktionen
- **Heute-Karte**: Trainingswoche, Phase (Einstieg / Aufbau / leichte Woche) und welcher Plan heute dran ist
- **Plan A / Plan B**: Übungen mit Tipps, Satz-Haken (neuer Tag = automatisch zurückgesetzt)
- **Gewichtsverlauf**: Eintrag pro Tag, „Letztes Training“, „Rekord“ und Verlaufskurve
- **Ernährung**: Tagesziele, Rezeptideen der Woche aus dem Artefakt (jeden Sonntag neu), Rezeptebox, Nahrungsergänzung
- **Sport-Wochenrückblick** (Strava): MTB-Kilometer und Höhenmeter, Padel, alle anderen Sportarten,
  Trend zu den Vorwochen mit Warnung bei Nachlassen, 12-Wochen-Verlauf, Statistik mit Vergleichswerten und Jahresvergleich
- **Datensicherung**: Export/Import als JSON-Datei

Beim ersten Start werden die Gewichte und die Rezeptebox aus der Cowork-Version (Stand 7.11.2026) übernommen.

## Lokal starten
```bash
python3 -m http.server 8000
```
Dann http://localhost:8000 öffnen.

## Aufbau
| Datei | Inhalt |
|---|---|
| `index.html` | Seitenstruktur und feste Texte |
| `js/data.js` | Übungen, Rezeptpool, Startdaten – **hier den Plan anpassen** |
| `js/store.js` | Speicherung im Browser, Export/Import |
| `js/app.js` | Logik und Darstellung |
| `js/sport.js` | Sport-Wochenrückblick |
| `data/sport.json` | Strava-Aktivitäten (nur Datum, Sportart, km, Höhenmeter, Zeit, kcal) |
| `data/rezepte.json` | Wochenrezepte aus dem Artefakt „Trainingsplan Gerald“ |
| `tools/sync-rezepte.mjs` | Übernimmt die Wochenrezepte aus dem Artefakt |
| `tools/build-sport.mjs` | Übernimmt einen Strava-Export in `data/sport.json` |
| `sw.js` | Offline-Cache (bei Änderungen `VERSION` erhöhen) |

## Aufs iPhone
1. Ordner auf ein HTTPS-Hosting legen (z. B. GitHub Pages oder Netlify).
2. Seite in Safari öffnen → Teilen → „Zum Home-Bildschirm“.

Die Daten liegen nur auf dem jeweiligen Gerät. Regelmäßig über „Daten exportieren“ sichern.

## Strava-Daten aktualisieren
Jeden Sonntagabend holt eine geplante Claude-Aufgabe die neuen Strava-Aktivitäten, führt
`node tools/build-sport.mjs <export.json>` aus und lädt `data/sport.json` hoch.
Gespeichert werden keine Namen, Orte, Routen oder Herzfrequenzen. Padel ist in Strava als „Racquetball“ erfasst.
