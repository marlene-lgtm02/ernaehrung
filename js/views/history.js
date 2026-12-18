// Verlauf: Gewicht mit Trendlinie
import { app, esc, fmt, toast, errMsg, isoDay, parseNum, longDate } from '../ui.js';
import { weights, saveWeight, deleteWeight, currentGoals } from '../store.js';
import { trend } from '../calc.js';

function chart(points, goal) {
  if (!points.length) return '<p class="empty">Trag dein Gewicht ein, dann erscheint hier deine Kurve.</p>';
  const W = 340, H = 180, P = 28;
  const ws = points.flatMap((p) => [p.weight_kg, p.trend]);
  const min = Math.floor(Math.min(...ws) - 0.5), max = Math.ceil(Math.max(...ws) + 0.5);
  const t0 = new Date(points[0].day).getTime(), t1 = new Date(points[points.length - 1].day).getTime();
  const x = (d) => (t1 === t0 ? (P + W - 8) / 2 : P + (new Date(d).getTime() - t0) / (t1 - t0) * (W - P - 8));
  const sd = (d) => `${d.slice(8, 10)}.${d.slice(5, 7)}.`;
  const y = (v) => 8 + (max - v) / (max - min) * (H - 8 - 22);
  const line = points.map((p, i) => `${i ? 'L' : 'M'}${x(p.day).toFixed(1)},${y(p.trend).toFixed(1)}`).join(' ');
  const dots = points.map((p) => `<circle cx="${x(p.day).toFixed(1)}" cy="${y(p.weight_kg).toFixed(1)}" r="${points.length > 1 ? 2.5 : 4}" fill="${points.length > 1 ? 'var(--muted)' : 'var(--ink)'}" opacity="${points.length > 1 ? 0.5 : 1}"></circle>`).join('')
    + `<text x="${points.length > 1 ? P : x(points[0].day)}" y="${H - 4}" font-size="10" fill="var(--muted)" text-anchor="${points.length > 1 ? 'start' : 'middle'}">${sd(points[0].day)}</text>`
    + (points.length > 1 ? `<text x="${W - 8}" y="${H - 4}" font-size="10" fill="var(--muted)" text-anchor="end">${sd(points[points.length - 1].day)}</text>` : '');
  const goalLine = goal && goal >= min && goal <= max ? `<line x1="${P}" x2="${W - 8}" y1="${y(goal)}" y2="${y(goal)}" stroke="var(--protein)" stroke-dasharray="4 4"></line><text x="${W - 8}" y="${y(goal) - 4}" text-anchor="end" font-size="10" fill="var(--protein)">Ziel ${fmt(goal)}</text>` : '';
  return `<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="Gewichtsverlauf mit Trendlinie">
    <text x="0" y="${y(max) + 4}" font-size="10" fill="var(--muted)">${max}</text>
    <text x="0" y="${y(min) + 4}" font-size="10" fill="var(--muted)">${min}</text>
    ${goalLine}${dots}<path d="${line}" fill="none" stroke="var(--ink)" stroke-width="2.5" stroke-linejoin="round"></path>
  </svg>`;
}

export async function renderHistory() {
  const [list, { goals: g, profile }] = await Promise.all([weights(), currentGoals()]);
  const pts = trend(list);
  const last = pts[pts.length - 1];
  const weekAgo = pts.filter((p) => p.day <= isoDayMinus(last?.day, 7)).pop();
  const perWeek = last && weekAgo ? Math.round((last.trend - weekAgo.trend) * 10) / 10 : null;
  const start = Number(profile?.start_weight_kg), goal = Number(profile?.goal_weight_kg);
  const progress = last && start && goal && start !== goal ? Math.max(0, Math.min(100, Math.round((start - last.trend) / (start - goal) * 100))) : null;

  app().innerHTML = `
    <div class="head"><div><div class="muted small">Gewicht</div><h1>Verlauf</h1></div></div>
    <div class="grid2">
      <div class="card"><div class="tiny muted" style="font-weight:600">Trend</div><div class="num" style="font-size:28px">${last ? fmt(last.trend) : '–'}<span style="font-size:14px"> kg</span></div>
        <div class="small" style="color:var(--protein);font-weight:600">${perWeek == null ? '' : `${perWeek > 0 ? '+' : ''}${fmt(perWeek)} kg / Woche`}</div></div>
      <div class="card"><div class="tiny muted" style="font-weight:600">Zum Ziel</div><div class="num" style="font-size:28px">${progress == null ? '–' : progress + ' %'}</div>
        <div class="small muted">${goal ? 'Ziel ' + fmt(goal) + ' kg' : 'Ziel im Profil eintragen'}</div></div>
    </div>
    <div class="card">${chart(pts.slice(-120), goal || null)}<p class="muted tiny" style="margin:8px 0 0">Linie = Durchschnitt der letzten 7 Einträge, Punkte = einzelne Messungen.</p></div>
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
