/* Sport-Wochenrückblick aus Strava-Daten (data/sport.json, wird jeden Sonntagabend aktualisiert). */
(function () {
  const $ = id => document.getElementById(id);
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const DAY = 864e5;

  /* ---------- Sportarten ---------- */
  const MTB = ["MountainBikeRide", "EMountainBikeRide"];
  const PADEL = ["Racquetball", "Padel"];        // Padel wird in Strava als „Racquetball“ gespeichert
  const KRAFT = ["WeightTraining", "Workout", "HighIntensityIntervalTraining", "Crossfit"];
  const LABEL = {
    EMountainBikeRide: "E-MTB", MountainBikeRide: "MTB", Ride: "Radfahren", VirtualRide: "Indoor-Rad",
    Racquetball: "Padel", Padel: "Padel", WeightTraining: "Krafttraining", Workout: "Workout",
    HighIntensityIntervalTraining: "HIIT", Run: "Laufen", TrailRun: "Traillauf", Hike: "Wandern", Walk: "Spazieren",
    Swim: "Schwimmen", Badminton: "Badminton", Tennis: "Tennis", AlpineSki: "Skifahren", BackcountrySki: "Skitour",
    NordicSki: "Langlauf", Yoga: "Yoga", Elliptical: "Crosstrainer", Rowing: "Rudern"
  };
  const label = t => LABEL[t] || t.replace(/([a-z])([A-Z])/g, "$1 $2");
  const cat = t => MTB.includes(t) ? "mtb" : PADEL.includes(t) ? "padel" : KRAFT.includes(t) ? "kraft" : "other";

  /* ---------- Datum ---------- */
  const iso = d => d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
  const parse = s => { const [y, m, d] = s.slice(0, 10).split("-").map(Number); return new Date(y, m - 1, d); };
  const monday = d => { const x = new Date(d); x.setHours(0, 0, 0, 0); x.setDate(x.getDate() - ((x.getDay() + 6) % 7)); return x; };
  const addDays = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
  function kw(d) { const t = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate())); const n = t.getUTCDay() || 7; t.setUTCDate(t.getUTCDate() + 4 - n); const y = new Date(Date.UTC(t.getUTCFullYear(), 0, 1)); return Math.ceil(((t - y) / DAY + 1) / 7); }
  const MON = ["Jänner", "Februar", "März", "April", "Mai", "Juni", "Juli", "August", "September", "Oktober", "November", "Dezember"];
  const WD = ["So", "Mo", "Di", "Mi", "Do", "Fr", "Sa"];
  function range(mon) { const s = mon, e = addDays(mon, 6); return s.getMonth() === e.getMonth() ? `${s.getDate()}.–${e.getDate()}. ${MON[e.getMonth()]}` : `${s.getDate()}. ${MON[s.getMonth()]} – ${e.getDate()}. ${MON[e.getMonth()]}`; }

  /* ---------- Zahlen ---------- */
  const nf = (v, d = 0) => (Math.round(v * 10 ** d) / 10 ** d).toLocaleString("de-AT", { minimumFractionDigits: 0, maximumFractionDigits: d });
  const hm = min => { const h = Math.floor(min / 60), m = Math.round(min % 60); return `${h}:${String(m).padStart(2, "0")} h`; };
  const pct = (a, b) => b > 0 ? Math.round((a - b) / b * 100) : null;

  /* ---------- Aggregation ---------- */
  let ACTS = [], updated = null, sel = null, metric = "km", loadState = "loading";
  const weekCache = new Map();

  function week(mon) {
    const k = iso(mon);
    if (weekCache.has(k)) return weekCache.get(k);
    const end = addDays(mon, 7);
    const acts = ACTS.filter(a => a.date >= mon && a.date < end);
    const w = { mon, km: 0, hm: 0, mtbN: 0, mtbMin: 0, padelN: 0, padelMin: 0, kraftN: 0, min: 0, n: acts.length, kcal: 0, acts, days: new Set() };
    acts.forEach(a => {
      w.min += a.min; w.kcal += a.kcal; w.days.add(a.d.slice(0, 10));
      if (a.c === "mtb") { w.km += a.km; w.hm += a.hm; w.mtbN++; w.mtbMin += a.min; }
      if (a.c === "padel") { w.padelN++; w.padelMin += a.min; }
      if (a.c === "kraft") w.kraftN++;
    });
    w.activeDays = w.days.size;
    weekCache.set(k, w);
    return w;
  }
  const weeksBefore = (mon, n) => Array.from({ length: n }, (_, i) => week(addDays(mon, -7 * (i + 1))));
  const avg = (ws, f) => ws.length ? ws.reduce((s, w) => s + f(w), 0) / ws.length : 0;

  const METRICS = {
    km: { t: "MTB-Kilometer", f: w => w.km, fmt: v => nf(v) + " km", short: v => nf(v) },
    hm: { t: "Höhenmeter", f: w => w.hm, fmt: v => nf(v) + " hm", short: v => v >= 1000 ? nf(v / 1000, 1) + "k" : nf(v) },
    min: { t: "Aktive Zeit", f: w => w.min, fmt: v => hm(v), short: v => nf(v / 60, 1) },
    padel: { t: "Padel", f: w => w.padelN, fmt: v => nf(v, 1) + "×", short: v => nf(v) }
  };

  /* ---------- Bewertung ---------- */
  function verdict(w, isCurrent) {
    const prev4 = weeksBefore(w.mon, 4), prev8 = weeksBefore(addDays(w.mon, -28), 4);
    const base = avg(prev4, x => x.min);
    const r = base > 0 ? w.min / base : (w.min > 0 ? 2 : 1);
    let lvl, head;
    if (isCurrent) { lvl = "info"; head = "Die Woche läuft noch"; }
    else if (r >= 1.15) { lvl = "good"; head = "Starke Woche!"; }
    else if (r >= 0.85) { lvl = "good"; head = "Gut im Rhythmus"; }
    else if (r >= 0.6) { lvl = "warn"; head = "Etwas weniger als zuletzt"; }
    else { lvl = "bad"; head = "Achtung: Du lässt nach"; }

    const notes = [];
    if (base > 0) notes.push(`${hm(w.min)} aktiv – ${isCurrent ? "bisher " : ""}${Math.round(r * 100)} % deines Schnitts der letzten 4 Wochen (${hm(base)}).`);
    // 4-Wochen-Trend
    const s4 = [w, ...prev4.slice(0, 3)].reduce((s, x) => s + x.min, 0), s8 = prev4.slice(3).concat(prev8.slice(0, 3)).reduce((s, x) => s + x.min, 0);
    const t4 = pct(s4, s8);
    if (!isCurrent && t4 !== null && t4 <= -20) { notes.push(`Die letzten 4 Wochen zusammen: ${t4} % gegenüber den 4 Wochen davor.`); if (lvl === "good") lvl = "warn"; }
    if (!isCurrent && t4 !== null && t4 >= 20) notes.push(`Aufwärtstrend: die letzten 4 Wochen +${t4} % gegenüber den 4 Wochen davor.`);
    // Krafttraining (Ziel laut Plan: 3× pro Woche)
    notes.push(w.kraftN >= 3 ? `Krafttraining: ${w.kraftN} von 3 Einheiten – Plan erfüllt.` : `Krafttraining: ${w.kraftN} von 3 geplanten Einheiten.`);
    // Padel-Pause
    const lastPadel = [w, ...weeksBefore(w.mon, 2)].every(x => x.padelN === 0);
    if (lastPadel) notes.push("Seit 3 Wochen kein Padel.");
    // Serie
    let streak = 0, m = isCurrent && !w.n ? addDays(w.mon, -7) : w.mon;
    while (week(m).n > 0 && streak < 200) { streak++; m = addDays(m, -7); }
    if (streak >= 2) notes.push(`${streak} Wochen in Folge aktiv.`);
    return { lvl, head, notes };
  }

  /* ---------- Bausteine ---------- */
  function delta(v, b, isCurrent) {
    const p = pct(v, b);
    if (p === null) return `<span class="dl">kein Vergleich</span>`;
    const cls = isCurrent ? "" : p >= 5 ? "up" : p <= -5 ? "down" : "";
    const arrow = p >= 5 ? "▲" : p <= -5 ? "▼" : "●";
    return `<span class="dl ${cls}">${arrow} ${p > 0 ? "+" : ""}${p} %</span>`;
  }

  function tiles(w, isCurrent) {
    const p4 = weeksBefore(w.mon, 4);
    const T = [
      ["MTB-Kilometer", nf(w.km), "km", w.km, avg(p4, x => x.km), v => nf(v) + " km", `${w.mtbN} ${w.mtbN === 1 ? "Fahrt" : "Fahrten"}`],
      ["Höhenmeter", nf(w.hm), "hm", w.hm, avg(p4, x => x.hm), v => nf(v) + " hm", w.mtbN ? `Ø ${nf(w.hm / w.mtbN)} pro Fahrt` : "–"],
      ["Padel", nf(w.padelN), w.padelN === 1 ? "Einheit" : "Einheiten", w.padelN, avg(p4, x => x.padelN), v => nf(v, 1), w.padelN ? hm(w.padelMin) + " gespielt" : "–"],
      ["Aktive Zeit", hm(w.min).replace(" h", ""), "h", w.min, avg(p4, x => x.min), v => hm(v), `${w.n} Aktivitäten · ${w.activeDays} Tage`]
    ];
    return T.map(([t, val, unit, v, b, f, sub]) => `<div class="kpi"><span class="h-l">${t}</span>
      <b>${val}<small>${unit}</small></b><span class="kpi-sub">${sub}</span>
      <span class="kpi-cmp">${delta(v, b, isCurrent)} <span class="dl-base">Ø 4 Wo.: ${f(b)}</span></span></div>`).join("");
  }

  function chart(w) {
    const el = $("sp-chart"); if (!el) return;
    const M = METRICS[metric];
    const thisMon = monday(new Date());
    const endMon = w.mon > addDays(thisMon, -7 * 11) ? thisMon : w.mon;
    const ws = Array.from({ length: 12 }, (_, i) => week(addDays(endMon, -7 * (11 - i))));
    const vals = ws.map(M.f), max = Math.max(1, ...vals), mean = vals.reduce((a, b) => a + b, 0) / vals.length;
    const W = Math.max(280, el.clientWidth || 320), H = 190, padL = 6, padR = 6, padT = 22, padB = 30;
    const bw = (W - padL - padR) / 12, y = v => padT + (H - padT - padB) * (1 - v / max);
    const bars = ws.map((x, i) => {
      const v = vals[i], X = padL + i * bw, isSel = iso(x.mon) === iso(w.mon), isNow = iso(x.mon) === iso(thisMon);
      const top = y(v), h = Math.max(v > 0 ? 2 : 0, H - padB - top);
      return `<g class="bar${isSel ? " sel" : ""}${isNow ? " now" : ""}" data-mon="${iso(x.mon)}" tabindex="0" role="button" aria-label="KW ${kw(x.mon)}: ${M.fmt(v)}">
        <rect class="hit" x="${X}" y="${padT - 18}" width="${bw}" height="${H - padT + 18}" fill="transparent"/>
        <rect x="${(X + bw * 0.18).toFixed(1)}" y="${(H - padB - h).toFixed(1)}" width="${(bw * 0.64).toFixed(1)}" height="${h.toFixed(1)}" rx="3"/>
        ${v > 0 && (bw > 26 || isSel) ? `<text class="val" x="${(X + bw / 2).toFixed(1)}" y="${(H - padB - h - 5).toFixed(1)}">${M.short(v)}</text>` : ""}
        <text class="lbl" x="${(X + bw / 2).toFixed(1)}" y="${H - padB + 16}">${kw(x.mon)}</text></g>`;
    }).join("");
    const my = y(mean).toFixed(1);
    el.innerHTML = `<div class="chart-leg"><span><i class="lg-bar"></i>${M.t} pro Woche</span><span><i class="lg-avg"></i>Ø 12 Wochen: ${M.fmt(mean)}</span></div><svg viewBox="0 0 ${W} ${H}" width="100%" height="${H}" role="img" aria-label="${M.t} der letzten 12 Wochen">
      ${bars}
      <line class="avg" x1="${padL}" x2="${W - padR}" y1="${my}" y2="${my}"/>
      <text class="lbl" x="${padL}" y="${H - 2}" text-anchor="start">KW</text>
    </svg>`;
  }

  function sportsList(w) {
    if (!w.n) return '<p class="note">Keine Aktivitäten in dieser Woche.</p>';
    const g = new Map();
    w.acts.forEach(a => { const k = label(a.t) === "E-MTB" || label(a.t) === "MTB" ? "Mountainbike" : label(a.t); const x = g.get(k) || { n: 0, min: 0, km: 0, hm: 0, c: a.c }; x.n++; x.min += a.min; x.km += a.km; x.hm += a.hm; g.set(k, x); });
    return [...g.entries()].sort((a, b) => b[1].min - a[1].min).map(([k, x]) => {
      const share = w.min ? Math.round(x.min / w.min * 100) : 0;
      const det = [hm(x.min), x.km >= 1 ? nf(x.km, x.km < 10 ? 1 : 0) + " km" : "", x.hm >= 10 ? nf(x.hm) + " hm" : ""].filter(Boolean).join(" · ");
      return `<div class="sport-row c-${x.c}"><div class="sr-top"><b>${esc(k)}</b><span>${x.n}×</span></div>
        <div class="sr-bar"><i style="width:${share}%"></i></div><span class="sr-det">${det} · ${share} % der Zeit</span></div>`;
    }).join("");
  }

  function actList(w) {
    if (!w.n) return "";
    return `<ul class="acts">${w.acts.map(a => {
      const dt = parse(a.d);
      const det = [hm(a.min), a.km >= 1 ? nf(a.km, 1) + " km" : "", a.hm >= 10 ? nf(a.hm) + " hm" : "", a.kcal ? nf(a.kcal) + " kcal" : ""].filter(Boolean).join(" · ");
      return `<li class="c-${a.c}"><span class="a-day">${WD[dt.getDay()]} ${dt.getDate()}.${dt.getMonth() + 1}.</span><b>${esc(label(a.t))}</b><span class="a-det">${det}</span></li>`;
    }).join("")}</ul>`;
  }

  function statTable(w) {
    const p4 = weeksBefore(w.mon, 4), p12 = weeksBefore(w.mon, 12);
    const year = ACTS.length ? Array.from({ length: 53 }, (_, i) => addDays(monday(new Date(w.mon.getFullYear(), 0, 4)), 7 * i)).filter(m => m.getFullYear() === w.mon.getFullYear() || addDays(m, 6).getFullYear() === w.mon.getFullYear()).map(week) : [];
    const R = [
      ["MTB-Kilometer", x => x.km, v => nf(v)],
      ["Höhenmeter", x => x.hm, v => nf(v)],
      ["MTB-Fahrten", x => x.mtbN, v => nf(v, 1)],
      ["Padel", x => x.padelN, v => nf(v, 1)],
      ["Krafttraining", x => x.kraftN, v => nf(v, 1)],
      ["Aktive Stunden", x => x.min / 60, v => nf(v, 1)],
      ["Aktive Tage", x => x.activeDays, v => nf(v, 1)],
      ["Kalorien", x => x.kcal, v => nf(v)]
    ];
    const rows = R.map(([t, f, fmt]) => {
      const best = year.reduce((b, x) => f(x) > (b ? f(b) : -1) ? x : b, null);
      return `<tr><th scope="row">${t}</th><td class="cur">${fmt(f(w))}</td><td>${fmt(avg(p4, f))}</td><td>${fmt(avg(p12, f))}</td>
        <td>${best && f(best) > 0 ? fmt(f(best)) + `<small>KW ${kw(best.mon)}</small>` : "–"}</td></tr>`;
    }).join("");
    return `<div class="tbl-wrap"><table class="stat-tbl"><thead><tr><th></th><th scope="col">KW ${kw(w.mon)}</th><th scope="col">Ø 4 Wo.</th><th scope="col">Ø 12 Wo.</th><th scope="col">Beste ${w.mon.getFullYear()}</th></tr></thead><tbody>${rows}</tbody></table></div>`;
  }

  function yearCompare(w) {
    const end = addDays(w.mon, 7), y = end.getFullYear() - (end.getMonth() === 0 && end.getDate() <= 7 ? 1 : 0);
    const cut = new Date(Math.min(end, Date.now()));
    const sum = (from, to) => {
      const s = { km: 0, hm: 0, mtbN: 0, padelN: 0, kraftN: 0, min: 0, n: 0 };
      ACTS.forEach(a => { if (a.date >= from && a.date < to) { s.n++; s.min += a.min; if (a.c === "mtb") { s.km += a.km; s.hm += a.hm; s.mtbN++; } if (a.c === "padel") s.padelN++; if (a.c === "kraft") s.kraftN++; } });
      return s;
    };
    const cur = sum(new Date(y, 0, 1), cut);
    const lastCut = new Date(cut); lastCut.setFullYear(y - 1);
    const prev = sum(new Date(y - 1, 0, 1), lastCut);
    const hasPrev = ACTS.some(a => a.date.getFullYear() === y - 1);
    const R = [["MTB-Kilometer", "km", v => nf(v)], ["Höhenmeter", "hm", v => nf(v)], ["MTB-Fahrten", "mtbN", v => nf(v)], ["Padel", "padelN", v => nf(v)], ["Krafttraining", "kraftN", v => nf(v)], ["Aktive Stunden", "min", v => nf(v / 60)], ["Aktivitäten", "n", v => nf(v)]];
    const dd = `${cut.getDate()}.${cut.getMonth() + 1}.`;
    return `<p class="note">${y} bis ${dd} im Vergleich zum gleichen Zeitraum ${y - 1}.</p>
      <div class="yc">${R.map(([t, k, f]) => `<div class="yc-i"><span class="h-l">${t}</span><b>${f(cur[k])}</b>
        <span class="kpi-cmp">${hasPrev ? delta(cur[k], prev[k], false) + ` <span class="dl-base">${y - 1}: ${f(prev[k])}</span>` : ""}</span></div>`).join("")}</div>`;
  }

  /* ---------- Gesamtansicht ---------- */
  function render() {
    const root = $("sport-root"); if (!root) return;
    if (loadState === "loading") { root.innerHTML = '<p class="note">Strava-Daten werden geladen …</p>'; return; }
    if (loadState === "error") { root.innerHTML = '<p class="note">Die Strava-Daten konnten nicht geladen werden. Bist du offline? Beim nächsten Öffnen mit Internet wird es erneut versucht.</p>'; return; }
    const thisMon = monday(new Date());
    if (!sel) sel = new Date().getDay() === 0 ? thisMon : addDays(thisMon, -7);   // Sonntag: aktuelle Woche, sonst letzte volle Woche
    const w = week(sel), isCurrent = iso(sel) === iso(thisMon);
    const v = verdict(w, isCurrent);
    const first = ACTS.length ? monday(ACTS[0].date) : thisMon;
    const upd = updated ? new Date(updated) : null;

    root.innerHTML = `
      <div class="sp-head">
        <div><div class="eyebrow">Sport-Wochenrückblick · KW ${kw(sel)}</div><h2>${range(sel)} ${sel.getFullYear()}</h2></div>
        <div class="wk-nav">
          <button type="button" class="nav-b" data-nav="-1" aria-label="Vorige Woche" ${sel <= first ? "disabled" : ""}>‹</button>
          <button type="button" class="nav-b" data-nav="1" aria-label="Nächste Woche" ${isCurrent ? "disabled" : ""}>›</button>
        </div>
      </div>
      <section class="verdict v-${v.lvl}"><b>${v.head}</b><ul>${v.notes.map(n => `<li>${esc(n)}</li>`).join("")}</ul></section>
      <div class="kpis">${tiles(w, isCurrent)}</div>

      <section class="section">
        <div class="sec-head"><h2>Verlauf 12 Wochen</h2></div>
        <div class="seg" role="tablist" aria-label="Kennzahl">${Object.entries(METRICS).map(([k, m]) => `<button type="button" role="tab" data-metric="${k}" aria-selected="${k === metric}">${m.t}</button>`).join("")}</div>
        <div id="sp-chart" class="sp-chart"></div>
        <p class="note">Tippe auf einen Balken, um diese Woche anzusehen. </p>
      </section>

      <section class="section">
        <h2>Alle Sportarten der Woche</h2>
        <div class="sports">${sportsList(w)}</div>
        ${actList(w)}
      </section>

      <section class="section">
        <h2>Statistik &amp; Vergleichswerte</h2>
        ${statTable(w)}
        <p class="note">Ø = Durchschnitt pro Woche der Wochen vor KW ${kw(sel)}. „Beste“ ist die stärkste Woche des Jahres.</p>
      </section>

      <section class="section">
        <h2>Jahresvergleich</h2>
        ${yearCompare(w)}
      </section>

      <p class="note">Quelle: Strava${upd ? ` · Stand ${upd.getDate()}.${upd.getMonth() + 1}.${upd.getFullYear()}, ${String(upd.getHours()).padStart(2, "0")}:${String(upd.getMinutes()).padStart(2, "0")} Uhr` : ""}. Aktualisiert sich jeden Sonntagabend. Padel ist in Strava als „Racquetball“ erfasst; E-MTB und MTB zählen gemeinsam.</p>`;
    chart(w);
  }

  function load() {
    loadState = "loading";
    return fetch("data/sport.json", { cache: "no-cache" }).then(r => { if (!r.ok) throw new Error(r.status); return r.json(); }).then(d => {
      ACTS = (d.activities || []).map(a => Object.assign({}, a, { date: parse(a.d), c: cat(a.t) })).sort((a, b) => a.d.localeCompare(b.d));
      updated = d.updated; weekCache.clear(); loadState = "ok";
    }).catch(() => { loadState = "error"; }).then(render);
  }

  /* ---------- Ereignisse ---------- */
  document.addEventListener("click", e => {
    const root = $("sport-root"); if (!root || !root.contains(e.target)) return;
    const nav = e.target.closest("[data-nav]"), m = e.target.closest("[data-metric]"), bar = e.target.closest(".bar[data-mon]");
    if (nav && !nav.disabled) { sel = addDays(sel, 7 * +nav.dataset.nav); render(); }
    else if (m) { metric = m.dataset.metric; render(); }
    else if (bar) { sel = parse(bar.dataset.mon); render(); }
  });
  document.addEventListener("keydown", e => { if ((e.key === "Enter" || e.key === " ") && e.target.matches && e.target.matches(".bar[data-mon]")) { e.preventDefault(); sel = parse(e.target.dataset.mon); render(); } });
  let rt; window.addEventListener("resize", () => { clearTimeout(rt); rt = setTimeout(() => { if (loadState === "ok" && $("sport-root") && !$("sport").hidden) chart(week(sel)); }, 150); });

  let loaded = false;
  window.Sport = {
    show() { if (!loaded) { loaded = true; load(); } else render(); },
    reload: load
  };
})();
