// Eintrag hinzufügen: Suche, Barcode, Rezept, Schätzung, neues Lebensmittel
import { app, esc, fmt, fmt0, toast, errMsg, params, isoDay, mealLabel, parseNum, NICKEL, MEALS } from '../ui.js';
import { addEntry, ensureFood, updateFood, recipes, recipeFull, foodUsage } from '../store.js';
import { scale, recipePer100 } from '../calc.js';
import { mountSearch, mountBarcode, mountNewFood, stopScanner, per100Line } from './foodpicker.js';

const TABS = [
  { id: 'suche', label: 'Suchen' },
  { id: 'barcode', label: 'Barcode' },
  { id: 'rezept', label: 'Rezepte' },
  { id: 'schaetzen', label: 'Schätzen' },
  { id: 'neu', label: 'Neu' }
];

let ctx = {};

export async function renderAdd() {
  const p = params();
  ctx = { meal: p.meal || 'snack', day: p.day || isoDay(), from: p.from };
  ctx.back = () => (ctx.from === 'mahlzeit' ? `#/mahlzeit?meal=${ctx.meal}&day=${ctx.day}` : `#/heute?day=${ctx.day}`);
  app().innerHTML = `
    <div class="head">
      <div><div class="muted small">${esc(mealLabel(ctx.meal))}</div><h1>Eintragen</h1></div>
      <a class="btn quiet" href="${ctx.back()}" id="close">Fertig</a>
    </div>
    <div class="tabs" role="tablist">${TABS.map((t) => `<button class="tab" role="tab" data-t="${t.id}">${t.label}</button>`).join('')}</div>
    <div class="card" id="pane"></div>`;
  document.getElementById('close').onclick = stopScanner;
  app().querySelectorAll('[data-t]').forEach((b) => { b.onclick = () => show(b.dataset.t); });
  show('suche');
}

function show(tab, preset) {
  stopScanner();
  app().querySelectorAll('[data-t]').forEach((b) => {
    b.classList.toggle('on', b.dataset.t === tab);
    b.setAttribute('aria-selected', b.dataset.t === tab);
  });
  const pane = document.getElementById('pane');
  if (tab === 'suche') mountSearch(pane, pickFood);
  if (tab === 'barcode') mountBarcode(pane, pickFood, (code) => show('neu', { barcode: code }));
  if (tab === 'neu') mountNewFood(pane, pickFood, preset);
  if (tab === 'rezept') mountRecipes(pane);
  if (tab === 'schaetzen') mountEstimate(pane);
}

// Menge wählen und eintragen
async function pickFood(food) {
  stopScanner();
  if (food.id && !food.lastGrams) {
    try { const u = await foodUsage(); food = { ...food, lastGrams: u.lastGrams?.get(food.id) }; } catch (e) { /* ohne Vorschlag */ }
  }
  const pane = document.getElementById('pane');
  pane.innerHTML = `
    <div class="stack">
      <div><div class="num" style="font-size:22px">${esc(food.name)}</div>${food.brand ? `<div class="muted small">${esc(food.brand)}</div>` : ''}
      <div class="muted tiny" style="margin-top:4px">${per100Line(food)}</div></div>
      <label>Menge in Gramm (bei Getränken ml)<input id="grams" inputmode="decimal" value="${food.lastGrams || 100}" autofocus></label>
      <div class="calc-box" id="calc"></div>
      <label>Mahlzeit<select id="meal">${MEALS.map((m) => `<option value="${m.id}" ${m.id === ctx.meal ? 'selected' : ''}>${m.label}</option>`).join('')}</select></label>
      <label>Nickel-Ampel<select id="nickel"><option value="">Unbekannt</option>${Object.entries(NICKEL).map(([k, l]) => `<option value="${k}" ${food.nickel === k ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
      <button class="btn full" id="save">Eintragen</button>
      <button class="btn quiet full" id="back">Zurück</button>
    </div>`;
  const g = pane.querySelector('#grams');
  const upd = () => {
    const v = scale(food, parseNum(g.value) || 0);
    pane.querySelector('#calc').innerHTML = `
      <div><div class="num">${fmt0(v.kcal)}</div><div class="tiny muted">kcal</div></div>
      <div><div class="num">${fmt(v.protein_g)}</div><div class="tiny muted">Eiweiß</div></div>
      <div><div class="num">${fmt(v.carbs_g)}</div><div class="tiny muted">KH</div></div>
      <div><div class="num">${fmt(v.fiber_g)}</div><div class="tiny muted">Ballast.</div></div>`;
  };
  g.oninput = upd;
  upd();
  g.select?.();
  pane.querySelector('#back').onclick = () => show('suche');
  pane.querySelector('#save').onclick = async (ev) => {
    const grams = parseNum(g.value);
    if (!grams) { toast('Bitte eine Menge eingeben'); return; }
    ev.target.disabled = true;
    try {
      let saved = await ensureFood(food);
      const nickel = pane.querySelector('#nickel').value || null;
      if ((saved.nickel || null) !== nickel) saved = await updateFood(saved.id, { nickel });
      ctx.meal = pane.querySelector('#meal').value;
      await addEntry({ day: ctx.day, meal: ctx.meal, food_id: saved.id, grams, ...scale(saved, grams) });
      toast(`${saved.name} eingetragen`);
      show('suche');
    } catch (e) { toast(errMsg(e)); ev.target.disabled = false; }
  };
}

// Rezepte
async function mountRecipes(pane) {
  pane.innerHTML = '<p class="empty">Lade Rezepte …</p>';
  try {
    const list = await recipes();
    pane.innerHTML = list.length
      ? list.map((r, i) => `<button class="list-item" data-i="${i}"><span style="font-weight:600">${esc(r.name)}</span><span class="muted small">wählen</span></button>`).join('')
      : '<p class="empty">Noch keine Rezepte. Lege sie unter „Rezepte“ in der unteren Leiste an.</p>';
    pane.querySelectorAll('[data-i]').forEach((b) => { b.onclick = () => pickRecipe(list[Number(b.dataset.i)].id); });
  } catch (e) { pane.innerHTML = `<p class="err">${esc(errMsg(e))}</p>`; }
}

async function pickRecipe(id) {
  const pane = document.getElementById('pane');
  const { recipe, ingredients } = await recipeFull(id);
  const per = recipePer100(ingredients, recipe.cooked_weight_g);
  pane.innerHTML = `
    <div class="stack">
      <div><div class="num" style="font-size:22px">${esc(recipe.name)}</div>
      <div class="muted tiny" style="margin-top:4px">${per100Line(per)}${per.totalWeight ? ` · Gesamt ${fmt0(per.totalWeight)} g` : ''}</div></div>
      <label>Gegessene Menge in Gramm<input id="grams" inputmode="decimal" value="" placeholder="z. B. 350"></label>
      <div class="calc-box" id="calc"></div>
      <button class="btn full" id="save">Eintragen</button>
      <button class="btn quiet full" id="back">Zurück</button>
    </div>`;
  const g = pane.querySelector('#grams');
  const upd = () => {
    const v = scale(per, parseNum(g.value) || 0);
    pane.querySelector('#calc').innerHTML = `
      <div><div class="num">${fmt0(v.kcal)}</div><div class="tiny muted">kcal</div></div>
      <div><div class="num">${fmt(v.protein_g)}</div><div class="tiny muted">Eiweiß</div></div>
      <div><div class="num">${fmt(v.carbs_g)}</div><div class="tiny muted">KH</div></div>
      <div><div class="num">${fmt(v.fiber_g)}</div><div class="tiny muted">Ballast.</div></div>`;
  };
  g.oninput = upd;
  upd();
  g.focus();
  pane.querySelector('#back').onclick = () => show('rezept');
  pane.querySelector('#save').onclick = async (ev) => {
    const grams = parseNum(g.value);
    if (!grams) { toast('Bitte eine Menge eingeben'); return; }
    ev.target.disabled = true;
    try {
      await addEntry({ day: ctx.day, meal: ctx.meal, recipe_id: recipe.id, grams, ...scale(per, grams) });
      toast(`${recipe.name} eingetragen`);
      show('suche');
    } catch (e) { toast(errMsg(e)); ev.target.disabled = false; }
  };
}

// Schätz-Eintrag, z. B. auswärts essen
function mountEstimate(pane) {
  pane.innerHTML = `
    <form class="stack" id="ef">
      <label>Was hast du gegessen?<input name="name" required placeholder="z. B. Schnitzel mit Pommes und Mayo"></label>
      <button class="btn quiet full" type="button" id="copy">Frage für KI kopieren</button>
      <p class="muted tiny" style="margin:0">Kopiert eine fertige Frage. In Gemini oder Claude einfügen und die drei Zahlen hier eintragen.</p>
      <div class="fields2">
        <label>Kalorien (kcal)<input name="kcal" inputmode="decimal" required></label>
        <label>Eiweiß (g)<input name="protein_g" inputmode="decimal"></label>
        <label>Kohlenhydrate (g)<input name="carbs_g" inputmode="decimal"></label>
        <label>Ballaststoffe (g)<input name="fiber_g" inputmode="decimal"></label>
      </div>
      <button class="btn full">Als Schätzung eintragen</button>
    </form>`;
  const form = pane.querySelector('#ef');
  pane.querySelector('#copy').onclick = async () => {
    const what = form.name.value.trim() || '[Mahlzeit]';
    const text = `Schätze bitte realistisch die Nährwerte für folgende Mahlzeit (eine normale Restaurant- bzw. Haushaltsportion): ${what}. Antworte nur in einer Zeile in diesem Format: kcal / Eiweiß g / Kohlenhydrate g / Ballaststoffe g`;
    try { await navigator.clipboard.writeText(text); toast('Frage kopiert'); } catch (e) { toast('Kopieren ging nicht'); }
  };
  form.onsubmit = async (ev) => {
    ev.preventDefault();
    const f = new FormData(form);
    try {
      await addEntry({
        day: ctx.day, meal: ctx.meal, is_estimate: true, estimate_name: f.get('name').trim(),
        kcal: Math.round(parseNum(f.get('kcal')) || 0), protein_g: parseNum(f.get('protein_g')) || 0,
        carbs_g: parseNum(f.get('carbs_g')) || 0, fiber_g: parseNum(f.get('fiber_g')) || 0
      });
      toast('Schätzung eingetragen');
      location.hash = ctx.back();
    } catch (e) { toast(errMsg(e)); }
  };
}
