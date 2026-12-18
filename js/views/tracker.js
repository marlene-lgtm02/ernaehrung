// Tracker: Energie, Wasser, Haut, Zyklus, Verdauung
import { app, esc, toast, errMsg, params, isoDay, addDays, dayLabel, longDate } from '../ui.js';
import { dailyLog, saveDailyLog, skinEntries, addSkinEntry, deleteSkinEntry, periodDays, setPeriodDay, cycleSignals } from '../store.js';
import { phaseFor, MUCUS, SIGNS } from '../cycle.js';

const WATER = [['<1.5', 'unter 1,5 l'], ['1.5-2', '1,5–2 l'], ['2-2.5', '2–2,5 l'], ['2.5-3', '2,5–3 l'], ['>3', 'über 3 l']];
const PARTS = ['Hände', 'Arme', 'Beine', 'Gesicht', 'Hals', 'Rumpf', 'Kopfhaut'];
const SLOTS = ['0-3', '3-6', '6-9', '9-12', '12-15', '15-18', '18-21', '21-24'];
const DIGEST = ['sehr fest', 'fest', 'ideal', 'weich', 'sehr weich'];
const FEEL = ['Wohlfühlen', 'Blähbauch', 'Bauchweh'];
const slotLabel = (s) => s.replace('-', '–') + ' Uhr';

let skinDraft = { strength: null, parts: [], slot: null };

export async function renderTracker() {
  const day = params().day || isoDay();
  let log, skin, periods, signals;
  try {
    [log, skin, periods, signals] = await Promise.all([dailyLog(day), skinEntries(day), periodDays(), cycleSignals(addDays(day, -70))]);
  } catch (e) {
    if (/daily_logs|skin_entries|period_days|schema cache|does not exist/i.test(e.message || '')) {
      app().innerHTML = `<div class="head"><h1>Tracker</h1></div><div class="card"><p>Für die Tracker fehlen noch die Tabellen in der Datenbank. Bitte die Datei <b>02_tracker.sql</b> einmal im Supabase SQL Editor ausführen.</p></div>`;
      return;
    }
    throw e;
  }
  log = log || {};
  const phase = phaseFor(day, periods, signals);
  const isPeriod = periods.includes(day);

  const chips = (list, cur, attr, label = (x) => x) => list.map((x) => `<button class="tab ${cur === x || (Array.isArray(cur) && cur.includes(x)) ? 'on' : ''}" ${attr}="${esc(x)}" aria-pressed="${cur === x || (Array.isArray(cur) && cur.includes(x))}">${esc(label(x))}</button>`).join('');
  const scale5 = (cur, attr) => `<div style="display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:8px">${[1, 2, 3, 4, 5].map((n) => `<button class="tab num ${cur === n ? 'on' : ''}" ${attr}="${n}" aria-pressed="${cur === n}" style="font-size:20px;min-height:52px;border-radius:14px">${n}</button>`).join('')}</div>`;

  app().innerHTML = `
    <div class="head">
      <div><div class="muted small">${esc(longDate(day))}</div><h1>Tracker</h1></div>
      <div class="datebar">
        <a class="iconbtn" style="display:inline-flex;align-items:center;justify-content:center;text-decoration:none" href="#/tracker?day=${addDays(day, -1)}" aria-label="Vorheriger Tag">‹</a>
        <a class="iconbtn" style="display:inline-flex;align-items:center;justify-content:center;text-decoration:none" href="#/tracker?day=${addDays(day, 1)}" aria-label="Nächster Tag">›</a>
      </div>
    </div>

    <div class="card stack">
      <h2 style="margin:0">Energielevel</h2>
      ${scale5(log.energy, 'data-energy')}
      <div class="row tiny muted"><span>erschöpft</span><span>voller Energie</span></div>
    </div>

    <div class="card stack">
      <h2 style="margin:0">Wasser (grob, am Abend)</h2>
      <div style="display:flex;flex-wrap:wrap;gap:8px">${WATER.map(([v, l]) => `<button class="tab ${log.water === v ? 'on' : ''}" data-water="${v}" aria-pressed="${log.water === v}">${l}</button>`).join('')}</div>
    </div>

    <div class="card stack">
      <h2 style="margin:0">Juckreiz und Haut</h2>
      ${skin.map((s) => `<div class="row" style="border-top:1px solid var(--soft);padding-top:8px"><span class="small"><b>Stärke ${s.strength}</b>${s.time_slot ? ' · ' + esc(slotLabel(s.time_slot)) : ''}${s.body_parts?.length ? '<br>' + esc(s.body_parts.join(', ')) : ''}${s.note ? '<br><span class="muted">' + esc(s.note) + '</span>' : ''}</span><button class="iconbtn" data-skindel="${s.id}" aria-label="Eintrag löschen" style="background:var(--soft)">×</button></div>`).join('')}
      <div style="font-weight:600;font-size:14px">Stärke</div>
      ${scale5(skinDraft.strength, 'data-strength')}
      <div style="font-weight:600;font-size:14px">Körperstelle</div>
      <div style="display:flex;flex-wrap:wrap;gap:8px">${chips(PARTS, skinDraft.parts, 'data-part')}</div>
      <div style="font-weight:600;font-size:14px">Wann</div>
      <div style="display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:8px">${chips(SLOTS, skinDraft.slot, 'data-slot', (s) => s.replace('-', '–'))}</div>
      <label>Notiz<input id="skinNote" placeholder="z. B. neues Waschmittel, viel geschwitzt"></label>
      <button class="btn full" id="skinSave">Haut-Eintrag speichern</button>
    </div>

    <div class="card stack">
      <h2 style="margin:0">Zyklus</h2>
      ${phase ? `<div class="num" style="font-size:24px">${esc(phase.name)}</div>
        <div class="small muted">Zyklustag ${phase.cycleDay} von etwa ${phase.length}${phase.late ? ' · Periode später als im Schnitt' : phase.nextIn > 0 ? ` · nächste Periode in etwa ${phase.nextIn} Tagen` : ''}</div>
        <div class="tiny muted">Bestimmt nach: ${esc(phase.basis)}</div>
        <div style="background:var(--soft);border-radius:14px;padding:12px" class="stack">
          <div class="small" style="line-height:1.45"><b>Normal in dieser Phase:</b> ${esc(phase.normal)}</div>
          <div class="small" style="line-height:1.45"><b>Achte auf:</b> ${esc(phase.watch)}</div>
        </div>`
        : '<p class="small muted" style="margin:0">Trag den ersten Tag deiner Periode ein, dann bestimmt die App die Phase.</p>'}
      <button class="btn ${isPeriod ? '' : 'ghost'} full" id="period" aria-pressed="${isPeriod}">${isPeriod ? 'Periode an diesem Tag (antippen zum Entfernen)' : 'Periode an diesem Tag eintragen'}</button>
      <p class="tiny muted" style="margin:0">Periodentage kommen automatisch aus Apple Health.</p>
      <div style="font-weight:600;font-size:14px;margin-top:4px">Zervixschleim <span class="muted" style="font-weight:400">(optional)</span></div>
      <div style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px">${MUCUS.map(([v, l, d]) => `<button class="tab ${log.mucus === v ? 'on' : ''}" data-mucus="${v}" aria-pressed="${log.mucus === v}" style="height:auto;min-height:56px;padding:8px 12px;border-radius:14px;white-space:normal;text-align:left;line-height:1.25"><b>${l}</b><br><span style="font-size:12px;opacity:.75">${d}</span></button>`).join('')}</div>
      <div style="font-weight:600;font-size:14px;margin-top:4px">Körpersignale heute</div>
      <div style="display:flex;flex-wrap:wrap;gap:8px">${chips(SIGNS, log.cycle_signs || [], 'data-sign')}</div>
      <p class="tiny muted" style="margin:0">Je mehr Tage du einträgst, desto besser erkennt die App deine Phase, auch bei unregelmäßigem Zyklus.</p>
    </div>

    <details class="card" ${log.digestion ? 'open' : ''}>
      <summary style="cursor:pointer;min-height:24px;font-size:12px;color:var(--muted);font-weight:600;text-transform:uppercase;letter-spacing:0.06em">Verdauung</summary>
      <div class="stack" style="margin-top:12px">
        <div style="display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:8px">${DIGEST.map((l, i) => `<button class="tab ${log.digestion === i + 1 ? 'on' : ''}" data-dig="${i + 1}" aria-label="${l}" aria-pressed="${log.digestion === i + 1}" style="min-height:52px;border-radius:14px;padding:0;display:flex;align-items:center;justify-content:center"><span style="display:block;background:currentColor;width:${[10, 18, 26, 24, 28][i]}px;height:${[10, 12, 10, 16, 20][i]}px;border-radius:${['50%', '6px', '5px', '10px', '40% 60% 50% 50%'][i]}"></span></button>`).join('')}</div>
        <div class="row tiny muted"><span>fest</span><span>ideal</span><span>weich</span></div>
        <div style="display:flex;flex-wrap:wrap;gap:8px">${chips(FEEL, log.digestion_feel || [], 'data-feel')}</div>
      </div>
    </details>`;

  const save = async (values) => {
    try { await saveDailyLog(day, values); renderTracker(); }
    catch (e) { toast(/mucus|cycle_signs/.test(e?.message || '') ? 'Bitte zuerst 08_zyklus_signale.sql in Supabase ausführen' : errMsg(e)); }
  };
  app().querySelectorAll('[data-mucus]').forEach((b) => { b.onclick = () => save({ mucus: b.dataset.mucus === log.mucus ? null : b.dataset.mucus }); });
  app().querySelectorAll('[data-sign]').forEach((b) => {
    b.onclick = () => {
      const cur = log.cycle_signs || [];
      const v = b.dataset.sign;
      save({ cycle_signs: cur.includes(v) ? cur.filter((x) => x !== v) : [...cur, v] });
    };
  });
  app().querySelectorAll('[data-energy]').forEach((b) => { b.onclick = () => save({ energy: Number(b.dataset.energy) === log.energy ? null : Number(b.dataset.energy) }); });
  app().querySelectorAll('[data-water]').forEach((b) => { b.onclick = () => save({ water: b.dataset.water === log.water ? null : b.dataset.water }); });
  app().querySelectorAll('[data-dig]').forEach((b) => { b.onclick = () => save({ digestion: Number(b.dataset.dig) === log.digestion ? null : Number(b.dataset.dig) }); });
  app().querySelectorAll('[data-feel]').forEach((b) => {
    b.onclick = () => {
      const cur = log.digestion_feel || [];
      const f = b.dataset.feel;
      save({ digestion_feel: cur.includes(f) ? cur.filter((x) => x !== f) : [...cur, f] });
    };
  });

  // Haut-Entwurf wird erst mit „speichern“ geschrieben
  const keepNote = () => { skinDraft.note = document.getElementById('skinNote').value; };
  app().querySelectorAll('[data-strength]').forEach((b) => { b.onclick = () => { keepNote(); skinDraft.strength = Number(b.dataset.strength); renderTracker(); }; });
  app().querySelectorAll('[data-part]').forEach((b) => {
    b.onclick = () => { keepNote(); const p = b.dataset.part; skinDraft.parts = skinDraft.parts.includes(p) ? skinDraft.parts.filter((x) => x !== p) : [...skinDraft.parts, p]; renderTracker(); };
  });
  app().querySelectorAll('[data-slot]').forEach((b) => { b.onclick = () => { keepNote(); skinDraft.slot = skinDraft.slot === b.dataset.slot ? null : b.dataset.slot; renderTracker(); }; });
  document.getElementById('skinNote').value = skinDraft.note || '';
  document.getElementById('skinSave').onclick = async () => {
    keepNote();
    if (!skinDraft.strength) { toast('Bitte eine Stärke wählen'); return; }
    try {
      await addSkinEntry({ day, strength: skinDraft.strength, body_parts: skinDraft.parts, time_slot: skinDraft.slot, note: skinDraft.note || null });
      skinDraft = { strength: null, parts: [], slot: null };
      toast('Haut-Eintrag gespeichert');
      renderTracker();
    } catch (e) { toast(errMsg(e)); }
  };
  app().querySelectorAll('[data-skindel]').forEach((b) => {
    b.onclick = async () => { if (!confirm('Diesen Eintrag löschen?')) return; try { await deleteSkinEntry(b.dataset.skindel); renderTracker(); } catch (e) { toast(errMsg(e)); } };
  });
  document.getElementById('period').onclick = async () => {
    try { await setPeriodDay(day, !isPeriod); renderTracker(); } catch (e) { toast(errMsg(e)); }
  };
}
