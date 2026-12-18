// Training: Einheiten, Sätze, Pläne und Statistiken je Übung
import { app, esc, fmt, fmt0, toast, errMsg, params, isoDay, longDate, parseNum } from '../ui.js';
import {
  exercises, addExercise, updateExercise, deleteExercise, plans, savePlan, deletePlan, workouts, createWorkout, getWorkout,
  updateWorkout, deleteWorkout, setsForWorkout, allSets, addSet, updateSet, deleteSet
} from '../store.js';

const oneRM = (w, r) => (w && r ? w * (1 + r / 30) : 0);
const missingTables = (e) => /exercises|workouts|workout_sets|plans|schema cache|does not exist/i.test(e?.message || '');
const missingMsg = '<div class="head"><h1>Training</h1></div><div class="card"><p>Für das Training fehlen noch die Tabellen in der Datenbank. Bitte die Datei <b>05_training.sql</b> einmal im Supabase SQL Editor ausführen.</p></div>';

// Foto verkleinern (max. 480 px, JPEG) und als Data-URL zurückgeben
function shrinkPhoto(file) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const k = Math.min(1, 480 / Math.max(img.width, img.height));
      const c = document.createElement('canvas');
      c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(img.src);
      resolve(c.toDataURL('image/jpeg', 0.72));
    };
    img.onerror = () => reject(new Error('Bild konnte nicht gelesen werden'));
    img.src = URL.createObjectURL(file);
  });
}
const photoMissing = (e) => /photo/i.test(e?.message || '') && /column|schema/i.test(e?.message || '');

function setsLine(sets) {
  if (!sets.length) return '';
  const same = sets.every((s) => s.reps === sets[0].reps && Number(s.weight_kg) === Number(sets[0].weight_kg));
  if (same) return `${sets.length} × ${sets[0].reps ?? '–'} · ${fmt(sets[0].weight_kg)} kg`;
  return sets.map((s) => `${s.reps ?? '–'}×${fmt(s.weight_kg)}`).join(', ') + ' kg';
}

// ---------- Übersicht: Geräte direkt eintragen ----------
let tState = { day: null, plan: '', open: null };

// Einheiten je Übung: [{ day, sets, max }], nach Datum sortiert
function sessionsOf(sets, exId) {
  const by = {};
  for (const s of sets) if (s.exercise_id === exId) (by[s.workouts?.day || ''] ||= []).push(s);
  return Object.keys(by).sort().map((d) => ({ day: d, sets: by[d], max: Math.max(0, ...by[d].map((s) => Number(s.weight_kg) || 0)) }));
}

function progressHint(sess) {
  if (sess.length < 2) return '';
  const a = sess[sess.length - 2].max, b = sess[sess.length - 1].max;
  if (b > a) return `<span style="color:var(--protein);font-weight:600">+${fmt(b - a)} kg</span>`;
  if (b < a) return `<span class="muted">${fmt(b - a)} kg</span>`;
  let n = 1;
  for (let i = sess.length - 2; i >= 0 && sess[i].max === b; i--) n++;
  return n >= 3 ? `<span style="color:var(--carbs);font-weight:600">${n}× gleich, steigern?</span>` : '<span class="muted">gleich</span>';
}

export async function renderTraining() {
  let ws, exs, ps, sets;
  try { [ws, exs, ps, sets] = await Promise.all([workouts(200), exercises(), plans(), allSets()]); }
  catch (e) { if (missingTables(e)) { app().innerHTML = missingMsg; return; } throw e; }
  if (!tState.day) tState.day = isoDay();
  const day = tState.day;
  const weekAgo = isoDay(new Date(Date.now() - 6 * 86400000));
  const monthAgo = isoDay(new Date(Date.now() - 29 * 86400000));
  const daysSet = (from) => new Set(ws.filter((w) => w.day >= from).map((w) => w.day)).size;
  const plan = ps.find((p) => p.id === tState.plan);
  if (tState.plan && !plan) tState.plan = '';

  // Reihenfolge: Planübungen zuerst (nur als Orientierung), danach zuletzt benutzte, dann Rest
  const lastUsed = {};
  for (const s of sets) { const d = s.workouts?.day || ''; if (!lastUsed[s.exercise_id] || d > lastUsed[s.exercise_id]) lastUsed[s.exercise_id] = d; }
  const rest = exs.filter((x) => !plan?.exerciseIds.includes(x.id))
    .sort((a, b) => (lastUsed[b.id] || '').localeCompare(lastUsed[a.id] || '') || a.name.localeCompare(b.name));
  const ordered = [...(plan?.exerciseIds || []).map((id) => exs.find((x) => x.id === id)).filter(Boolean), ...rest];
  const byWorkout = {};
  for (const s of sets) (byWorkout[s.workout_id] ||= []).push(s);

  const row = (x) => {
    const sess = sessionsOf(sets, x.id);
    const todays = sess.find((s) => s.day === day);
    const prev = [...sess].reverse().find((s) => s.day !== day);
    const inPlan = plan?.exerciseIds.includes(x.id);
    return `<div data-row="${x.id}" style="border-top:1px solid var(--soft);padding:10px 0">
      <button class="list-item" data-open="${x.id}" style="border:none;padding:0;min-height:44px">
        ${x.photo ? `<img src="${x.photo}" alt="" style="width:48px;height:48px;object-fit:cover;border-radius:10px;flex:none">` : ''}
        <span style="flex:1"><span style="font-weight:600">${esc(x.name)}</span>${inPlan ? ' <span class="tiny muted">Plan</span>' : ''}<br>
          <span class="small muted">${prev ? `zuletzt ${esc(setsLine(prev.sets))} · ${prev.day.slice(8,10)}.${prev.day.slice(5,7)}.` : 'noch nichts eingetragen'}</span></span>
        <span class="small" style="text-align:right;white-space:nowrap">${spark(sess)}${todays ? `<span style="color:var(--protein);font-weight:600">${esc(setsLine(todays.sets))}</span>` : progressHint(sess)}</span>
      </button>
      ${tState.open === x.id ? entryForm(x, prev, todays) : ''}
    </div>`;
  };

  app().innerHTML = `
    <div class="head"><div><div class="muted small">Gym</div><h1>Training</h1></div></div>
    <div class="grid2">
      <div class="card"><div class="tiny muted" style="font-weight:600">Letzte 7 Tage</div><div class="num" style="font-size:28px">${daysSet(weekAgo)}</div><div class="small muted">Trainingstage</div></div>
      <div class="card"><div class="tiny muted" style="font-weight:600">Letzte 30 Tage</div><div class="num" style="font-size:28px">${daysSet(monthAgo)}</div><div class="small muted">Trainingstage</div></div>
    </div>
    <div class="card stack">
      <div class="row"><h2 style="margin:0">Gewichte eintragen</h2></div>
      <label>Trainingstag<input type="date" id="tDay" value="${esc(day)}"></label>
      ${ps.length ? `<div class="tabs" role="group" aria-label="Plan als Orientierung">
        <button class="tab ${tState.plan ? '' : 'on'}" data-plan="">Alle Geräte</button>
        ${ps.map((p) => `<button class="tab ${tState.plan === p.id ? 'on' : ''}" data-plan="${p.id}">${esc(p.name)}</button>`).join('')}
      </div>` : ''}
      <div>${ordered.length ? ordered.map(row).join('') : '<p class="empty">Noch keine Geräte. Lege unten dein erstes an.</p>'}</div>
      <form class="row" id="newEx" style="gap:8px"><input id="newExName" placeholder="Neues Gerät, z. B. Beinpresse"><button class="btn">Neu</button></form>
    </div>
    <div class="card"><h2>Trainingstage</h2>
      ${ws.length ? ws.slice(0, 15).map((w) => {
        const s = byWorkout[w.id] || [];
        const n = new Set(s.map((x) => x.exercise_id)).size;
        const vol = s.reduce((a, x) => a + (Number(x.weight_kg) || 0) * (x.reps || 0), 0);
        return `<a class="list-item" style="text-decoration:none" href="#/workout?id=${w.id}"><span><span style="font-weight:600">${esc(longDate(w.day))}</span><br><span class="small muted">${n} ${n === 1 ? 'Gerät' : 'Geräte'} · bearbeiten</span></span><span class="small muted" style="text-align:right"><span class="num" style="color:var(--ink)">${fmt0(vol)}</span> kg<br>bewegt</span></a>`;
      }).join('') : '<p class="empty">Noch kein Training eingetragen.</p>'}
    </div>
    <div class="card"><h2>Pläne als Orientierung</h2>
      <p class="small muted" style="margin-top:0">Ein Plan sortiert nur die Geräte oben vor. Du kannst trotzdem jedes Gerät eintragen.</p>
      ${ps.map((p) => `<a class="list-item" style="text-decoration:none" href="#/plan?id=${p.id}"><span style="font-weight:600">${esc(p.name)}</span><span class="small muted">${p.exerciseIds.length} Geräte</span></a>`).join('')}
      <a class="btn quiet full" href="#/plan" style="margin-top:10px">Neuen Plan anlegen</a>
    </div>`;

  document.getElementById('tDay').onchange = (ev) => { tState.day = ev.target.value || isoDay(); tState.open = null; renderTraining(); };
  app().querySelectorAll('[data-plan]').forEach((b) => { b.onclick = () => { tState.plan = b.dataset.plan; renderTraining(); }; });
  app().querySelectorAll('[data-open]').forEach((b) => {
    b.onclick = () => { tState.open = tState.open === b.dataset.open ? null : b.dataset.open; renderTraining(); };
  });
  document.getElementById('newEx').onsubmit = async (ev) => {
    ev.preventDefault();
    const name = document.getElementById('newExName').value.trim();
    if (!name) return;
    const same = exs.find((x) => x.name.toLowerCase() === name.toLowerCase());
    try { const x = same || await addExercise(name); tState.open = x.id; renderTraining(); } catch (e) { toast(errMsg(e)); }
  };
  app().querySelectorAll('#entryForm [data-delset]').forEach((b) => {
    b.onclick = async () => {
      if (!confirm('Diesen Satz löschen?')) return;
      try { await deleteSet(b.dataset.delset); toast('Gelöscht'); renderTraining(); } catch (e) { toast(errMsg(e)); }
    };
  });
  const f = document.getElementById('entryForm');
  if (f) {
    f.querySelector('#eKg').focus({ preventScroll: true });
    f.onsubmit = async (ev) => {
      ev.preventDefault();
      const kg = parseNum(f.querySelector('#eKg').value);
      const reps = parseNum(f.querySelector('#eReps').value);
      const n = Math.max(1, Math.min(10, Math.round(parseNum(f.querySelector('#eSets').value) || 1)));
      if (kg == null) { toast('Bitte das Gewicht eingeben'); return; }
      const btn = f.querySelector('button'); btn.disabled = true;
      try {
        let w = ws.find((x) => x.day === day);
        if (!w) w = await createWorkout({ day, plan_id: tState.plan || null });
        const pos = sets.filter((s) => s.workout_id === w.id && s.exercise_id === tState.open).length;
        for (let i = 0; i < n; i++) await addSet({ workout_id: w.id, exercise_id: tState.open, position: pos + i, reps: reps == null ? null : Math.round(reps), weight_kg: kg });
        tState.open = null;
        toast('Eingetragen');
        renderTraining();
      } catch (e) { toast(errMsg(e)); btn.disabled = false; }
    };
  }
}

function entryForm(x, prev, todays) {
  const t = (todays?.sets || prev?.sets || []);
  const last = t[t.length - 1] || {};
  const nSets = todays ? 1 : (prev?.sets.length || 3);
  return `<form id="entryForm" class="stack" style="margin-top:10px;background:var(--soft);border-radius:14px;padding:12px">
    <div class="row" style="gap:8px">
      <label style="flex:1.2">kg<input id="eKg" inputmode="decimal" value="${last.weight_kg != null ? fmt(last.weight_kg) : ''}"></label>
      <label style="flex:1">Wdh.<input id="eReps" inputmode="numeric" value="${last.reps ?? ''}"></label>
      <label style="flex:1">Sätze<input id="eSets" inputmode="numeric" value="${nSets}"></label>
    </div>
    ${todays ? `<div><p class="small muted" style="margin:0 0 4px">Schon eingetragen, neue Sätze kommen dazu:</p>
      ${todays.sets.map((s, i) => `<div class="row" style="gap:8px;padding:2px 0"><span class="small muted" style="width:52px">Satz ${i + 1}</span><span class="small" style="flex:1">${s.reps ?? '–'} × ${fmt(s.weight_kg)} kg</span><button type="button" class="iconbtn" data-delset="${s.id}" aria-label="Satz löschen" style="background:var(--card)">×</button></div>`).join('')}</div>` : ''}
    <div class="row" style="gap:8px"><button class="btn" style="flex:1">Speichern</button><a class="btn quiet" href="#/uebung?id=${x.id}">Verlauf</a></div>
  </form>`;
}

// Auswahl einer Übung: vorhandene antippen oder neuen Namen eingeben
function exercisePicker(el, exs, exclude, onPick) {
  const list = exs.filter((x) => !exclude.includes(x.id));
  el.innerHTML = `
    <div class="card stack">
      <div class="row"><h2 style="margin:0">Übung hinzufügen</h2><button class="btn quiet" id="pkClose">Schließen</button></div>
      <form class="row" id="pkNew" style="gap:8px"><input id="pkName" placeholder="Neues Gerät, z. B. Beinpresse"><button class="btn">Neu</button></form>
      <div>${list.map((x, i) => `<button class="list-item" data-pk="${i}"><span style="font-weight:600">${esc(x.name)}</span><span class="small muted">wählen</span></button>`).join('')}</div>
    </div>`;
  el.scrollIntoView({ behavior: 'smooth' });
  el.querySelector('#pkClose').onclick = () => { el.innerHTML = ''; };
  el.querySelectorAll('[data-pk]').forEach((b) => { b.onclick = () => onPick(list[Number(b.dataset.pk)]); });
  el.querySelector('#pkNew').onsubmit = async (ev) => {
    ev.preventDefault();
    const name = el.querySelector('#pkName').value.trim();
    if (!name) return;
    const same = exs.find((x) => x.name.toLowerCase() === name.toLowerCase());
    try { onPick(same || await addExercise(name)); } catch (e) { toast(errMsg(e)); }
  };
}

// ---------- Eine Einheit ----------
let wState = null;

export async function renderWorkout() {
  const id = params().id;
  let w, sets, exs, ps, history;
  try { [w, sets, exs, ps, history] = await Promise.all([getWorkout(id), setsForWorkout(id), exercises(), plans(), allSets()]); }
  catch (e) { if (missingTables(e)) { app().innerHTML = missingMsg; return; } throw e; }
  const plan = ps.find((p) => p.id === w.plan_id);
  const order = [...(plan?.exerciseIds || [])];
  for (const s of sets) if (!order.includes(s.exercise_id)) order.push(s.exercise_id);
  if (wState?.id === id) for (const x of wState.extra) if (!order.includes(x)) order.push(x);
  wState = { id, extra: wState?.id === id ? wState.extra : [] };
  drawWorkout(w, sets, exs, order, history);
}

function lastTime(history, exerciseId, workoutId, day) {
  const prev = history.filter((s) => s.exercise_id === exerciseId && s.workout_id !== workoutId && (s.workouts?.day || '') <= day)
    .sort((a, b) => (a.workouts?.day || '').localeCompare(b.workouts?.day || ''));
  if (!prev.length) return null;
  const lastW = prev[prev.length - 1].workout_id;
  return prev.filter((s) => s.workout_id === lastW);
}

function drawWorkout(w, sets, exs, order, history) {
  const name = (id) => exs.find((x) => x.id === id)?.name || 'Übung';
  app().innerHTML = `
    <div class="head"><div><div class="muted small">${esc(w.plans?.name || 'Freies Training')}</div><h1>Training</h1></div><a class="btn quiet" href="#/training">Fertig</a></div>
    <div class="card"><label>Datum<input type="date" id="wDay" value="${esc(w.day)}"></label></div>
    ${order.map((exId) => {
      const own = sets.filter((s) => s.exercise_id === exId);
      const last = lastTime(history, exId, w.id, w.day);
      return `<div class="card stack" data-ex="${exId}">
        <div class="row"><a href="#/uebung?id=${exId}" style="font-weight:600;font-size:17px;text-decoration:none">${esc(name(exId))}</a></div>
        ${last ? `<div class="small muted" style="margin-top:-6px">Letztes Mal: ${esc(setsLine(last))}</div>` : ''}
        ${own.map((s, i) => `<div class="row" style="gap:8px">
          <span class="small muted" style="width:44px">Satz ${i + 1}</span>
          <label style="flex:1;font-weight:500;font-size:12px;gap:2px">Wdh.<input data-set="${s.id}" data-f="reps" inputmode="numeric" value="${s.reps ?? ''}" style="min-height:44px;padding:8px"></label>
          <label style="flex:1;font-weight:500;font-size:12px;gap:2px">kg<input data-set="${s.id}" data-f="weight_kg" inputmode="decimal" value="${s.weight_kg != null ? fmt(s.weight_kg) : ''}" style="min-height:44px;padding:8px"></label>
          <button class="iconbtn" data-delset="${s.id}" aria-label="Satz ${i + 1} löschen" style="background:var(--soft);align-self:flex-end">×</button>
        </div>`).join('')}
        <button class="btn quiet full" data-addset="${exId}">Satz hinzufügen</button>
      </div>`;
    }).join('')}
    <button class="btn ghost full" id="addEx" style="margin-top:12px">Übung hinzufügen</button>
    <div id="picker"></div>
    <div class="card"><label>Notiz<textarea id="wNote" rows="2" placeholder="z. B. wenig geschlafen, Rücken gut">${esc(w.note || '')}</textarea></label></div>
    <button class="btn danger full" id="wDel" style="margin-top:12px">Einheit löschen</button>`;

  const reload = () => renderWorkout();
  document.getElementById('wDay').onchange = async (ev) => { try { await updateWorkout(w.id, { day: ev.target.value }); } catch (e) { toast(errMsg(e)); } };
  document.getElementById('wNote').onchange = async (ev) => { try { await updateWorkout(w.id, { note: ev.target.value || null }); toast('Gespeichert'); } catch (e) { toast(errMsg(e)); } };
  app().querySelectorAll('[data-set]').forEach((inp) => {
    inp.onchange = async () => {
      const v = parseNum(inp.value);
      const values = { [inp.dataset.f]: inp.dataset.f === 'reps' ? (v == null ? null : Math.round(v)) : v };
      try { await updateSet(inp.dataset.set, values); const s = sets.find((x) => x.id === inp.dataset.set); Object.assign(s, values); } catch (e) { toast(errMsg(e)); }
    };
  });
  app().querySelectorAll('[data-delset]').forEach((b) => { b.onclick = async () => { try { await deleteSet(b.dataset.delset); reload(); } catch (e) { toast(errMsg(e)); } }; });
  app().querySelectorAll('[data-addset]').forEach((b) => {
    b.onclick = async () => {
      const exId = b.dataset.addset;
      const own = sets.filter((s) => s.exercise_id === exId);
      const last = lastTime(history, exId, w.id, w.day) || [];
      const tmpl = own[own.length - 1] || last[own.length] || last[last.length - 1] || {};
      try {
        await addSet({ workout_id: w.id, exercise_id: exId, position: own.length, reps: tmpl.reps ?? null, weight_kg: tmpl.weight_kg ?? null });
        reload();
      } catch (e) { toast(errMsg(e)); }
    };
  });
  document.getElementById('addEx').onclick = () => {
    exercisePicker(document.getElementById('picker'), exs, order, (x) => { wState.extra.push(x.id); reload(); });
  };
  document.getElementById('wDel').onclick = async () => {
    if (!confirm('Diese Trainingseinheit mit allen Sätzen löschen?')) return;
    try { await deleteWorkout(w.id); location.hash = '#/training'; } catch (e) { toast(errMsg(e)); }
  };
}

// ---------- Statistik je Übung ----------
const shortDay = (d) => `${d.slice(8, 10)}.${d.slice(5, 7)}.`;
function lineChart(points, label) {
  if (!points.length) return '<p class="empty">Noch keine Werte.</p>';
  const W = 340, H = 180, P = 30;
  const vs = points.map((p) => p.v);
  const min = Math.floor(Math.min(...vs) - 2), max = Math.ceil(Math.max(...vs) + 2);
  const t0 = new Date(points[0].day).getTime(), t1 = new Date(points[points.length - 1].day).getTime();
  const x = (d) => (t1 === t0 ? (P + W - 8) / 2 : P + (new Date(d).getTime() - t0) / (t1 - t0) * (W - P - 8));
  const y = (v) => 8 + (max - v) / Math.max(1, max - min) * (H - 34);
  const path = points.map((p, i) => `${i ? 'L' : 'M'}${x(p.day).toFixed(1)},${y(p.v).toFixed(1)}`).join(' ');
  const lastP = points[points.length - 1];
  return `<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(label)}">
    <text x="0" y="${y(max) + 4}" font-size="10" fill="var(--muted)">${max}</text>
    <text x="0" y="${y(min) + 4}" font-size="10" fill="var(--muted)">${min}</text>
    <text x="${P}" y="${H - 4}" font-size="10" fill="var(--muted)">${shortDay(points[0].day)}</text>
    ${points.length > 1 ? `<text x="${W - 8}" y="${H - 4}" font-size="10" fill="var(--muted)" text-anchor="end">${shortDay(lastP.day)}</text>` : ''}
    <path d="${path}" fill="none" stroke="var(--ink)" stroke-width="2.5" stroke-linejoin="round"></path>
    ${points.map((p) => `<circle cx="${x(p.day).toFixed(1)}" cy="${y(p.v).toFixed(1)}" r="3.5" fill="var(--protein)"></circle>`).join('')}
    <text x="${Math.min(W - 8, x(lastP.day) + 6)}" y="${y(lastP.v) - 8}" font-size="11" font-weight="700" fill="var(--ink)" text-anchor="${points.length > 1 ? 'end' : 'middle'}">${fmt(lastP.v)} kg</text>
  </svg>${points.length < 2 ? '<p class="muted tiny" style="margin:6px 0 0">Ab der zweiten Einheit wird daraus eine Kurve.</p>' : ''}`;
}

// kleine Verlaufskurve für die Geräteliste
function spark(sess) {
  if (sess.length < 2) return '';
  const pts = sess.slice(-8), W = 64, H = 22;
  const vs = pts.map((s) => s.max), min = Math.min(...vs), max = Math.max(...vs);
  const xy = pts.map((s, i) => `${(i / (pts.length - 1) * (W - 4) + 2).toFixed(1)},${(max === min ? H / 2 : 2 + (max - s.max) / (max - min) * (H - 4)).toFixed(1)}`);
  return `<svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" aria-hidden="true" style="display:block;margin-left:auto"><polyline points="${xy.join(' ')}" fill="none" stroke="var(--protein)" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"></polyline></svg>`;
}

export async function renderExercise() {
  const id = params().id;
  let exs, sets;
  try { [exs, sets] = await Promise.all([exercises(), allSets()]); }
  catch (e) { if (missingTables(e)) { app().innerHTML = missingMsg; return; } throw e; }
  const ex = exs.find((x) => x.id === id);
  if (!ex) { location.hash = '#/training'; return; }
  const mine = sets.filter((s) => s.exercise_id === id);
  const byDay = {};
  for (const s of mine) (byDay[s.workouts?.day || ''] ||= []).push(s);
  const days = Object.keys(byDay).sort();
  const maxPts = days.map((d) => ({ day: d, v: Math.max(0, ...byDay[d].map((s) => Number(s.weight_kg) || 0)) }));
  const best = mine.reduce((a, s) => Math.max(a, Number(s.weight_kg) || 0), 0);
  const bestRM = mine.reduce((a, s) => Math.max(a, oneRM(Number(s.weight_kg), s.reps)), 0);
  const first = maxPts[0]?.v, lastV = maxPts[maxPts.length - 1]?.v;

  app().innerHTML = `
    <div class="head"><div><div class="muted small">Übung</div><h1>${esc(ex.name)}</h1></div><a class="btn quiet" href="#/training">Zurück</a></div>
    <div class="grid2">
      <div class="card"><div class="tiny muted" style="font-weight:600">Höchstgewicht</div><div class="num" style="font-size:28px">${best ? fmt(best) : '–'}<span style="font-size:14px"> kg</span></div></div>
      <div class="card"><div class="tiny muted" style="font-weight:600">Geschätztes 1RM</div><div class="num" style="font-size:28px">${bestRM ? fmt(Math.round(bestRM * 2) / 2) : '–'}<span style="font-size:14px"> kg</span></div></div>
    </div>
    <div class="card"><h2>Höchstes Gewicht je Einheit</h2>${lineChart(maxPts, 'Verlauf Höchstgewicht')}
      ${first != null && lastV != null && days.length > 1 ? `<p class="small" style="margin:8px 0 0;color:var(--protein);font-weight:600">${lastV - first >= 0 ? '+' : ''}${fmt(lastV - first)} kg seit ${esc(longDate(days[0]))}</p>` : ''}
      <p class="muted tiny" style="margin:6px 0 0">1RM = geschätztes Gewicht für eine einzige Wiederholung (Formel nach Epley).</p></div>
    <div class="card"><h2>Einheiten</h2>
      <p class="small muted" style="margin-top:0">Falsch eingetragen? Mit × löschst du einen einzelnen Satz.</p>
      ${days.length ? [...days].reverse().map((d) => `<div style="padding:8px 0;border-top:1px solid var(--soft)">
        <div class="small" style="font-weight:600;margin-bottom:4px">${esc(longDate(d))}</div>
        ${byDay[d].map((s, i) => `<div class="row" style="gap:8px;padding:2px 0"><span class="small muted" style="width:52px">Satz ${i + 1}</span><span class="small" style="flex:1">${s.reps ?? '–'} × ${fmt(s.weight_kg)} kg</span><button class="iconbtn" data-delset="${s.id}" aria-label="Satz löschen" style="background:var(--soft)">×</button></div>`).join('')}
      </div>`).join('') : '<p class="empty">Noch keine Sätze eingetragen.</p>'}
    </div>
    <div class="card stack">
      ${ex.photo ? `<img src="${ex.photo}" alt="Foto ${esc(ex.name)}" style="width:100%;border-radius:14px;display:block">` : '<p class="empty" style="margin:0">Noch kein Foto vom Gerät.</p>'}
      <label class="btn quiet full" style="flex-direction:row;justify-content:center">${ex.photo ? 'Foto ersetzen' : 'Foto hinzufügen'}<input type="file" id="exPhoto" accept="image/*" hidden></label>
      ${ex.photo ? '<button class="btn ghost full" id="exPhotoDel">Foto entfernen</button>' : ''}
    </div>
    <form class="card stack" id="exForm">
      <label>Name<input id="exName" value="${esc(ex.name)}"></label>
      <label>Notiz (z. B. Sitzeinstellung)<input id="exNote" value="${esc(ex.note || '')}"></label>
      <button class="btn full">Speichern</button>
    </form>
    <button class="btn danger full" id="exDel" style="margin-top:12px">Gerät löschen</button>`;
  app().querySelectorAll('[data-delset]').forEach((b) => {
    b.onclick = async () => {
      if (!confirm('Diesen Satz löschen?')) return;
      try { await deleteSet(b.dataset.delset); toast('Gelöscht'); renderExercise(); } catch (e) { toast(errMsg(e)); }
    };
  });
  document.getElementById('exDel').onclick = async () => {
    if (!confirm(`„${ex.name}“ mit allen eingetragenen Sätzen löschen?`)) return;
    try { await deleteExercise(id); toast('Gelöscht'); location.hash = '#/training'; } catch (e) { toast(errMsg(e)); }
  };
  const savePhoto = async (photo) => {
    try { await updateExercise(id, { photo }); toast(photo ? 'Foto gespeichert' : 'Foto entfernt'); renderExercise(); }
    catch (e) { toast(photoMissing(e) ? 'Bitte zuerst 06_geraetebilder.sql in Supabase ausführen' : errMsg(e)); }
  };
  document.getElementById('exPhoto').onchange = async (ev) => {
    const file = ev.target.files?.[0];
    if (!file) return;
    try { await savePhoto(await shrinkPhoto(file)); } catch (e) { toast(errMsg(e)); }
  };
  const pd = document.getElementById('exPhotoDel');
  if (pd) pd.onclick = () => { if (confirm('Foto entfernen?')) savePhoto(null); };
  document.getElementById('exForm').onsubmit = async (ev) => {
    ev.preventDefault();
    try { await updateExercise(id, { name: document.getElementById('exName').value.trim() || ex.name, note: document.getElementById('exNote').value || null }); toast('Gespeichert'); renderExercise(); }
    catch (e) { toast(errMsg(e)); }
  };
}

// ---------- Plan bearbeiten ----------
let pState = null;

export async function renderPlan() {
  const id = params().id;
  let exs, ps;
  try { [exs, ps] = await Promise.all([exercises(), plans()]); }
  catch (e) { if (missingTables(e)) { app().innerHTML = missingMsg; return; } throw e; }
  const plan = ps.find((p) => p.id === id);
  if (!pState || pState.key !== (id || 'neu')) pState = { key: id || 'neu', id: plan?.id || null, name: plan?.name || '', ids: [...(plan?.exerciseIds || [])] };
  drawPlan(exs);
}

function drawPlan(exs) {
  const name = (id) => exs.find((x) => x.id === id)?.name || 'Übung';
  app().innerHTML = `
    <div class="head"><div><div class="muted small">${pState.id ? 'Plan bearbeiten' : 'Neuer Plan'}</div><h1>Plan</h1></div><a class="btn quiet" href="#/training" id="pCancel">Abbrechen</a></div>
    <div class="card"><label>Name<input id="pName" value="${esc(pState.name)}" placeholder="z. B. Tag A, Oberkörper"></label></div>
    <div class="card"><h2>Übungen in dieser Reihenfolge</h2>
      ${pState.ids.length ? pState.ids.map((id, i) => `<div class="row" style="padding:6px 0;border-top:${i ? '1px solid var(--soft)' : 'none'}">
        <span style="font-weight:600;flex:1">${esc(name(id))}</span>
        <button class="iconbtn" data-up="${i}" aria-label="Nach oben" style="background:var(--soft)" ${i ? '' : 'disabled'}>↑</button>
        <button class="iconbtn" data-rm="${i}" aria-label="Entfernen" style="background:var(--soft)">×</button>
      </div>`).join('') : '<p class="empty">Noch keine Übungen.</p>'}
      <button class="btn quiet full" id="pAdd" style="margin-top:10px">Übung hinzufügen</button>
    </div>
    <div id="picker"></div>
    <button class="btn full" id="pSave" style="margin-top:12px">Plan speichern</button>
    ${pState.id ? '<button class="btn danger full" id="pDel" style="margin-top:12px">Plan löschen</button>' : ''}`;
  const keep = () => { pState.name = document.getElementById('pName').value; };
  app().querySelectorAll('[data-up]').forEach((b) => { b.onclick = () => { keep(); const i = Number(b.dataset.up); [pState.ids[i - 1], pState.ids[i]] = [pState.ids[i], pState.ids[i - 1]]; drawPlan(exs); }; });
  app().querySelectorAll('[data-rm]').forEach((b) => { b.onclick = () => { keep(); pState.ids.splice(Number(b.dataset.rm), 1); drawPlan(exs); }; });
  document.getElementById('pAdd').onclick = () => {
    keep();
    exercisePicker(document.getElementById('picker'), exs, pState.ids, (x) => { if (!exs.find((e) => e.id === x.id)) exs.push(x); pState.ids.push(x.id); drawPlan(exs); });
  };
  document.getElementById('pCancel').onclick = () => { pState = null; };
  document.getElementById('pSave').onclick = async () => {
    keep();
    if (!pState.name.trim()) { toast('Bitte einen Namen eingeben'); return; }
    try { await savePlan({ id: pState.id, name: pState.name.trim() }, pState.ids); pState = null; toast('Plan gespeichert'); location.hash = '#/training'; }
    catch (e) { toast(errMsg(e)); }
  };
  const del = document.getElementById('pDel');
  if (del) del.onclick = async () => {
    if (!confirm('Plan löschen? Eingetragene Trainings bleiben erhalten.')) return;
    try { await deletePlan(pState.id); pState = null; location.hash = '#/training'; } catch (e) { toast(errMsg(e)); }
  };
}
