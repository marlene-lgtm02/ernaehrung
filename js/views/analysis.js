// Persönliche Auswertung: Muster aus den eigenen Daten, keine pauschalen Tipps
import { app, esc, fmt, fmt0, params, isoDay, addDays, MEALS, dot } from '../ui.js';
import { currentGoals, analysisData, periodDays, cycleSignals } from '../store.js';
import { phaseFor, PHASES } from '../cycle.js';

// Hülsenfrüchte und Soja: verträgt er nicht bzw. nickelreich, nie vorschlagen
const NO_SUGGEST = /bohne|linse|erbse|kichererbs|soja|tofu|lupine|erdnuss|hummus|edamame/i;
// Ballaststoffe pro 100 g (gerundete Richtwerte), ohne Hülsenfrüchte, Nüsse, Saaten und Hafer
const FIBER_IDEAS = [
  ['Flohsamenschalen', 80, '1 TL ≈ 4 g'],
  ['Pastinaken', 4.9, ''],
  ['Fenchel', 3.1, ''],
  ['Birne mit Schale', 3.1, 'Birke'],
  ['Karotten', 2.8, 'Birke, roh'],
  ['Kürbis (Hokkaido)', 2.5, ''],
  ['Apfel mit Schale', 2.4, 'Birke, roh'],
  ['Rotkohl und Weißkohl', 2.5, ''],
  ['Kartoffeln mit Schale', 2.2, ''],
  ['Blumenkohl', 2.0, '']
];
const avg = (a) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0);
const num = (v) => Number(v) || 0;

function card(title, body) { return `<div class="card"><h2>${esc(title)}</h2>${body}</div>`; }
function finding(head, text, tone = 'ink') {
  const c = { good: 'var(--protein)', warn: 'var(--carbs)', ink: 'var(--ink)' }[tone];
  return `<div style="padding:10px 0;border-top:1px solid var(--soft)"><div style="font-weight:600;color:${c}">${esc(head)}</div><div class="small" style="line-height:1.45;margin-top:2px">${text}</div></div>`;
}
const stat = (label, val, sub) => `<div class="card"><div class="tiny muted" style="font-weight:600">${label}</div><div class="num" style="font-size:26px">${val}</div><div class="small muted">${sub}</div></div>`;

export async function renderAnalysis() {
  const range = Number(params().tage) || 14;
  const today = isoDay();
  const from = addDays(today, -(range - 1));
  const [{ goals: g }, data, periods, signals] = await Promise.all([currentGoals(), analysisData(from), periodDays().catch(() => []), cycleSignals(addDays(from, -70))]);
  if (!g) { location.hash = '#/profil?neu=1'; return; }

  // Tage mit Einträgen (heute nur, wenn schon Abendessen da ist)
  const byDay = {};
  for (const e of data.entries) (byDay[e.day] ||= []).push(e);
  const days = Object.keys(byDay).filter((d) => d < today || byDay[d].some((e) => e.meal === 'abend')).sort();
  const act = Object.fromEntries(data.activity.map((a) => [a.day, a]));
  const logs = Object.fromEntries(data.logs.map((l) => [l.day, l]));
  const sum = (list, k) => list.reduce((a, e) => a + num(e[k]), 0);
  const D = days.map((d) => {
    const l = byDay[d];
    const burned = num(act[d]?.active_kcal);
    return { day: d, kcal: sum(l, 'kcal'), protein: sum(l, 'protein_g'), carbs: sum(l, 'carbs_g'), fiber: sum(l, 'fiber_g'), budget: g.kcal + burned,
      red: l.filter((e) => e.foods?.nickel === 'rot'), energy: logs[d]?.energy, weekend: [0, 6].includes(new Date(d + 'T12:00').getDay()) };
  });

  const tabs = `<div class="tabs" style="margin-bottom:12px">${[7, 14, 30, 90].map((n) => `<a class="tab ${n === range ? 'on' : ''}" href="#/auswertung?tage=${n}" style="display:inline-flex;align-items:center;text-decoration:none">${n} Tage</a>`).join('')}</div>`;
  const head = `<div class="head"><div><div class="muted small">Deine Muster</div><h1>Auswertung</h1></div><a class="btn quiet" href="#/verlauf">Zurück</a></div>`;
  if (D.length < 3) {
    app().innerHTML = `${head}${tabs}<div class="card"><p>Für eine Auswertung braucht es mindestens drei vollständig eingetragene Tage in diesem Zeitraum. Bisher: ${D.length}.</p></div>`;
    return;
  }

  const n = D.length;
  const inBudget = D.filter((d) => d.kcal <= d.budget + 50).length;
  const protHit = D.filter((d) => d.protein >= g.protein * 0.9).length;
  const fibHit = D.filter((d) => d.fiber >= g.fiber * 0.9).length;
  const out = [];

  // Überblick
  out.push(`<div class="grid2">
    ${stat('Kalorien im Schnitt', fmt0(avg(D.map((d) => d.kcal))), `${inBudget} von ${n} Tagen im Ziel`)}
    ${stat('Eiweiß im Schnitt', fmt0(avg(D.map((d) => d.protein))) + ' g', `${protHit} von ${n} Tagen erreicht (Ziel ${g.protein} g)`)}
    ${stat('Ballaststoffe', fmt0(avg(D.map((d) => d.fiber))) + ' g', `${fibHit} von ${n} Tagen erreicht (Ziel ${g.fiber} g)`)}
    ${stat('Kohlenhydrate', fmt0(avg(D.map((d) => d.carbs))) + ' g', `Ziel ${g.carbs} g`)}
  </div>`);

  // Mahlzeiten-Verteilung
  const mealStats = MEALS.map((m) => {
    const per = D.map((d) => byDay[d.day].filter((e) => e.meal === m.id));
    return { ...m, kcal: avg(per.map((l) => sum(l, 'kcal'))), protein: avg(per.map((l) => sum(l, 'protein_g'))), eaten: per.filter((l) => l.length).length };
  });
  const totK = mealStats.reduce((a, m) => a + m.kcal, 0) || 1;
  let dist = mealStats.map((m) => `<div style="margin-top:10px"><div class="row small"><span style="font-weight:600">${m.label}</span><span>${fmt0(m.kcal / totK * 100)} % · ${fmt0(m.kcal)} kcal · E ${fmt0(m.protein)} g</span></div>
    <div class="bar" style="margin-top:6px"><div style="width:${m.kcal / totK * 100}%;background:var(--kcal)"></div></div></div>`).join('');
  const f = [];
  const ownFoods = new Map();
  for (const e of data.entries) if (e.foods && e.food_id) ownFoods.set(e.food_id, e.foods);
  const foods = [...ownFoods.values()].filter((x) => num(x.kcal) > 0 && x.nickel !== 'rot' && !NO_SUGGEST.test(x.name));
  const protFoods = foods.filter((x) => num(x.protein_g) / num(x.kcal) * 100 >= 8).sort((a, b) => num(b.protein_g) / num(b.kcal) - num(a.protein_g) / num(a.kcal)).slice(0, 4);
  const protList = protFoods.length ? `Aus deinen eigenen Lebensmitteln passen dafür zum Beispiel ${protFoods.map((x) => `<b>${esc(x.name)}</b>`).join(', ')}.` : 'Nickelarme Eiweißquellen sind zum Beispiel Skyr, Magerquark, Hüttenkäse, Eier, Hähnchen oder Fisch.';
  const weakMeal = mealStats.filter((m) => m.id !== 'snack' && m.eaten >= n / 2 && m.protein < 20).sort((a, b) => a.protein - b.protein)[0];
  if (weakMeal) f.push(finding(`${weakMeal.label}: wenig Eiweiß`, `Im Schnitt ${fmt0(weakMeal.protein)} g. 25 bis 40 g pro Hauptmahlzeit verteilen das Eiweiß besser über den Tag. ${protList}`, 'warn'));
  const big = mealStats.find((m) => m.kcal / totK > 0.45);
  if (big) f.push(finding(`${big.label} ist deine größte Mahlzeit`, `${fmt0(big.kcal / totK * 100)} % deiner Kalorien. Das ist in Ordnung, wenn es dir so gut geht. Wenn du abends oft Hunger hast oder über dem Ziel landest, hilft es, etwas davon auf frühere Mahlzeiten zu verschieben.`));
  const snack = mealStats.find((m) => m.id === 'snack');
  if (snack.kcal / totK > 0.2) f.push(finding('Viele Snacks', `${fmt0(snack.kcal / totK * 100)} % deiner Kalorien kommen aus Snacks, im Schnitt ${fmt0(snack.kcal)} kcal am Tag. Eiweißreiche Hauptmahlzeiten machen Snacks oft überflüssig.`, 'warn'));
  if (!weakMeal && !big) f.push(finding('Gute Verteilung', 'Deine Kalorien und dein Eiweiß verteilen sich gleichmäßig auf die Mahlzeiten.', 'good'));
  out.push(card('Verteilung auf die Mahlzeiten', dist + f.join('')));

  // Ballaststoffe
  const fiberBy = new Map();
  for (const e of data.entries) {
    const name = e.foods?.name || e.recipes?.name || e.estimate_name;
    if (name && num(e.fiber_g) > 0) fiberBy.set(name, (fiberBy.get(name) || 0) + num(e.fiber_g));
  }
  const topFiber = [...fiberBy.entries()].sort((a, b) => b[1] - a[1]).slice(0, 3);
  const fibFoods = foods.filter((x) => num(x.fiber_g) >= 3).sort((a, b) => num(b.fiber_g) / num(b.kcal) - num(a.fiber_g) / num(a.kcal)).slice(0, 4);
  const fAvg = avg(D.map((d) => d.fiber));
  let fib = finding(fAvg >= g.fiber * 0.9 ? 'Ballaststoffe passen' : `Im Schnitt ${fmt0(g.fiber - fAvg)} g zu wenig`,
    `${topFiber.length ? `Deine wichtigsten Quellen: ${topFiber.map(([nm, v]) => `<b>${esc(nm)}</b> (${fmt0(v / n)} g am Tag)`).join(', ')}. ` : ''}`
    + (fAvg < g.fiber * 0.9 ? (fibFoods.length ? `Von deinen nickelarmen Lebensmitteln ohne Hülsenfrüchte haben viele Ballaststoffe: ${fibFoods.map((x) => `<b>${esc(x.name)}</b> (${fmt(x.fiber_g)} g/100 g)`).join(', ')}.` : 'Ohne Hülsenfrüchte helfen Gemüse, Obst mit Schale, Kartoffeln mit Schale und Flohsamenschalen. Prüfe sie mit deiner Nickelliste.') : ''),
    fAvg >= g.fiber * 0.9 ? 'good' : 'warn');
  fib += `<div style="padding:10px 0;border-top:1px solid var(--soft)"><div style="font-weight:600">Ideen ohne Hülsenfrüchte, meist nickelarm</div>
    ${FIBER_IDEAS.map(([nm, v, note]) => `<div class="row small" style="padding:4px 0"><span>${esc(nm)}${note ? ` <span class="tiny muted">${esc(note)}</span>` : ''}</span><span class="num" style="white-space:nowrap">${fmt(v)} g</span></div>`).join('')}
    <p class="tiny muted" style="margin:6px 0 0">Ballaststoffe pro 100 g, Richtwerte. Prüfe neue Lebensmittel trotzdem mit deiner Nickelliste. In der Birkenpollenzeit Äpfel, Birnen und Karotten lieber gegart essen.</p></div>`;
  out.push(card('Ballaststoffe', fib));

  // Nickel und Haut
  const redDays = D.filter((d) => d.red.length);
  if (redDays.length || data.skin.length) {
    const redCount = new Map();
    for (const d of redDays) for (const e of d.red) redCount.set(e.foods.name, (redCount.get(e.foods.name) || 0) + 1);
    const top = [...redCount.entries()].sort((a, b) => b[1] - a[1]).slice(0, 3);
    let nk = finding(`${redDays.length} von ${n} Tagen mit nickelreichem Essen`, top.length ? `Am häufigsten: ${top.map(([nm, c]) => `${dot('rot')} <b>${esc(nm)}</b> (${c}×)`).join(', ')}.` : 'Kein als nickelreich markiertes Lebensmittel.', redDays.length > n / 3 ? 'warn' : 'good');
    const skinBy = {};
    for (const s of data.skin) skinBy[s.day] = Math.max(skinBy[s.day] || 0, num(s.strength));
    const after = (set) => D.filter((d) => set(d)).map((d) => Math.max(skinBy[d.day] || 0, skinBy[addDays(d.day, 1)] || 0));
    const a1 = after((d) => d.red.length), a0 = after((d) => !d.red.length);
    if (a1.length >= 3 && a0.length >= 3) {
      const m1 = avg(a1), m0 = avg(a0);
      nk += finding('Juckreiz nach nickelreichen Tagen', `Am selben oder nächsten Tag im Schnitt Stärke ${fmt(m1)} nach nickelreichen Tagen, sonst ${fmt(m0)}. ${m1 - m0 >= 0.8 ? 'Das deutet auf einen Zusammenhang hin.' : 'Bisher kein deutlicher Unterschied.'}`, m1 - m0 >= 0.8 ? 'warn' : 'ink');
    } else if (data.skin.length) {
      nk += finding('Zusammenhang mit Juckreiz', 'Für einen Vergleich braucht es mindestens je drei Tage mit und ohne nickelreiches Essen.');
    }
    out.push(card('Nickel und Haut', nk));
  }

  // Energie
  const withE = D.filter((d) => d.energy);
  if (withE.length >= 4) {
    let en = '';
    const hi = withE.filter((d) => d.protein >= g.protein * 0.9).map((d) => d.energy), lo = withE.filter((d) => d.protein < g.protein * 0.9).map((d) => d.energy);
    if (hi.length >= 2 && lo.length >= 2) en += finding('Energie und Eiweiß', `An Tagen mit erreichtem Eiweißziel im Schnitt ${fmt(avg(hi))} von 5, sonst ${fmt(avg(lo))}.`, avg(hi) - avg(lo) >= 0.5 ? 'good' : 'ink');
    const under = withE.filter((d) => d.kcal < d.budget - 400).map((d) => d.energy), ok = withE.filter((d) => d.kcal >= d.budget - 400).map((d) => d.energy);
    if (under.length >= 2 && ok.length >= 2) en += finding('Energie und großes Defizit', `An Tagen mit mehr als 400 kcal unter dem Ziel im Schnitt ${fmt(avg(under))}, sonst ${fmt(avg(ok))}.${avg(ok) - avg(under) >= 0.5 ? ' Zu wenig essen kostet dich spürbar Energie.' : ''}`, avg(ok) - avg(under) >= 0.5 ? 'warn' : 'ink');
    const byPhase = {};
    for (const d of withE) { const ph = phaseFor(d.day, periods, signals); if (ph) (byPhase[ph.key] ||= []).push(d.energy); }
    const ph = Object.entries(byPhase).filter(([, v]) => v.length >= 2);
    if (ph.length >= 2) en += finding('Energie nach Zyklusphase', ph.map(([k, v]) => `${esc(PHASES[k].name)}: <b>${fmt(avg(v))}</b>`).join(' · '));
    if (en) out.push(card('Energielevel', en));
  }

  // Wochentage
  const we = D.filter((d) => d.weekend), wd = D.filter((d) => !d.weekend);
  if (we.length >= 2 && wd.length >= 3) {
    const diff = avg(we.map((d) => d.kcal)) - avg(wd.map((d) => d.kcal));
    if (Math.abs(diff) >= 200) out.push(card('Wochenende', finding(diff > 0 ? 'Am Wochenende mehr' : 'Am Wochenende weniger', `Am Wochenende isst du im Schnitt ${fmt0(Math.abs(diff))} kcal ${diff > 0 ? 'mehr' : 'weniger'} als unter der Woche.`, diff > 0 ? 'warn' : 'ink')));
  }

  app().innerHTML = `${head}${tabs}<p class="small muted" style="margin:0 0 12px">${n} eingetragene Tage seit ${esc(from.slice(8, 10) + '.' + from.slice(5, 7) + '.')} Hülsenfrüchte und nickelreiche Lebensmittel werden nie vorgeschlagen.</p>${out.join('')}`;
}
