// Eigene Rezepte: Zutaten in Gramm, Gesamtgewicht nach dem Kochen
import { app, esc, fmt, fmt0, toast, errMsg, params, parseNum, dot } from '../ui.js';
import { recipes, recipeFull, saveRecipe, deleteRecipe, ensureFood } from '../store.js';
import { recipePer100, worstNickel } from '../calc.js';
import { mountSearch, mountBarcode, mountNewFood, stopScanner } from './foodpicker.js';

export async function renderRecipes() {
  const list = await recipes();
  app().innerHTML = `
    <div class="head"><div><div class="muted small">Eigene Gerichte</div><h1>Rezepte</h1></div><a class="plus" href="#/rezept" aria-label="Neues Rezept">+</a></div>
    <div class="card">
      ${list.length ? list.map((r) => `<a class="list-item" style="text-decoration:none" href="#/rezept?id=${r.id}"><span style="font-weight:600">${esc(r.name)}</span><span class="muted small">${r.cooked_weight_g ? fmt0(r.cooked_weight_g) + ' g' : ''}</span></a>`).join('')
        : '<p class="empty">Noch keine Rezepte. Tippe auf +, um eins anzulegen.</p>'}
    </div>`;
}

let state = null;

export async function renderRecipeEdit() {
  const id = params().id;
  state = { id: null, name: '', cooked_weight_g: null, note: '', ingredients: [] };
  if (id) {
    const { recipe, ingredients } = await recipeFull(id);
    state = { ...recipe, ingredients };
  }
  draw();
}

function draw() {
  const per = recipePer100(state.ingredients, state.cooked_weight_g);
  const nickel = worstNickel(state.ingredients.map((i) => i.food.nickel));
  const raw = state.ingredients.reduce((a, i) => a + (Number(i.grams) || 0), 0);
  app().innerHTML = `
    <div class="head"><div><div class="muted small">${state.id ? 'Rezept bearbeiten' : 'Neues Rezept'}</div><h1>Rezept</h1></div><a class="btn quiet" href="#/rezepte">Abbrechen</a></div>
    <div class="card stack">
      <label>Name<input id="rName" value="${esc(state.name)}" placeholder="z. B. Hähnchen-Reis-Pfanne"></label>
    </div>
    <div class="card">
      <h2>Zutaten</h2>
      ${state.ingredients.length ? state.ingredients.map((ing, i) => `
        <div class="row" style="padding:8px 0;border-top:${i ? '1px solid var(--soft)' : 'none'}">
          <span style="display:flex;gap:8px;align-items:center;flex:1;min-width:0">${dot(ing.food.nickel)}<span style="overflow:hidden;text-overflow:ellipsis">${esc(ing.food.name)}</span></span>
          <input data-g="${i}" inputmode="decimal" value="${fmt(ing.grams)}" aria-label="Gramm ${esc(ing.food.name)}" style="width:84px;min-height:44px;padding:8px;text-align:right">
          <span class="small muted">g</span>
          <button class="iconbtn" data-rm="${i}" aria-label="${esc(ing.food.name)} entfernen" style="background:var(--soft)">×</button>
        </div>`).join('') : '<p class="empty">Noch keine Zutaten.</p>'}
      <button class="btn quiet full" id="addIng" style="margin-top:10px">Zutat hinzufügen</button>
    </div>
    <div class="card stack">
      <label>Gesamtgewicht nach dem Kochen (g)<input id="cooked" inputmode="decimal" value="${state.cooked_weight_g ? fmt(state.cooked_weight_g) : ''}" placeholder="Summe der Zutaten: ${fmt0(raw)} g"></label>
      <p class="muted tiny" style="margin:0">Topf ohne Deckel abwiegen und Leergewicht abziehen. Leer lassen, wenn sich das Gewicht nicht ändert.</p>
      <div class="calc-box">
        <div><div class="num">${fmt0(per.kcal)}</div><div class="tiny muted">kcal</div></div>
        <div><div class="num">${fmt(per.protein_g)}</div><div class="tiny muted">Eiweiß</div></div>
        <div><div class="num">${fmt(per.carbs_g)}</div><div class="tiny muted">KH</div></div>
        <div><div class="num">${fmt(per.fiber_g)}</div><div class="tiny muted">Ballast.</div></div>
      </div>
      <p class="muted tiny" style="margin:0">pro 100 g fertiges Gericht${nickel ? ` · Nickel-Ampel nach kritischster Zutat: ${dot(nickel)}` : ''}</p>
    </div>
    <button class="btn full" id="save" style="margin-top:12px">Rezept speichern</button>
    ${state.id ? '<button class="btn danger full" id="del" style="margin-top:12px">Rezept löschen</button>' : ''}
    <div id="picker"></div>`;

  const keep = () => {
    state.name = document.getElementById('rName').value;
    state.cooked_weight_g = parseNum(document.getElementById('cooked').value);
    app().querySelectorAll('[data-g]').forEach((inp) => { state.ingredients[Number(inp.dataset.g)].grams = parseNum(inp.value) || 0; });
  };
  app().querySelectorAll('[data-g]').forEach((inp) => { inp.onchange = () => { keep(); draw(); }; });
  document.getElementById('cooked').onchange = () => { keep(); draw(); };
  app().querySelectorAll('[data-rm]').forEach((b) => { b.onclick = () => { keep(); state.ingredients.splice(Number(b.dataset.rm), 1); draw(); }; });
  document.getElementById('addIng').onclick = () => { keep(); openPicker(); };
  document.getElementById('save').onclick = async (ev) => {
    keep();
    if (!state.name.trim()) { toast('Bitte einen Namen eingeben'); return; }
    ev.target.disabled = true;
    try {
      await saveRecipe(state, state.ingredients);
      toast('Rezept gespeichert');
      location.hash = '#/rezepte';
    } catch (e) { toast(errMsg(e)); ev.target.disabled = false; }
  };
  const del = document.getElementById('del');
  if (del) del.onclick = async () => {
    if (!confirm(`Rezept „${state.name}“ löschen?`)) return;
    try { await deleteRecipe(state.id); toast('Gelöscht'); location.hash = '#/rezepte'; } catch (e) { toast(errMsg(e)); }
  };
}

function openPicker() {
  const box = document.getElementById('picker');
  box.innerHTML = `
    <div class="card" id="pickCard">
      <div class="row"><h2 style="margin:0">Zutat wählen</h2><button class="btn quiet" id="pClose">Schließen</button></div>
      <div class="tabs" style="margin:8px 0"><button class="tab on" data-p="suche">Suchen</button><button class="tab" data-p="barcode">Barcode</button><button class="tab" data-p="neu">Neu</button></div>
      <div id="pPane"></div>
    </div>`;
  box.scrollIntoView({ behavior: 'smooth' });
  const pane = document.getElementById('pPane');
  const onPick = async (food) => {
    stopScanner();
    pane.innerHTML = `<div class="stack"><div style="font-weight:600">${esc(food.name)}</div>
      <label>Gramm im Rezept<input id="ig" inputmode="decimal" placeholder="z. B. 250"></label>
      <button class="btn full" id="iAdd">Hinzufügen</button></div>`;
    pane.querySelector('#ig').focus();
    pane.querySelector('#iAdd').onclick = async () => {
      const grams = parseNum(pane.querySelector('#ig').value);
      if (!grams) { toast('Bitte Gramm eingeben'); return; }
      try {
        const saved = await ensureFood(food);
        state.ingredients.push({ food: saved, grams });
        draw();
      } catch (e) { toast(errMsg(e)); }
    };
  };
  const tab = (t, preset) => {
    stopScanner();
    box.querySelectorAll('[data-p]').forEach((b) => b.classList.toggle('on', b.dataset.p === t));
    if (t === 'suche') mountSearch(pane, onPick);
    if (t === 'barcode') mountBarcode(pane, onPick, (code) => tab('neu', { barcode: code }));
    if (t === 'neu') mountNewFood(pane, onPick, preset);
  };
  box.querySelectorAll('[data-p]').forEach((b) => { b.onclick = () => tab(b.dataset.p); });
  document.getElementById('pClose').onclick = () => { stopScanner(); box.innerHTML = ''; };
  tab('suche');
}
