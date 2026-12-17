import { db } from '../supabase.js';
import { app, esc, errMsg } from '../ui.js';

export function renderAuth(mode = 'login') {
  const isLogin = mode === 'login';
  app().innerHTML = `
    <div class="head"><div><div class="muted small">Ernährung</div><h1>${isLogin ? 'Anmelden' : 'Konto anlegen'}</h1></div></div>
    <form class="card stack" id="authForm">
      <label>E-Mail<input type="email" name="email" autocomplete="email" required></label>
      <label>Passwort<input type="password" name="password" autocomplete="${isLogin ? 'current-password' : 'new-password'}" minlength="8" required></label>
      <p class="err" id="authErr" hidden></p>
      <button class="btn full" type="submit">${isLogin ? 'Anmelden' : 'Konto anlegen'}</button>
      <button class="btn quiet full" type="button" id="switch">${isLogin ? 'Noch kein Konto? Konto anlegen' : 'Schon ein Konto? Anmelden'}</button>
    </form>
    <p class="muted small" style="padding: 12px 4px">Deine Daten liegen in deiner eigenen Datenbank und sind nur nach dem Anmelden sichtbar.</p>`;

  document.getElementById('switch').onclick = () => renderAuth(isLogin ? 'signup' : 'login');
  document.getElementById('authForm').onsubmit = async (ev) => {
    ev.preventDefault();
    const f = new FormData(ev.target);
    const err = document.getElementById('authErr');
    const btn = ev.target.querySelector('button[type=submit]');
    err.hidden = true;
    btn.disabled = true;
    try {
      const creds = { email: f.get('email'), password: f.get('password') };
      if (isLogin) {
        const { error } = await db.auth.signInWithPassword(creds);
        if (error) throw error;
      } else {
        const { data, error } = await db.auth.signUp({ ...creds, options: { emailRedirectTo: location.origin + location.pathname } });
        if (error) throw error;
        if (!data.session) {
          app().innerHTML = `<div class="card stack"><h2>Fast geschafft</h2><p>Wir haben dir eine E-Mail an <b>${esc(creds.email)}</b> geschickt. Bestätige den Link darin, danach kannst du dich hier anmelden.</p><button class="btn" id="back">Zur Anmeldung</button></div>`;
          document.getElementById('back').onclick = () => renderAuth('login');
        }
      }
    } catch (e) {
      err.textContent = errMsg(e);
      err.hidden = false;
    } finally {
      btn.disabled = false;
    }
  };
}
