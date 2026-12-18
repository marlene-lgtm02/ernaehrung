// Lebensmittel finden: eigene Liste, Open Food Facts, Barcode, neu anlegen
import { esc, fmt, fmt0, errMsg, dot, parseNum, NICKEL } from '../ui.js';
import { searchOwnFoods, foodUsage, foodByBarcode, ensureFood } from '../store.js';
import * as off from '../off.js';
import { searchBasics } from '../basics.js';

let reader = null;
let controls = null;

export function stopScanner() {
  try { controls?.stop(); } catch (e) { /* schon gestoppt */ }
  controls = null;
}

const unit = (f) => (/wasser|kaffee|tee|milch|drink|espresso/i.test(f.name) ? 'ml' : 'g');

function foodRow(f, i) {
  return `<button class="list-item" data-i="${i}">
    <span class="name" style="display:flex;gap:8px;align-items:center">${dot(f.nickel)}<span><span style="font-weight:600">${esc(f.name)}</span>${f.brand ? `<br><span class="muted small">${esc(f.brand)}</span>` : ''}</span></span>
    ${f.lastGrams
      ? `<span class="small muted" style="text-align:right;white-space:nowrap"><span class="num" style="color:var(--ink)">${fmt0(f.lastGrams)}</span> ${unit(f)}<br>${fmt0(f.kcal * f.lastGrams / 100)} kcal</span>`
      : `<span class="small muted" style="text-align:right;white-space:nowrap"><span class="num" style="color:var(--ink)">${fmt0(f.kcal)}</span> kcal<br>pro 100 ${unit(f)}</span>`}
  </button>`;
}

function bindRows(el, list, onPick) {
  el.querySelectorAll('[data-i]').forEach((b) => { b.onclick = () => onPick(list[Number(b.dataset.i)]); });
}

// Suche
export async function mountSearch(el, onPick) {
  el.innerHTML = `
    <form class="row" id="sForm" style="gap:8px"><input id="sIn" type="search" placeholder="Lebensmittel suchen" autocomplete="off" enterkeyhint="search"><button class="btn">Suchen</button></form>
    <div id="sRes" style="margin-top:8px"><p class="empty">Lade zuletzt genutzte …</p></div>`;
  const res = el.querySelector('#sRes');
  let usage = { count: new Map(), recent: [], frequent: [] };
  const showLists = (which) => {
    const list = which === 'haeufig' ? usage.frequent : usage.recent;
    res.innerHTML = `
      <div class="tabs" style="margin-top:8px"><button class="tab ${which === 'zuletzt' ? 'on' : ''}" data-l="zuletzt">Zuletzt</button><button class="tab ${which === 'haeufig' ? 'on' : ''}" data-l="haeufig">Häufig</button></div>
      ${list.length ? list.map(foodRow).join('') : `<p class="empty">${which === 'haeufig' ? 'Erscheint, sobald du Lebensmittel mehrmals eingetragen hast.' : 'Noch nichts eingetragen. Suche nach einem Lebensmittel oder scanne einen Barcode.'}</p>`}`;
    res.querySelectorAll('[data-l]').forEach((b) => { b.onclick = () => showLists(b.dataset.l); });
    bindRows(res, list, onPick);
  };
  try {
    usage = await foodUsage();
    showLists(usage.frequent.length >= 5 ? 'haeufig' : 'zuletzt');
  } catch (e) { res.innerHTML = `<p class="err">${esc(errMsg(e))}</p>`; }

  el.querySelector('#sForm').onsubmit = async (ev) => {
    ev.preventDefault();
    const term = el.querySelector('#sIn').value.trim();
    if (term.length < 2) return;
    res.innerHTML = '<p class="empty">Suche …</p>';
    let own = [];
    try { own = await searchOwnFoods(term); } catch (e) { /* weiter mit Datenbank */ }
    // Schon genutzte Lebensmittel zuerst, die häufigsten ganz oben
    own.sort((a, b) => (usage.count.get(b.id) || 0) - (usage.count.get(a.id) || 0));
    own = own.map((f) => ({ ...f, lastGrams: usage.lastGrams?.get(f.id) }));
    const ownNames = new Set(own.map((f) => f.name + '|' + (f.brand || '')));
    const basics = searchBasics(term).filter((b) => !ownNames.has(b.name + '|' + b.brand));
    const render = (offList, offMsg) => {
      const known = new Set(own.map((f) => f.barcode).filter(Boolean));
      const fresh = (offList || []).filter((f) => !known.has(f.barcode));
      const all = [...own, ...basics, ...fresh];
      const n0 = own.length, n1 = n0 + basics.length;
      res.innerHTML = `
        ${own.length ? `<h2 style="margin-top:12px">Deine Lebensmittel (schon genutzt zuerst)</h2>${own.map((f, i) => foodRow(f, i)).join('')}` : ''}
        ${basics.length ? `<h2 style="margin-top:16px">Grundlebensmittel</h2>${basics.map((f, i) => foodRow(f, n0 + i)).join('')}` : ''}
        <h2 style="margin-top:16px">Produkte</h2>
        ${offMsg ? `<p class="empty">${esc(offMsg)}</p>` : fresh.length ? fresh.map((f, i) => foodRow(f, n1 + i)).join('') : '<p class="empty">Nichts gefunden. Du kannst es unter „Neu“ selbst anlegen.</p>'}`;
      bindRows(res, all, onPick);
    };
    render(null, 'Suche in der Lebensmittel-Datenbank …');
    try { render(await off.search(term)); } catch (e) { render([], errMsg(e)); }
  };
}

// Barcode
export async function mountBarcode(el, onPick, onUnknown) {
  el.innerHTML = `
    <div class="scanner"><video id="vid" playsinline muted></video></div>
    <p class="muted small" id="bcMsg">Kamera wird gestartet …</p>
    <form class="row" id="bcForm" style="gap:8px"><input id="bcIn" type="text" inputmode="numeric" placeholder="Barcode von Hand eingeben"><button class="btn">OK</button></form>`;
  const msg = el.querySelector('#bcMsg');
  const lookup = async (code) => {
    stopScanner();
    msg.textContent = `Barcode ${code} wird gesucht …`;
    try {
      const own = await foodByBarcode(code);
      if (own) return onPick(own);
      const f = await off.byBarcode(code);
      if (f) return onPick(f);
      msg.textContent = 'Dieses Produkt ist nicht in der Datenbank.';
      onUnknown(code);
    } catch (e) { msg.textContent = errMsg(e); }
  };
  el.querySelector('#bcForm').onsubmit = (ev) => { ev.preventDefault(); const c = el.querySelector('#bcIn').value.replace(/\D/g, ''); if (c) lookup(c); };
  try {
    if (!reader) {
      const { BrowserMultiFormatReader } = await import('https://cdn.jsdelivr.net/npm/@zxing/browser@0.1.5/+esm');
      reader = new BrowserMultiFormatReader();
    }
    controls = await reader.decodeFromVideoDevice(undefined, el.querySelector('#vid'), (result) => {
      if (result) lookup(result.getText());
    });
    msg.textContent = 'Barcode in den Rahmen halten.';
  } catch (e) {
    msg.textContent = 'Kamera nicht verfügbar. Du kannst den Barcode unten eintippen.';
  }
}

// Neues Lebensmittel (Werte pro 100 g)
export function mountNewFood(el, onSaved, preset = {}) {
  const v = (k) => esc(preset[k] ?? '');
  el.innerHTML = `
    <form class="stack" id="nf">
      <label>Name<input name="name" required value="${v('name')}"></label>
      <label>Marke (optional)<input name="brand" value="${v('brand')}"></label>
      <p class="muted small" style="margin:0">Nährwerte pro 100 g, wie auf der Packung</p>
      <div class="fields2">
        <label>Kalorien (kcal)<input name="kcal" inputmode="decimal" required value="${v('kcal')}"></label>
        <label>Eiweiß (g)<input name="protein_g" inputmode="decimal" value="${v('protein_g')}"></label>
        <label>Kohlenhydrate (g)<input name="carbs_g" inputmode="decimal" value="${v('carbs_g')}"></label>
        <label>Fett (g)<input name="fat_g" inputmode="decimal" value="${v('fat_g')}"></label>
        <label>Ballaststoffe (g)<input name="fiber_g" inputmode="decimal" value="${v('fiber_g')}"></label>
        <label>Nickel-Ampel<select name="nickel"><option value="">Unbekannt</option>${Object.entries(NICKEL).map(([k, l]) => `<option value="${k}">${l}</option>`).join('')}</select></label>
      </div>
      <label>Barcode (optional)<input name="barcode" inputmode="numeric" value="${v('barcode')}"></label>
      <p class="err" id="nfErr" hidden></p>
      <button class="btn full">Lebensmittel speichern</button>
    </form>`;
  el.querySelector('#nf').onsubmit = async (ev) => {
    ev.preventDefault();
    const f = new FormData(ev.target);
    const food = {
      name: f.get('name').trim(), brand: f.get('brand').trim() || null, source: 'eigen',
      kcal: parseNum(f.get('kcal')) ?? 0, protein_g: parseNum(f.get('protein_g')) ?? 0, carbs_g: parseNum(f.get('carbs_g')) ?? 0,
      fat_g: parseNum(f.get('fat_g')) ?? 0, fiber_g: parseNum(f.get('fiber_g')) ?? 0,
      nickel: f.get('nickel') || null, barcode: f.get('barcode').replace(/\D/g, '') || null
    };
    try { onSaved(await ensureFood(food)); } catch (e) { const er = el.querySelector('#nfErr'); er.textContent = errMsg(e); er.hidden = false; }
  };
}

export function per100Line(f) {
  return `${fmt0(f.kcal)} kcal · ${fmt(f.protein_g)} g Eiweiß · ${fmt(f.carbs_g)} g KH · ${fmt(f.fiber_g)} g Ballaststoffe pro 100 g`;
}
