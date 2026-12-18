// Eine Mahlzeit: Einträge, Nährwerte und Hinweise zur Aufteilung
import { app, esc, fmt0, toast, errMsg, params, isoDay, longDate, dayLabel, MEALS, dot } from '../ui.js';
import { currentGoals, entriesForDay, deleteEntry } from '../store.js';
import { sumEntries } from '../calc.js';

// Richtwert: Anteil am Tagesziel je Mahlzeit
export const SHARE = { fruehstueck: 0.25, mittag: 0.35, abend: 0.3, snack: 0.1 };

function bar(label, val, target, color, unit = 'g') {
  const pct = target ? Math.min(100, val / target * 100) : 0;
  return `<div style="margin-top:12px">
    <div class="row small"><span style="font-weight:600">${label}</span><span><span class="num">${fmt0(val)}</span> <span class="muted">/ ${fmt0(target)} ${unit}</span></span></div>
    <div class="bar" style="margin-top:6px"><div style="width:${pct}%;background:${color}"></div></div>
  </div>`;
}

function tips(mealId, s, t, day, g, list) {
  const out = [];
  if (!list.length) return out;
  const isSnack = mealId === 'snack';
  const dayProteinShare = day.protein_g ? s.protein_g / day.protein_g : 0;
  if (!isSnack && s.protein_g < 20) {
    out.push(['Mehr Eiweiß', `${fmt0(s.protein_g)} g sind für eine Hauptmahlzeit wenig. 25 bis 40 g pro Mahlzeit halten länger satt und schützen beim Abnehmen die Muskeln. Gut geeignet und nickelarm sind Skyr, Magerquark, Hüttenkäse, Eier, Hähnchen oder Fisch.`]);
  } else if (!isSnack && s.protein_g >= 25) {
    out.push(['Eiweiß passt', `${fmt0(s.protein_g)} g Eiweiß sind eine gute Menge für eine Mahlzeit.`]);
  }
  if (s.protein_g > 60 || (dayProteinShare > 0.6 && day.protein_g > 40)) {
    out.push(['Eiweiß verteilen', 'Ein großer Teil deines Tageseiweißes steckt in dieser Mahlzeit. Gleichmäßig über den Tag verteilt nutzt der Körper es besser.']);
  }
  if (s.carbs_g > 3 * Math.max(5, s.protein_g) && s.carbs_g > 30) {
    out.push(['Kohlenhydrate kombinieren', 'Hier sind viele Kohlenhydrate und wenig Eiweiß. Mit einer Eiweißquelle dazu steigt der Blutzucker langsamer und der Heißhunger kommt später.']);
  }
  if (s.fiber_g < t.fiber * 0.6 && !isSnack) {
    out.push(['Ballaststoffe', `Erst ${fmt0(s.fiber_g)} g. Ohne Hülsenfrüchte helfen Gemüse wie Karotten, Zucchini oder Brokkoli, Beeren, Kartoffeln mit Schale oder ein Teelöffel Flohsamenschalen.`]);
  }
  if (s.kcal > g.kcal * 0.45) {
    out.push(['Große Mahlzeit', `Diese Mahlzeit hat fast die Hälfte deines Tagesziels. Das ist in Ordnung, wenn es so geplant ist. Sonst bleibt für den Rest des Tages wenig übrig.`]);
  }
  if (list.some((e) => e.foods?.nickel === 'rot')) {
    out.push(['Nickel', 'Mindestens ein Lebensmittel ist als nickelreich markiert. Wenn möglich, an diesem Tag sonst nickelarm essen.']);
  }
  return out;
}

export async function renderMeal() {
  const p = params();
  const day = p.day || isoDay();
  const m = MEALS.find((x) => x.id === p.meal) || MEALS[0];
  const [{ goals: g }, entries] = await Promise.all([currentGoals(), entriesForDay(day)]);
  if (!g) { location.hash = '#/profil?neu=1'; return; }
  const list = entries.filter((e) => e.meal === m.id);
  const s = sumEntries(list);
  const dayS = sumEntries(entries);
  const share = SHARE[m.id];
  const t = { kcal: g.kcal * share, protein: g.protein * share, carbs: g.carbs * share, fiber: g.fiber * share };
  const ts = tips(m.id, s, t, dayS, g, list);

  app().innerHTML = `
    <div class="head">
      <div><div class="muted small">${esc(dayLabel(day))} · ${esc(longDate(day))}</div><h1>${esc(m.label)}</h1></div>
      <a class="btn quiet" href="#/heute?day=${day}">Zurück</a>
    </div>
    <div class="card">
      <div class="row"><div><div class="num" style="font-size:36px">${fmt0(s.kcal)}</div><div class="small muted">kcal von etwa ${fmt0(t.kcal)}</div></div>
      <a class="plus" href="#/add?meal=${m.id}&day=${day}&from=mahlzeit" aria-label="${esc(m.label)}: Eintrag hinzufügen">+</a></div>
      ${bar('Eiweiß', s.protein_g, t.protein, 'var(--protein)')}
      ${bar('Kohlenhydrate', s.carbs_g, t.carbs, 'var(--carbs)')}
      ${bar('Ballaststoffe', s.fiber_g, t.fiber, 'var(--fiber)')}
      <p class="tiny muted" style="margin:10px 0 0">Richtwert: ${Math.round(share * 100)} % deines Tagesziels.</p>
    </div>
    <div class="card"><h2>Gegessen</h2>
      ${list.length ? list.map((e) => {
        const name = e.foods?.name || e.recipes?.name || e.estimate_name || 'Eintrag';
        const sub = e.is_estimate ? 'geschätzt' : `${fmt0(e.grams)} g`;
        return `<div class="entry" style="cursor:default">
          <span class="name" style="flex:1">${dot(e.foods?.nickel)}<span>${esc(name)} <span class="muted small">${sub}</span><br><span class="tiny muted">E ${fmt0(e.protein_g)} · K ${fmt0(e.carbs_g)} · B ${fmt0(e.fiber_g)} g</span></span></span>
          <span class="num">${fmt0(e.kcal)}</span>
          <button class="iconbtn" data-del="${e.id}" data-name="${esc(name)}" aria-label="${esc(name)} löschen" style="background:var(--soft)">×</button>
        </div>`;
      }).join('') : '<p class="empty">Noch nichts eingetragen.</p>'}
      <a class="btn quiet full" href="#/add?meal=${m.id}&day=${day}&from=mahlzeit" style="margin-top:10px">Hinzufügen</a>
    </div>
    ${ts.length ? `<div class="card"><h2>Hinweise</h2>
      ${ts.map(([h, txt]) => `<div style="padding:8px 0;border-top:1px solid var(--soft)"><div style="font-weight:600;font-size:15px">${esc(h)}</div><div class="small" style="line-height:1.45;margin-top:2px">${esc(txt)}</div></div>`).join('')}
    </div>` : ''}`;

  app().querySelectorAll('[data-del]').forEach((b) => {
    b.onclick = async () => {
      if (!confirm(`„${b.dataset.name}“ löschen?`)) return;
      try { await deleteEntry(b.dataset.del); toast('Gelöscht'); renderMeal(); } catch (e) { toast(errMsg(e)); }
    };
  });
}
