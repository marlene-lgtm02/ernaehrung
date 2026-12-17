// Open Food Facts: freie Lebensmittel-Datenbank
const BASE = 'https://world.openfoodfacts.org';
const FIELDS = 'code,product_name,product_name_de,brands,nutriments';

function toFood(p) {
  const n = p.nutriments || {};
  let kcal = n['energy-kcal_100g'];
  if (kcal == null && n['energy_100g'] != null) kcal = n['energy_100g'] / 4.184;
  const name = (p.product_name_de || p.product_name || '').trim();
  if (!name || kcal == null) return null;
  return {
    name,
    brand: (p.brands || '').split(',')[0].trim() || null,
    barcode: p.code || null,
    source: 'openfoodfacts',
    kcal: Math.round(kcal),
    protein_g: round1(n.proteins_100g),
    carbs_g: round1(n.carbohydrates_100g),
    fat_g: round1(n.fat_100g),
    fiber_g: round1(n.fiber_100g)
  };
}
const round1 = (x) => Math.round((Number(x) || 0) * 10) / 10;

export async function byBarcode(code) {
  const r = await fetch(`${BASE}/api/v2/product/${encodeURIComponent(code)}.json?fields=${FIELDS}`);
  if (!r.ok) return null;
  const j = await r.json();
  return j.status === 1 ? toFood(j.product) : null;
}

export async function search(term) {
  const url = `${BASE}/cgi/search.pl?search_terms=${encodeURIComponent(term)}&search_simple=1&action=process&json=1&page_size=25&fields=${FIELDS}&countries_tags_en=germany`;
  const r = await fetch(url);
  if (!r.ok) throw new Error('Die Lebensmittel-Datenbank antwortet gerade nicht. Bitte gleich nochmal versuchen.');
  const j = await r.json();
  return (j.products || []).map(toFood).filter(Boolean);
}
