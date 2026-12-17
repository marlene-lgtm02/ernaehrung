import { db } from '../supabase.js';
import { app, esc, fmt0, fmt, toast, errMsg, params, isoDay, parseNum } from '../ui.js';
import { getProfile, saveProfile, latestWeight, saveWeight } from '../store.js';
import { goals } from '../calc.js';

const ACTIVITY = [
  { v: 1.2, label: 'Sitze viel' },
  { v: 1.375, label: 'Leicht aktiv' },
  { v: 1.55, label: 'Mäßig aktiv' },
  { v: 1.725, label: 'Sehr aktiv' }
];

export async function renderProfile() {
  const isNew = params().neu === '1';
  const [p0, w] = await Promise.all([getProfile(), latestWeight()]);
  const p = p0 || { sex: '', loss_per_week_kg: 0.5, phase: 'abnehmen', activity_factor: 1.2, protein_g_per_kg: 1.8, carb_share: 0.6, fiber_goal_g: 30, step_goal: 8000, diet_type: 'klassisch' };
  const { data: { session } } = await db.auth.getSession();

  const opt = (val, cur, label) => `<option value="${esc(val)}" ${String(val) === String(cur) ? 'selected' : ''}>${esc(label)}</option>`;
  app().innerHTML = `
    <div class="head"><div><div class="muted small">${isNew ? 'Willkommen' : esc(session?.user?.email || '')}</div><h1>Profil</h1></div></div>
    ${isNew ? '<div class="card"><p style="margin:0">Trag einmal deine Grundwerte ein. Daraus berechnet die App deine Ziele für Kalorien, Eiweiß und Kohlenhydrate.</p></div>' : ''}
    <form id="pf" class="stack">
      <div class="card stack">
        <h2>Grundwerte</h2>
        <div class="fields2">
          <label>Geschlecht<select name="sex" required>${opt('', p.sex, 'Bitte wählen')}${opt('w', p.sex, 'weiblich')}${opt('m', p.sex, 'männlich')}</select></label>
          <label>Geburtsdatum<input type="date" name="birth_date" value="${esc(p.birth_date || '')}" required></label>
          <label>Größe (cm)<input type="text" inputmode="decimal" step="0.5" name="height_cm" value="${esc(p.height_cm ?? '')}" required></label>
          <label>Aktuelles Gewicht (kg)<input type="text" inputmode="decimal" step="0.1" name="current_weight" value="${esc(w?.weight_kg ?? p.start_weight_kg ?? '')}" required></label>
          <label>Startgewicht (kg)<input type="text" inputmode="decimal" step="0.1" name="start_weight_kg" value="${esc(p.start_weight_kg ?? '')}"></label>
          <label>Zielgewicht (kg)<input type="text" inputmode="decimal" step="0.1" name="goal_weight_kg" value="${esc(p.goal_weight_kg ?? '')}"></label>
        </div>
        <label>Aktivität im Alltag<select name="activity_factor">${ACTIVITY.map((a) => opt(a.v, p.activity_factor, a.label)).join('')}</select></label>
        <p class="muted tiny" style="margin:0">Schritte und Sport kommen später getrennt dazu, deshalb hier nur den Alltag angeben.</p>
        <label>Ernährungsform<select name="diet_type">${['klassisch', 'pescetarisch', 'vegetarisch', 'vegan'].map((d) => opt(d, p.diet_type, d[0].toUpperCase() + d.slice(1))).join('')}</select></label>
      </div>
      <div class="card stack">
        <h2>Ziel</h2>
        <div class="fields2">
          <label>Phase<select name="phase">${opt('abnehmen', p.phase, 'Abnehmen')}${opt('halten', p.phase, 'Gewicht halten')}</select></label>
          <label>Abnahme pro Woche (kg)<input type="text" inputmode="decimal" name="loss_per_week_kg" value="${esc(p.loss_per_week_kg != null ? fmt(p.loss_per_week_kg) : '0,5')}"></label>
          <label>Eiweiß (g pro kg)<input type="text" inputmode="decimal" step="0.1" min="0.8" max="3" name="protein_g_per_kg" value="${esc(p.protein_g_per_kg ?? 1.8)}"></label>
          <label>Ballaststoffe (g)<input type="text" inputmode="numeric" name="fiber_goal_g" value="${esc(p.fiber_goal_g ?? 30)}"></label>
          <label>Schrittziel<input type="text" inputmode="numeric" step="500" name="step_goal" value="${esc(p.step_goal ?? 8000)}"></label>
        </div>
        <label>Rest-Kalorien: Anteil Kohlenhydrate <span class="muted small" id="shareLbl"></span><input type="range" name="carb_share" min="0.2" max="0.8" step="0.05" value="${esc(p.carb_share ?? 0.6)}"></label>
      </div>
      <div class="card stack" id="goalBox"></div>
      <p class="err" id="pErr" hidden></p>
      <button class="btn full" type="submit">Speichern</button>
    </form>
    ${isNew ? '' : `<div class="card stack">
      <h2 style="margin:0">Apple Health Sync</h2>
      <p class="small muted" style="margin:0">Diesen Schlüssel trägst du im Kurzbefehl ein. Er erlaubt nur, Schritte und Kalorien für heute zu übertragen.</p>
      ${p.sync_key ? `<input id="syncKey" readonly value="${esc(p.sync_key)}" style="font-family:monospace;font-size:14px"><button class="btn quiet full" id="copyKey" type="button">Schlüssel kopieren</button>` : ''}
      <button class="btn ${p.sync_key ? 'ghost' : ''} full" id="newKey" type="button">${p.sync_key ? 'Neuen Schlüssel erzeugen' : 'Schlüssel erzeugen'}</button>
    </div>
    <button class="btn ghost full" id="logout" style="margin-top:12px">Abmelden</button>`}`;

  const form = document.getElementById('pf');
  const read = () => {
    const f = new FormData(form);
    const num = (k) => parseNum(f.get(k));
    return {
      sex: f.get('sex') || null,
      birth_date: f.get('birth_date') || null,
      height_cm: num('height_cm'),
      start_weight_kg: num('start_weight_kg') ?? num('current_weight'),
      goal_weight_kg: num('goal_weight_kg'),
      activity_factor: num('activity_factor'),
      diet_type: f.get('diet_type'),
      phase: f.get('phase'),
      loss_per_week_kg: num('loss_per_week_kg'),
      protein_g_per_kg: num('protein_g_per_kg'),
      fiber_goal_g: num('fiber_goal_g'),
      step_goal: num('step_goal'),
      carb_share: num('carb_share'),
      _current: num('current_weight')
    };
  };
  const update = () => {
    const v = read();
    document.getElementById('shareLbl').textContent = `${Math.round(v.carb_share * 100)} % KH, ${Math.round((1 - v.carb_share) * 100)} % Fett`;
    const g = goals(v, v._current);
    document.getElementById('goalBox').innerHTML = g ? `
      <h2>Deine Ziele</h2>
      <div class="row"><span>Kalorien pro Tag</span><span class="num" style="font-size:24px">${fmt0(g.kcal)}</span></div>
      <div class="row"><span>Eiweiß</span><span class="num">${g.protein} g</span></div>
      <div class="row"><span>Kohlenhydrate</span><span class="num">${g.carbs} g</span></div>
      <div class="row"><span>Fett</span><span class="num">${g.fat} g</span></div>
      <p class="muted tiny" style="margin:0">Grundumsatz ${fmt0(g.bmr)} kcal × Aktivität = ${fmt0(g.tdee)} kcal${g.deficit ? `, minus ${fmt0(g.deficit)} kcal Defizit` : ''}.${g.floored ? ' Auf 1.200 kcal angehoben, weniger empfiehlt die App nicht.' : ''} Verbrannte Kalorien aus Sport kommen am Tag dazu.</p>`
      : '<p class="muted small" style="margin:0">Sobald Geschlecht, Geburtsdatum, Größe und Gewicht da sind, erscheinen hier deine Ziele.</p>';
  };
  form.oninput = update;
  update();

  form.onsubmit = async (ev) => {
    ev.preventDefault();
    const v = read();
    const current = v._current;
    delete v._current;
    const err = document.getElementById('pErr');
    err.hidden = true;
    try {
      await saveProfile(v);
      if (current && Number(current) !== Number(w?.weight_kg)) await saveWeight(isoDay(), current);
      toast('Gespeichert');
      if (isNew) location.hash = '#/heute';
    } catch (e) {
      err.textContent = errMsg(e);
      err.hidden = false;
    }
  };
  const nk = document.getElementById('newKey');
  if (nk) nk.onclick = async () => {
    if (p.sync_key && !confirm('Neuen Schlüssel erzeugen? Der alte funktioniert dann nicht mehr, du musst ihn im Kurzbefehl ersetzen.')) return;
    const bytes = crypto.getRandomValues(new Uint8Array(18));
    const key = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
    try { await saveProfile({ sync_key: key }); toast('Schlüssel erzeugt'); renderProfile(); }
    catch (e) { toast(/sync_key/.test(e.message || '') ? 'Bitte zuerst 03_health_sync.sql in Supabase ausführen.' : errMsg(e)); }
  };
  const ck = document.getElementById('copyKey');
  if (ck) ck.onclick = async () => {
    try { await navigator.clipboard.writeText(p.sync_key); toast('Schlüssel kopiert'); }
    catch (e) { const i = document.getElementById('syncKey'); i.select(); toast('Bitte markieren und kopieren'); }
  };
  const lo = document.getElementById('logout');
  if (lo) lo.onclick = () => db.auth.signOut();
}
