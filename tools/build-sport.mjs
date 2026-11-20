#!/usr/bin/env node
/*
 * Übernimmt Strava-Aktivitäten in data/sport.json (für den Sport-Wochenrückblick).
 *
 *   node tools/build-sport.mjs <strava-export.json> [weitere.json …]
 *
 * Eingabe: die Antwort von Strava „list_activities“ ({activities:[…]}) oder ein Array davon.
 * Gespeichert werden nur Datum, Sportart, Distanz, Zeit, Höhenmeter und Kalorien –
 * keine Namen, Orte, Routen oder IDs. Bestehende Einträge bleiben erhalten (zusammenführen).
 */
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const OUT = join(dirname(fileURLToPath(import.meta.url)), "..", "data", "sport.json");
const files = process.argv.slice(2);
if (!files.length) { console.error("Aufruf: node tools/build-sport.mjs <strava-export.json> …"); process.exit(1); }

const round = (v, d = 1) => Math.round(v * 10 ** d) / 10 ** d;
const slim = a => {
  const s = a.summary || a;
  return {
    d: String(a.start_local || a.start_date_local).slice(0, 16),
    t: a.sport_type || a.type,
    km: round((s.distance || 0) / 1000, 2),
    hm: Math.round(s.elevation_gain || s.total_elevation_gain || 0),
    min: Math.round((s.moving_time || 0) / 60),
    kcal: Math.round(s.total_calories || s.calories || 0)
  };
};

const old = existsSync(OUT) ? JSON.parse(readFileSync(OUT, "utf8")) : { activities: [] };
const byKey = new Map(old.activities.map(a => [a.d + "|" + a.t, a]));
let added = 0;
for (const f of files) {
  const raw = JSON.parse(readFileSync(f, "utf8"));
  const list = Array.isArray(raw) ? raw.flatMap(x => x.activities || [x]) : raw.activities || [];
  for (const a of list) {
    const s = slim(a);
    if (!s.d || !s.t) continue;
    if (s.min < 7 && s.km === 0) continue;           // versehentlich gestartete Aufzeichnungen
    if (!byKey.has(s.d + "|" + s.t)) added++;
    byKey.set(s.d + "|" + s.t, s);
  }
}
const activities = [...byKey.values()].sort((a, b) => a.d.localeCompare(b.d));
writeFileSync(OUT, JSON.stringify({ updated: new Date().toISOString(), source: "Strava", activities }, null, 0)
  .replace(/\},\{/g, "},\n{") + "\n");
console.log(`${activities.length} Aktivitäten gespeichert (${added} neu) → data/sport.json`);
