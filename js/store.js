// Alle Datenbank-Zugriffe an einem Ort
import { db, q } from './supabase.js';
import { goals } from './calc.js';

export async function userId() {
  const { data } = await db.auth.getSession();
  return data.session?.user?.id || null;
}

// Profil
export async function getProfile() {
  return q(db.from('profiles').select('*').maybeSingle());
}
export async function saveProfile(values) {
  const user_id = await userId();
  return q(db.from('profiles').upsert({ ...values, user_id, updated_at: new Date().toISOString() }).select().single());
}

// Gewicht
export async function latestWeight() {
  const rows = await q(db.from('weights').select('day, weight_kg').order('day', { ascending: false }).limit(1));
  return rows[0] || null;
}
export async function weights(limit = 400) {
  const rows = await q(db.from('weights').select('id, day, weight_kg').order('day', { ascending: false }).limit(limit));
  return rows.reverse().map((r) => ({ ...r, weight_kg: Number(r.weight_kg) }));
}
export async function saveWeight(day, weight_kg) {
  const user_id = await userId();
  return q(db.from('weights').upsert({ user_id, day, weight_kg }, { onConflict: 'user_id,day' }));
}
export async function deleteWeight(id) {
  return q(db.from('weights').delete().eq('id', id));
}

// Ziele für heute (Profil + aktuelles Gewicht)
export async function currentGoals() {
  const [profile, w] = await Promise.all([getProfile(), latestWeight()]);
  return { profile, weight: w, goals: profile ? goals(profile, w?.weight_kg) : null };
}

// Tagebuch
export async function entriesForDay(day) {
  return q(db.from('entries').select('*, foods(name, nickel), recipes(name)').eq('day', day).order('created_at'));
}
export async function addEntry(entry) {
  clearUsage();
  return q(db.from('entries').insert(entry).select().single());
}
export async function updateEntry(id, values) {
  clearUsage();
  return q(db.from('entries').update(values).eq('id', id));
}
export async function deleteEntry(id) {
  return q(db.from('entries').delete().eq('id', id));
}
export async function activityForDay(day) {
  return q(db.from('activity_days').select('*').eq('day', day).maybeSingle());
}

// Lebensmittel
export async function searchOwnFoods(term) {
  const t = term.replace(/[%_,()]/g, ' ').trim();
  return q(db.from('foods').select('*').or(`name.ilike.%${t}%,brand.ilike.%${t}%`).order('name').limit(30));
}
export async function foodByBarcode(code) {
  const rows = await q(db.from('foods').select('*').eq('barcode', code).limit(1));
  return rows[0] || null;
}
export async function getFood(id) {
  return q(db.from('foods').select('*').eq('id', id).single());
}
// Speichert ein Lebensmittel; bei bekanntem Barcode wird das vorhandene genommen.
export async function ensureFood(input) {
  if (input.id) return input;
  const { _tags, ...food } = input;
  // Grundlebensmittel nur einmal speichern
  if (_tags !== undefined) {
    const rows = await q(db.from('foods').select('*').eq('name', food.name).eq('brand', food.brand).limit(1));
    if (rows[0]) return rows[0];
  }
  if (food.barcode) {
    const existing = await foodByBarcode(food.barcode);
    if (existing) return existing;
  }
  return q(db.from('foods').insert(food).select().single());
}
export async function updateFood(id, values) {
  return q(db.from('foods').update(values).eq('id', id).select().single());
}
// Häufig und zuletzt genutzte Lebensmittel aus den letzten Einträgen.
// Liefert außerdem die Nutzungszahl je Lebensmittel, damit Suchtreffer danach sortiert werden.
let usageCache = null;
export async function foodUsage() {
  if (usageCache) return usageCache;
  const rows = await q(db.from('entries').select('food_id, grams, created_at, foods(*)').not('food_id', 'is', null).order('created_at', { ascending: false }).limit(1000));
  const count = new Map();
  const lastGrams = new Map();
  const byId = new Map();
  const recent = [];
  for (const r of rows) {
    if (!r.foods) continue;
    count.set(r.food_id, (count.get(r.food_id) || 0) + 1);
    if (!byId.has(r.food_id)) {
      if (r.grams) lastGrams.set(r.food_id, Number(r.grams));
      const f = { ...r.foods, lastGrams: lastGrams.get(r.food_id) };
      byId.set(r.food_id, f); recent.push(f);
    }
  }
  const frequent = [...byId.values()].filter((f) => count.get(f.id) >= 2).sort((a, b) => count.get(b.id) - count.get(a.id));
  usageCache = { count, lastGrams, recent: recent.slice(0, 15), frequent: frequent.slice(0, 15) };
  return usageCache;
}
export function clearUsage() { usageCache = null; }

// Rezepte
export async function recipes() {
  return q(db.from('recipes').select('*').order('name'));
}
export async function recipeFull(id) {
  const recipe = await q(db.from('recipes').select('*').eq('id', id).single());
  const ings = await q(db.from('recipe_ingredients').select('id, grams, food_id, foods(*)').eq('recipe_id', id));
  return { recipe, ingredients: ings.map((i) => ({ id: i.id, grams: Number(i.grams), food: i.foods })) };
}
export async function saveRecipe({ id, name, cooked_weight_g, note }, ingredients) {
  const values = { name, cooked_weight_g: cooked_weight_g || null, note: note || null };
  const recipe = id
    ? await q(db.from('recipes').update(values).eq('id', id).select().single())
    : await q(db.from('recipes').insert(values).select().single());
  await q(db.from('recipe_ingredients').delete().eq('recipe_id', recipe.id));
  if (ingredients.length) {
    await q(db.from('recipe_ingredients').insert(ingredients.map((i) => ({ recipe_id: recipe.id, food_id: i.food.id, grams: i.grams }))));
  }
  return recipe;
}
export async function deleteRecipe(id) {
  return q(db.from('recipes').delete().eq('id', id));
}

// Tracker
export async function dailyLog(day) {
  return q(db.from('daily_logs').select('*').eq('day', day).maybeSingle());
}
export async function saveDailyLog(day, values) {
  const user_id = await userId();
  return q(db.from('daily_logs').upsert({ user_id, day, ...values, updated_at: new Date().toISOString() }, { onConflict: 'user_id,day' }));
}
// Zyklussignale der letzten Wochen (leer, falls 08_zyklus_signale.sql noch fehlt)
export async function cycleSignals(fromDay) {
  try { return await q(db.from('daily_logs').select('day, mucus, cycle_signs').gte('day', fromDay).order('day')); }
  catch { return []; }
}
// Auswertung: Daten eines Zeitraums
export async function analysisData(from) {
  const safe = (pr) => pr.catch(() => []);
  const [entries, logs, skin, activity] = await Promise.all([
    q(db.from('entries').select('day, meal, kcal, protein_g, carbs_g, fiber_g, grams, food_id, estimate_name, foods(name, nickel, kcal, protein_g, carbs_g, fiber_g), recipes(name)').gte('day', from).limit(5000)),
    safe(q(db.from('daily_logs').select('*').gte('day', from))),
    safe(q(db.from('skin_entries').select('day, strength').gte('day', from))),
    safe(q(db.from('activity_days').select('day, steps, active_kcal').gte('day', from)))
  ]);
  return { entries, logs, skin, activity };
}
export async function skinEntries(day) {
  return q(db.from('skin_entries').select('*').eq('day', day).order('created_at'));
}
export async function addSkinEntry(entry) {
  return q(db.from('skin_entries').insert(entry));
}
export async function deleteSkinEntry(id) {
  return q(db.from('skin_entries').delete().eq('id', id));
}
export async function periodDays() {
  const rows = await q(db.from('period_days').select('day').order('day', { ascending: false }).limit(400));
  return rows.map((r) => r.day);
}
export async function setPeriodDay(day, on) {
  if (on) {
    const user_id = await userId();
    return q(db.from('period_days').upsert({ user_id, day }, { onConflict: 'user_id,day' }));
  }
  return q(db.from('period_days').delete().eq('day', day));
}

// Training
export async function exercises() {
  return q(db.from('exercises').select('*').order('name'));
}
export async function addExercise(name) {
  return q(db.from('exercises').insert({ name }).select().single());
}
export async function updateExercise(id, values) {
  return q(db.from('exercises').update(values).eq('id', id));
}
export async function deleteExercise(id) {
  return q(db.from('exercises').delete().eq('id', id));
}
export async function plans() {
  const ps = await q(db.from('plans').select('*').order('name'));
  const items = await q(db.from('plan_exercises').select('plan_id, exercise_id, position').order('position'));
  return ps.map((p) => ({ ...p, exerciseIds: items.filter((i) => i.plan_id === p.id).map((i) => i.exercise_id) }));
}
export async function savePlan({ id, name }, exerciseIds) {
  const plan = id
    ? await q(db.from('plans').update({ name }).eq('id', id).select().single())
    : await q(db.from('plans').insert({ name }).select().single());
  await q(db.from('plan_exercises').delete().eq('plan_id', plan.id));
  if (exerciseIds.length) await q(db.from('plan_exercises').insert(exerciseIds.map((exercise_id, position) => ({ plan_id: plan.id, exercise_id, position }))));
  return plan;
}
export async function deletePlan(id) {
  return q(db.from('plans').delete().eq('id', id));
}
export async function workouts(limit = 60) {
  return q(db.from('workouts').select('*, plans(name)').order('day', { ascending: false }).order('created_at', { ascending: false }).limit(limit));
}
export async function createWorkout(values) {
  return q(db.from('workouts').insert(values).select().single());
}
export async function getWorkout(id) {
  return q(db.from('workouts').select('*, plans(name)').eq('id', id).single());
}
export async function updateWorkout(id, values) {
  return q(db.from('workouts').update(values).eq('id', id));
}
export async function deleteWorkout(id) {
  return q(db.from('workouts').delete().eq('id', id));
}
export async function setsForWorkout(workoutId) {
  return q(db.from('workout_sets').select('*').eq('workout_id', workoutId).order('position'));
}
export async function allSets() {
  return q(db.from('workout_sets').select('id, workout_id, exercise_id, reps, weight_kg, position, workouts(day)').order('created_at').limit(5000));
}
export async function addSet(values) {
  return q(db.from('workout_sets').insert(values).select().single());
}
export async function updateSet(id, values) {
  return q(db.from('workout_sets').update(values).eq('id', id));
}
export async function deleteSet(id) {
  return q(db.from('workout_sets').delete().eq('id', id));
}
