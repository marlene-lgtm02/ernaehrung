import { app, esc, fmt, fmt0, ring, toast, errMsg, params, isoDay, addDays, dayLabel, longDate, MEALS, dot, parseNum } from '../ui.js';
import { currentGoals, entriesForDay, activityForDay, deleteEntry, saveWeight, periodDays, cycleSignals } from '../store.js';
import { phaseFor } from '../cycle.js';
import { sumEntries } from '../calc.js';

export async function renderToday() {
  const day = params().day || isoDay();
  const [{ goals: g, weight }, entries, act, periods, signals] = await Promise.all([currentGoals(), entriesForDay(day), activityForDay(day), periodDays().catch(() => []), cycleSignals(addDays(day, -70))]);
  const phase = phaseFor(day, periods, signals);
  if (!g) { location.hash = '#/profil?neu=1'; return; }

  const s = sumEntries(entries);
  const burned = Math.round(Number(act?.active_kcal) || 0);
  const budget = g.kcal + burned;
  const left = budget - s.kcal;
  const over = left < 0;
  const steps = Number(act?.steps) || 0;

  const mealHtml = MEALS.map((m) => {
    const list = entries.filter((e) => e.meal === m.id);
    const kcal = list.reduce((a, e) => a + (Number(e.kcal) || 0), 0);
    const items = list.map((e) => {
      const name = e.foods?.name || e.recipes?.name || e.estimate_name || 'Eintrag';
      const sub = e.is_estimate ? 'geschätzt' : `${fmt0(e.grams)} g`;
      return `<button class="entry" data-del="${e.id}" data-name="${esc(name)}">
        <span class="name">${dot(e.foods?.nickel)}<span>${esc(name)} <span class="muted small">${sub}</span></span></span>
        <span class="num">${fmt0(e.kcal)}</span></button>`;
    }).join('');
    return `<div class="meal">
      <div class="row"><div><div class="meal-title">${m.label}</div><div class="muted small">${list.length ? fmt0(kcal) + ' kcal' : 'Noch nichts eingetragen'}</div></div>
      <a class="plus" href="#/add?meal=${m.id}&day=${day}" aria-label="${m.label}: Eintrag hinzufügen">+</a></div>
      ${items}
    </div>`;
  }).join('');

  app().innerHTML = `
    <div class="head">
      <div><div class="muted small">${esc(longDate(day))}</div><h1>${esc(dayLabel(day))}</h1></div>
      <div class="datebar">
        <a class="iconbtn" style="display:inline-flex;align-items:center;justify-content:center;text-decoration:none" href="#/heute?day=${addDays(day, -1)}" aria-label="Vorheriger Tag">‹</a>
        <a class="iconbtn" style="display:inline-flex;align-items:center;justify-content:center;text-decoration:none" href="#/heute?day=${addDays(day, 1)}" aria-label="Nächster Tag">›</a>
      </div>
    </div>

    <section class="hero">
      <div class="ring-wrap">
        ${ring({ size: 210, stroke: 16, value: s.kcal, max: budget, color: over ? 'var(--carbs)' : 'var(--kcal)', track: 'var(--hero-track)' })}
        <div class="ring-center"><div class="num big">${fmt0(Math.abs(left))}</div><div class="muted small" style="margin-top:6px">${over ? 'kcal drüber' : 'kcal übrig'}</div></div>
      </div>
      <div class="stats3">
        <div><div class="num">${fmt0(s.kcal)}</div><div class="muted tiny">gegessen</div></div>
        <div><div class="num">+${fmt0(burned)}</div><div class="muted tiny">verbrannt</div></div>
        <div><div class="num">${fmt0(g.kcal)}</div><div class="muted tiny">Ziel</div></div>
      </div>
    </section>

    <div class="grid2">
      <div class="card macro">${ring({ value: s.protein_g, max: g.protein, color: 'var(--protein)' })}
        <div><div class="tiny muted" style="font-weight:600">Eiweiß</div><div class="num">${fmt0(s.protein_g)}<span> / ${g.protein} g</span></div></div></div>
      <div class="card macro">${ring({ value: s.carbs_g, max: g.carbs, color: 'var(--carbs)' })}
        <div><div class="tiny muted" style="font-weight:600">Kohlenhydrate</div><div class="num">${fmt0(s.carbs_g)}<span> / ${g.carbs} g</span></div></div></div>
    </div>

    <div class="card">
      <div class="row" style="margin-bottom:8px"><span class="tiny muted" style="font-weight:600">Ballaststoffe</span><span class="small"><span class="num">${fmt0(s.fiber_g)}</span> / ${g.fiber} g</span></div>
      <div class="bar"><div style="width:${Math.min(100, s.fiber_g / g.fiber * 100)}%;background:var(--fiber)"></div></div>
    </div>

    ${phase ? `<a class="card" href="#/tracker?day=${day}" style="display:block;text-decoration:none">
      <div class="row"><h2 style="margin:0">Zyklus</h2><span class="small muted">Zyklustag ${phase.cycleDay} von etwa ${phase.length}</span></div>
      <div class="num" style="font-size:24px;margin:8px 0 2px">${esc(phase.name)}</div>
      <div class="tiny muted" style="margin-bottom:10px">nach ${esc(phase.basis)}</div>
      <div class="bar" style="margin-bottom:10px"><div style="width:${Math.min(100, phase.cycleDay / phase.length * 100)}%;background:var(--fiber)"></div></div>
      <div class="small" style="line-height:1.45"><b>Ernährung:</b> ${esc(phase.food)}</div>
      <div class="small" style="line-height:1.45;margin-top:6px"><b>Sport:</b> ${esc(phase.sport)}</div>
      <div class="small" style="line-height:1.45;margin-top:6px"><b>Normal:</b> ${esc(phase.normal)}</div>
    </a>` : ''}

    <div class="card"><h2>Mahlzeiten</h2>${mealHtml}</div>

    <div class="grid2">
      <div class="card">
        <div class="tiny muted" style="font-weight:600">Schritte</div>
        <div class="num" style="font-size:28px">${fmt0(steps)}</div>
        <div class="bar" style="margin-top:8px;height:6px"><div style="width:${Math.min(100, steps / g.steps * 100)}%;background:var(--ink)"></div></div>
        <div class="tiny muted" style="margin-top:6px">${steps ? 'Ziel ' + fmt0(g.steps) : 'Kommt bald per Kurzbefehl'}</div>
      </div>
      <form class="card" id="wForm">
        <label class="tiny muted" for="wIn" style="font-weight:600">Gewicht</label>
        <div class="num" style="font-size:28px">${weight ? fmt(weight.weight_kg) : '–'}<span style="font-size:14px"> kg</span></div>
        <div style="display:flex;gap:6px;margin-top:6px"><input id="wIn" type="text" inputmode="decimal" placeholder="neu" style="min-height:44px;padding:8px"><button class="btn" style="min-height:44px;padding:0 12px" aria-label="Gewicht speichern">OK</button></div>
      </form>
    </div>`;

  app().querySelectorAll('[data-del]').forEach((b) => {
    b.onclick = async () => {
      if (!confirm(`„${b.dataset.name}“ löschen?`)) return;
      try { await deleteEntry(b.dataset.del); toast('Gelöscht'); renderToday(); } catch (e) { toast(errMsg(e)); }
    };
  });
  document.getElementById('wForm').onsubmit = async (ev) => {
    ev.preventDefault();
    const v = parseNum(document.getElementById('wIn').value);
    if (!v) return;
    try { await saveWeight(day, v); toast('Gewicht gespeichert'); renderToday(); } catch (e) { toast(errMsg(e)); }
  };
}
