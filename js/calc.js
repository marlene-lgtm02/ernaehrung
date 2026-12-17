// Zielberechnung und Nährwert-Rechnungen. Reine Funktionen, ohne Datenbank.

export const KCAL_PER_KG_FAT = 7000;
export const MIN_KCAL = 1200;

export function ageFrom(birthDate, today = new Date()) {
  if (!birthDate) return null;
  const b = new Date(birthDate);
  let a = today.getFullYear() - b.getFullYear();
  const m = today.getMonth() - b.getMonth();
  if (m < 0 || (m === 0 && today.getDate() < b.getDate())) a--;
  return a;
}

// Grundumsatz nach Mifflin-St-Jeor
export function bmr({ sex, weightKg, heightCm, age }) {
  if (!weightKg || !heightCm || age == null || !sex) return null;
  return 10 * weightKg + 6.25 * heightCm - 5 * age + (sex === 'm' ? 5 : -161);
}

// Tagesziele aus Profil und aktuellem Gewicht
export function goals(profile, currentWeightKg, today = new Date()) {
  const p = profile || {};
  const weight = Number(currentWeightKg || p.start_weight_kg) || null;
  const age = ageFrom(p.birth_date, today);
  const base = bmr({ sex: p.sex, weightKg: weight, heightCm: Number(p.height_cm), age });
  if (!base) return null;
  const tdee = base * (Number(p.activity_factor) || 1.2);
  const deficit = p.phase === 'halten' ? 0 : (Number(p.loss_per_week_kg) || 0) * KCAL_PER_KG_FAT / 7;
  let kcal = Math.round(tdee - deficit);
  const floored = kcal < MIN_KCAL;
  if (floored) kcal = MIN_KCAL;
  const protein = Math.round((Number(p.protein_g_per_kg) || 1.8) * weight);
  const rest = Math.max(0, kcal - protein * 4);
  const share = p.carb_share == null ? 0.6 : Number(p.carb_share);
  const carbs = Math.round(rest * share / 4);
  const fat = Math.round(rest * (1 - share) / 9);
  return {
    weight, age,
    bmr: Math.round(base), tdee: Math.round(tdee), deficit: Math.round(deficit),
    kcal, floored, protein, carbs, fat,
    fiber: Number(p.fiber_goal_g) || 30,
    steps: Number(p.step_goal) || 8000
  };
}

// Werte pro 100 g auf eine Menge umrechnen
export function scale(per100, grams) {
  const f = (Number(grams) || 0) / 100;
  const r = (x) => Math.round((Number(x) || 0) * f * 10) / 10;
  return { kcal: Math.round((Number(per100.kcal) || 0) * f), protein_g: r(per100.protein_g), carbs_g: r(per100.carbs_g), fat_g: r(per100.fat_g), fiber_g: r(per100.fiber_g) };
}

// Rezept: Summe der Zutaten, umgerechnet auf 100 g fertiges Gericht
export function recipePer100(ingredients, cookedWeightG) {
  const sum = { kcal: 0, protein_g: 0, carbs_g: 0, fat_g: 0, fiber_g: 0 };
  let raw = 0;
  for (const ing of ingredients) {
    const v = scale(ing.food, ing.grams);
    for (const k of Object.keys(sum)) sum[k] += v[k];
    raw += Number(ing.grams) || 0;
  }
  const total = Number(cookedWeightG) || raw;
  if (!total) return { ...sum, totalWeight: 0 };
  const per = {};
  for (const k of Object.keys(sum)) per[k] = Math.round(sum[k] / total * 1000) / 10;
  per.kcal = Math.round(sum.kcal / total * 100);
  return { ...per, totalWeight: total, totals: sum };
}

// Kritischste Nickel-Ampel aus einer Liste
export function worstNickel(list) {
  const order = { rot: 3, gelb: 2, gruen: 1 };
  let best = null;
  for (const n of list) if (n && (!best || order[n] > order[best])) best = n;
  return best;
}

export function sumEntries(entries) {
  const s = { kcal: 0, protein_g: 0, carbs_g: 0, fat_g: 0, fiber_g: 0 };
  for (const e of entries) for (const k of Object.keys(s)) s[k] += Number(e[k]) || 0;
  s.kcal = Math.round(s.kcal);
  for (const k of ['protein_g', 'carbs_g', 'fat_g', 'fiber_g']) s[k] = Math.round(s[k]);
  return s;
}

// Gleitender Mittelwert über die letzten n Einträge (Trend gegen Wassereinlagerungen)
export function trend(points, n = 7) {
  return points.map((p, i) => {
    const win = points.slice(Math.max(0, i - n + 1), i + 1);
    return { ...p, trend: Math.round(win.reduce((a, b) => a + b.weight_kg, 0) / win.length * 10) / 10 };
  });
}
