#!/usr/bin/env node
/*
 * Übernimmt die Wochenrezepte aus dem Artefakt „Trainingsplan Gerald“ in data/rezepte.json.
 *
 *   node tools/sync-rezepte.mjs <wochenrezepte-aktuell.json>
 *
 * Eingabe: das Dokument wochenrezepte/aktuell aus der Artefakt-Datenbank ({stand, rezepte:[…]}).
 * Übernommen werden nur id, name, when, protein und text (als reiner Text).
 * Ältere Wochen bleiben im Archiv, damit Rezepte in der Rezeptebox auffindbar bleiben.
 */
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const OUT = join(dirname(fileURLToPath(import.meta.url)), "..", "data", "rezepte.json");
const file = process.argv[2];
if (!file) { console.error("Aufruf: node tools/sync-rezepte.mjs <datei.json>"); process.exit(1); }

const raw = JSON.parse(readFileSync(file, "utf8"));
const doc = raw.data || raw;
const str = (v, max) => String(v ?? "").replace(/[\u0000-\u001f]/g, " ").trim().slice(0, max);
const slug = s => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/ß/g, "ss").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 80);
const rezepte = (Array.isArray(doc.rezepte) ? doc.rezepte : []).map(r => {
  const name = str(r.name, 120);
  return { id: slug(str(r.id, 80) || name) || "rezept", name, when: str(r.when, 40), protein: str(r.protein, 10), text: str(r.text, 800) };
}).filter(r => r.name);
if (!rezepte.length) { console.error("Keine Rezepte gefunden – nichts geändert."); process.exit(1); }

const old = existsSync(OUT) ? JSON.parse(readFileSync(OUT, "utf8")) : {};
const stand = str(doc.stand, 20);
const archiv = (old.archiv || []).filter(w => w.stand !== stand);
if (old.stand && old.stand !== stand && old.rezepte) archiv.unshift({ stand: old.stand, rezepte: old.rezepte });
writeFileSync(OUT, JSON.stringify({ stand, updated: new Date().toISOString(), quelle: "Artefakt „Trainingsplan Gerald“", rezepte, archiv: archiv.slice(0, 26) }, null, 1) + "\n");
console.log(`${rezepte.length} Rezepte (Stand ${stand}) → data/rezepte.json`);
