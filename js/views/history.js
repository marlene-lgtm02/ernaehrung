// Verlauf: Gewicht mit Trendlinie
import { app, esc, fmt, fmt0, toast, errMsg, isoDay, parseNum, longDate, addDays } from '../ui.js';
import { weights, saveWeight, deleteWeight, currentGoals, analysisData } from '../store.js';
import { trend } from '../calc.js';

function chart(points, goal, proj = []) {
  if (!points.length) return '<p class="empty">Trag dein Gewicht ein, dann erscheint hier deine Kurve.</p>';
  const W = 340, H = 180, P = 28;
  const ws = [...points.flatMap((p) => [p.weight_kg, p.trend]), ...proj.map((p) => p.v)];
  const min = Math.floor(Math.min(...ws) - 0.5), max = Math.ceil(Math.max(...ws) + 0.5);
  const t0 = new Date(points[0].day).getTime(), t1 = new Date((proj.length ? proj[proj.length - 1] : points[points.length - 1]).day).getTime();
  const x = (d) => (t1 === t0 ? (P + W - 8) / 2 : P + (new Date(d).getTime() - t0) / (t1 - t0) * (W - P - 8));
  const sd = (d) => `${d.slice(8, 10)}.${d.slice(5, 7)}.`;
  const y = (v) => 8 + (max - v) / (max - min) * (H - 8 - 22);
  const line = points.map((p, i) => `${i ? 'L' : 'M'}${x(p.day).toFixed(1)},${y(p.trend).toFixed(1)}`).join(' ');
  const dots = points.map((p) => `<circle cx="${x(p.day).toFixed(1)}" cy="${y(p.weight_kg).toFixed(1)}" r="${points.length > 1 ? 2.5 : 4}" fill="${points.length > 1 ? 'var(--muted)' : 'var(--ink)'}" opacity="${points.length > 1 ? 0.5 : 1}"></circle>`).join('')
    + `<text x="${points.length > 1 ? P : x(points[0].day)}" y="${H - 4}" font-size="10" fill="var(--muted)" text-anchor="${points.length > 1 ? 'start' : 'middle'}">${sd(points[0].day)}</text>`
    + (points.length > 1 || proj.length ? `<text x="${W - 8}" y="${H - 4}" font-size="10" fill="var(--muted)" text-anchor="end">${sd((proj.length ? proj[proj.length - 1] : points[points.length - 1]).day)}</text>` : '');
  const goalLine = goal && goal >= min && goal <= max ? `<line x1="${P}" x2="${W - 8}" y1="${y(goal)}" y2="${y(goal)}" stroke="var(--protein)" stroke-dasharray="4 4"></line><text x="${W - 8}" y="${y(goal) - 4}" text-anchor="end" font-size="10" fill="var(--protein)">Ziel ${fmt(goal)}</text>` : '';
  return `<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="Gewichtsverlauf mit Trendlinie">
    <text x="0" y="${y(max) + 4}" font-size="10" fill="var(--muted)">${max}</text>
    <text x="0" y="${y(min) + 4}" font-size="10" fill="var(--muted)">${min}</text>
    ${proj.length ? `<path d="M${x(proj[0].day).toFixed(1)},${y(proj[0].v).toFixed(1)} L${x(proj[proj.length - 1].day).toFixed(1)},${y(proj[proj.length - 1].v).toFixed(1)}" fill="none" stroke="var(--protein)" stroke-width="2.5" stroke-dasharray="5 5"></path><text x="${x(proj[proj.length - 1].day).toFixed(1)}" y="${(y(proj[proj.length - 1].v) - 8).toFixed(1)}" text-anchor="end" font-size="11" font-weight="700" fill="var(--protein)">${fmt(proj[proj.length - 1].v)}</text>` : ''}
    ${goalLine}${dots}<path d="${line}" fill="none" stroke="var(--ink)" stroke-width="2.5" stroke-linejoin="round"></path>
  </svg>`;
}

// Steigung in kg pro Tag (lineare Regression)
function slope(pts) {
  const t = pts.map((p) => new Date(p.day).getTime() / 86400000), v = pts.map((p) => p.weight_kg);
  const mt = t.reduce((a, b) => a + b, 0) / t.length, mv = v.reduce((a, b) => a + b, 0) / v.length;
  let num = 0, den = 0;
  for (let i = 0; i < t.length; i++) { num += (t[i] - mt) * (v[i] - mv); den += (t[i] - mt) ** 2; }
  return den ? num / den : 0;
}

function forecast(pts, g, profile, data) {
  const today = isoDay();
  const last = pts[pts.length - 1];
  const res = {};
  const recent = pts.filter((p) => p.day >= addDays(today, -28));
  if (recent.length >= 5 && (new Date(recent[recent.length - 1].day) - new Date(recent[0].day)) / 86400000 >= 10) res.scale = slope(recent);
  if (data && g) {
    const byDay = {};
    for (const e of data.entries) if (e.day < today) byDay[e.day] = (byDay[e.day] || 0) + (Number(e.kcal) || 0);
    const days = Object.keys(byDay).filter((d) => byDay[d] > 500);
    if (days.length >= 5) {
      const burned = Object.fromEntries(data.activity.map((a) => [a.day, Number(a.active_kcal) || 0]));
      const def = days.reduce((a, d) => a + g.tdee + (burned[d] || 0) - byDay[d], 0) / days.length;
      res.food = -def / 7000; res.foodDays = days.length; res.foodDef = def;
    }
  }
  if (profile?.phase !== 'halten') res.plan = -(Number(profile?.loss_per_week_kg) || 0) / 7;
  res.main = res.scale ?? res.food ?? res.plan ?? 0;
  res.mainSrc = res.scale != null ? 'Waage' : res.food != null ? 'Essen' : 'Plan';
  res.from = last;
  return res;
}

export async function renderHistory() {
  const [list, { goals: g, profile }, data] = await Promise.all([weights(), currentGoals(), analysisData(addDays(isoDay(), -14)).catch(() => null)]);
  const pts = trend(list);
  const last = pts[pts.length - 1];
  const weekAgo = pts.filter((p) => p.day <= isoDayMinus(last?.day, 7)).pop();
  const perWeek = last && weekAgo ? Math.round((last.trend - weekAgo.trend) * 10) / 10 : null;
  const start = Number(profile?.start_weight_kg), goal = Number(profile?.goal_weight_kg);
  const fc = last ? forecast(pts.map((p) => ({ day: p.day, weight_kg: p.weight_kg })), g, profile, data) : null;
  const proj = fc && fc.main ? [{ day: last.day, v: last.trend }, { day: addDays(last.day, 28), v: Math.round((last.trend + fc.main * 28) * 10) / 10 }] : [];
  const goalDate = (k) => (goal && k < 0 && last.trend > goal ? addDays(isoDay(), Math.ceil((last.trend - goal) / -k)) : null);
  const fcRow = (label, k, sub) => k == null ? '' : `<div class="row" style="padding:8px 0;border-top:1px solid var(--soft)"><span><span style="font-weight:600">${label}</span><br><span class="tiny muted">${sub}</span></span>
    <span style="text-align:right;white-space:nowrap"><span class="num">${fmt(last.trend + k * 28)} kg</span><br><span class="tiny muted">${k < 0 ? fmt(k * 7) + ' kg/Woche' : k > 0 ? '+' + fmt(k * 7) + ' kg/Woche' : 'stabil'}${goalDate(k) ? '<br>Ziel ca. ' + esc(goalDate(k).slice(8, 10) + '.' + goalDate(k).slice(5, 7) + '.' + goalDate(k).slice(2, 4)) : ''}</span></span></div>`;
  const progress = last && start && goal && start !== goal ? Math.max(0, Math.min(100, Math.round((start - last.trend) / (start - goal) * 100))) : null;

  app().innerHTML = `
    <div class="head"><div><div class="muted small">Gewicht</div><h1>Verlauf</h1></div></div>
    <a class="card" href="#/auswertung" style="display:flex;justify-content:space-between;align-items:center;text-decoration:none;color:inherit"><span><span style="font-weight:600;font-size:17px">Auswertung</span><br><span class="small muted">Dein Essverhalten, Nickel, Energie</span></span><span class="num" style="font-size:22px">›</span></a>
    <div class="grid2">
      <div class="card"><div class="tiny muted" style="font-weight:600">Trend</div><div class="num" style="font-size:28px">${last ? fmt(last.trend) : '–'}<span style="font-size:14px"> kg</span></div>
        <div class="small" style="color:var(--protein);font-weight:600">${perWeek == null ? '' : `${perWeek > 0 ? '+' : ''}${fmt(perWeek)} kg / Woche`}</div></div>
      <div class="card"><div class="tiny muted" style="font-weight:600">Zum Ziel</div><div class="num" style="font-size:28px">${progress == null ? '–' : progress + ' %'}</div>
        <div class="small muted">${goal ? 'Ziel ' + fmt(goal) + ' kg' : 'Ziel im Profil eintragen'}</div></div>
    </div>
    <div class="card">${chart(pts.slice(-120), goal || null, proj)}<p class="muted tiny" style="margin:8px 0 0">Linie = Durchschnitt der letzten 7 Einträge, Punkte = einzelne Messungen${proj.length ? ', gestrichelt = Prognose für 4 Wochen' : ''}.</p></div>
    ${fc ? `<div class="card"><h2>Prognose in 4 Wochen</h2>
      ${fcRow('Nach deiner Waage', fc.scale, 'Trend der letzten 4 Wochen')}
      ${fcRow('Nach deinem Essen', fc.food, fc.food != null ? `${fc.foodDays} Tage, im Schnitt ${fmt0(Math.abs(fc.foodDef))} kcal ${fc.foodDef >= 0 ? 'Defizit' : 'Überschuss'}` : '')}
      ${fcRow('Nach deinem Plan', fc.plan, 'Abnahme pro Woche aus dem Profil')}
      ${fc.scale == null ? '<p class="tiny muted" style="margin:8px 0 0">Die Prognose nach Waage erscheint ab fünf Messungen über mindestens zehn Tage.</p>' : ''}
      <p class="tiny muted" style="margin:8px 0 0">Schätzung mit 7.000 kcal pro kg. Wasser und Zyklus lassen das Gewicht schwanken.</p>
    </div>` : ''}
    <form class="card stack" id="wf">
      <h2>Gewicht eintragen</h2>
      <div class="fields2"><label>Datum<input type="date" name="day" value="${isoDay()}"></label><label>Gewicht (kg)<input name="w" inputmode="decimal" required></label></div>
      <button class="btn full">Speichern</button>
    </form>
    <div class="card"><h2>Einträge</h2>
      ${list.length ? [...list].reverse().slice(0, 60).map((w) => `<div class="row" style="padding:6px 0;border-top:1px solid var(--soft)"><span class="small">${esc(longDate(w.day))}</span><span style="display:flex;align-items:center;gap:8px"><span class="num">${fmt(w.weight_kg)} kg</span><button class="iconbtn" data-del="${w.id}" aria-label="Eintrag löschen" style="background:var(--soft)">×</button></span></div>`).join('') : '<p class="empty">Noch keine Einträge.</p>'}
    </div>`;

  document.getElementById('wf').onsubmit = async (ev) => {
    ev.preventDefault();
    const f = new FormData(ev.target);
    const v = parseNum(f.get('w'));
    if (!v) return;
    try { await saveWeight(f.get('day'), v); toast('Gespeichert'); renderHistory(); } catch (e) { toast(errMsg(e)); }
  };
  app().querySelectorAll('[data-del]').forEach((b) => {
    b.onclick = async () => {
      if (!confirm('Diesen Eintrag löschen?')) return;
      try { await deleteWeight(b.dataset.del); renderHistory(); } catch (e) { toast(errMsg(e)); }
    };
  });
}

function isoDayMinus(iso, n) {
  if (!iso) return '';
  const [y, m, d] = iso.split('-').map(Number);
  return isoDay(new Date(y, m - 1, d - n));
}
