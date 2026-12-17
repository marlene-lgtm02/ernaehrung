// Grundlebensmittel ohne Marke, Richtwerte pro 100 g bzw. 100 ml
// Reihenfolge: kcal, Eiweiß, Kohlenhydrate, Fett, Ballaststoffe
const RAW = [
  ['Kaffee, schwarz', 2, 0.1, 0.3, 0, 0, 'kaffee filterkaffee tasse'],
  ['Espresso', 9, 0.1, 1.7, 0.2, 0, 'kaffee'],
  ['Milch 3,5 %', 64, 3.3, 4.8, 3.6, 0, 'vollmilch kuhmilch'],
  ['Milch 1,5 %', 47, 3.4, 4.9, 1.5, 0, 'fettarme milch kuhmilch'],
  ['Milch 0,1 %', 35, 3.4, 4.9, 0.1, 0, 'magermilch kuhmilch'],
  ['Haferdrink', 45, 0.5, 6.5, 1.5, 0.8, 'hafermilch milch'],
  ['Leitungswasser', 0, 0, 0, 0, 0, 'wasser trinkwasser'],
  ['Mineralwasser', 0, 0, 0, 0, 0, 'wasser sprudel'],
  ['Tee, ungesüßt', 1, 0, 0.2, 0, 0, 'tee kräutertee früchtetee'],
  ['Zucker', 400, 0, 100, 0, 0, ''],
  ['Honig', 304, 0.3, 82, 0, 0, ''],
  ['Banane', 93, 1.2, 20, 0.2, 2, 'obst'],
  ['Apfel', 54, 0.3, 12, 0.2, 2.3, 'obst'],
  ['Heidelbeeren', 42, 0.6, 7.4, 0.6, 4.9, 'blaubeeren beeren obst'],
  ['Erdbeeren', 32, 0.8, 5.5, 0.4, 2, 'beeren obst'],
  ['Ei, Hühnerei', 137, 12.6, 0.7, 9.3, 0, 'eier'],
  ['Reis, roh', 350, 7, 77, 0.6, 1.4, ''],
  ['Reis, gekocht', 130, 2.7, 28, 0.3, 0.4, ''],
  ['Nudeln, roh', 355, 12, 72, 1.5, 3, 'pasta spaghetti'],
  ['Nudeln, gekocht', 150, 5, 30, 0.7, 1.5, 'pasta spaghetti'],
  ['Kartoffeln, gekocht', 72, 2, 15, 0.1, 1.8, 'kartoffel'],
  ['Haferflocken', 372, 13.5, 58.7, 7, 10, 'hafer'],
  ['Brot, Weizenmischbrot', 230, 7, 45, 1.5, 4, 'brot'],
  ['Hähnchenbrust, roh', 105, 23.5, 0, 1.2, 0, 'hühnchen huhn'],
  ['Rinderhackfleisch, roh', 250, 18, 0, 20, 0, 'hack'],
  ['Lachs, roh', 200, 20, 0, 13, 0, 'fisch'],
  ['Thunfisch in Wasser', 110, 26, 0, 1, 0, 'fisch dose'],
  ['Magerquark', 67, 12, 4, 0.3, 0, 'quark'],
  ['Skyr, natur', 63, 11, 4, 0.2, 0, ''],
  ['Naturjoghurt 3,5 %', 62, 3.5, 4.7, 3.5, 0, 'joghurt'],
  ['Gouda', 360, 25, 0, 28, 0, 'käse'],
  ['Mozzarella', 250, 18, 1, 19, 0, 'käse'],
  ['Butter', 741, 0.7, 0.6, 83, 0, ''],
  ['Olivenöl', 884, 0, 0, 100, 0, 'öl'],
  ['Gurke', 12, 0.6, 1.8, 0.2, 0.5, 'gemüse'],
  ['Tomate', 18, 1, 2.6, 0.2, 1.2, 'gemüse'],
  ['Karotte', 36, 0.9, 7.5, 0.2, 3, 'möhre gemüse'],
  ['Brokkoli', 34, 3.8, 2.7, 0.2, 3, 'gemüse'],
  ['Zucchini', 19, 1.6, 2, 0.4, 1.1, 'gemüse'],
  ['Paprika, rot', 37, 1.3, 6.4, 0.5, 3.6, 'gemüse']
];

export const BASIC_BRAND = 'Richtwert';

export const BASICS = RAW.map(([name, kcal, protein_g, carbs_g, fat_g, fiber_g, tags]) => ({
  name, brand: BASIC_BRAND, source: 'eigen', kcal, protein_g, carbs_g, fat_g, fiber_g, nickel: null, _tags: tags
}));

export function searchBasics(term) {
  const t = term.toLowerCase().trim();
  return BASICS.filter((b) => b.name.toLowerCase().includes(t) || b._tags.includes(t));
}
