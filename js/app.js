// Einstieg: Login prüfen und Seiten anhand der Adresse (#/...) anzeigen
import { db } from './supabase.js';
import { app } from './ui.js';
import { renderAuth } from './views/auth.js';
import { renderToday } from './views/today.js';
import { renderAdd } from './views/add.js';
import { renderMeal } from './views/meal.js';
import { renderAnalysis } from './views/analysis.js';
import { renderRecipes, renderRecipeEdit } from './views/recipes.js';
import { renderHistory } from './views/history.js';
import { renderProfile } from './views/profile.js';
import { renderTracker } from './views/tracker.js';
import { renderTraining, renderWorkout, renderExercise, renderPlan } from './views/training.js';
import { getProfile } from './store.js';
import { stopScanner } from './views/foodpicker.js';

const routes = {
  heute: renderToday,
  add: renderAdd,
  mahlzeit: renderMeal,
  auswertung: renderAnalysis,
  rezepte: renderRecipes,
  rezept: renderRecipeEdit,
  verlauf: renderHistory,
  tracker: renderTracker,
  training: renderTraining,
  workout: renderWorkout,
  uebung: renderExercise,
  plan: renderPlan,
  profil: renderProfile
};

let session = null;
let profileChecked = false;

async function route() {
  stopScanner();
  const nav = document.getElementById('nav');
  if (!session) {
    nav.hidden = true;
    profileChecked = false;
    return renderAuth();
  }
  let name = (location.hash.replace(/^#\/?/, '').split('?')[0]) || 'heute';
  if (!profileChecked) {
    profileChecked = true;
    try {
      const p = await getProfile();
      if (!p && name !== 'profil') { location.hash = '#/profil?neu=1'; return; }
    } catch (e) { /* ohne Verbindung trotzdem weiter */ }
  }
  if (!routes[name]) name = 'heute';
  nav.hidden = name === 'add' || name === 'rezept';
  for (const a of nav.querySelectorAll('a')) {
    const tab = a.dataset.tab;
    a.classList.toggle('on', tab === name || (tab === 'rezepte' && name === 'rezept') || (tab === 'heute' && name === 'mahlzeit') || (tab === 'verlauf' && name === 'auswertung') || (tab === 'training' && ['workout', 'uebung', 'plan'].includes(name)));
    if (a.classList.contains('on')) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
  }
  window.scrollTo(0, 0);
  try {
    await routes[name]();
  } catch (e) {
    console.error(e);
    app().innerHTML = `<div class="card"><p class="err">Da ist etwas schiefgelaufen: ${String(e.message || e).replace(/</g, '&lt;')}</p><a class="btn" href="#/heute">Zur Startseite</a></div>`;
  }
}

window.addEventListener('hashchange', route);

db.auth.onAuthStateChange((_event, s) => {
  const changed = !!s !== !!session;
  session = s;
  if (changed) route();
});

const { data } = await db.auth.getSession();
session = data.session;
route();

if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).then((r) => r.update()).catch(() => {});
}
