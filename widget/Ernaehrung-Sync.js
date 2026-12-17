// Ernährung – Sync aus Apple Health (Scriptable)
// Wird von einem Kurzbefehl aufgerufen, der Schritte und aktive Kalorien aus Health liest.
// Eingabe am einfachsten als Text "Schritte;Kalorien", z. B. "5432;310".
// Ein Wörterbuch { "steps": …, "activeKcal": … } geht auch.
// Nutzt dieselbe Anmeldung wie das Widget (Schlüssel im iOS-Schlüsselbund).

const SUPABASE_URL = "https://hriwlvlpbiykondbcufw.supabase.co"
const SUPABASE_KEY = "sb_publishable_QWTxtQCPScc_Ijgs6KKdOg_x1e-Ql6K"
const KC_TOKEN = "ernaehrung_refresh_token"

async function auth(grant, body) {
  const r = new Request(`${SUPABASE_URL}/auth/v1/token?grant_type=${grant}`)
  r.method = "POST"
  r.headers = { apikey: SUPABASE_KEY, "Content-Type": "application/json" }
  r.body = JSON.stringify(body)
  const j = await r.loadJSON()
  if (!j.access_token) throw new Error(j.error_description || j.msg || "Anmeldung fehlgeschlagen")
  Keychain.set(KC_TOKEN, j.refresh_token)
  return j
}

async function session() {
  if (Keychain.contains(KC_TOKEN)) {
    try { return await auth("refresh_token", { refresh_token: Keychain.get(KC_TOKEN) }) }
    catch (e) { Keychain.remove(KC_TOKEN) }
  }
  const a = new Alert()
  a.title = "Ernährung verbinden"
  a.message = "Einmal mit den Zugangsdaten der App anmelden. Das Passwort wird nicht gespeichert."
  a.addTextField("E-Mail")
  a.addSecureTextField("Passwort")
  a.addAction("Anmelden")
  a.addCancelAction("Abbrechen")
  if ((await a.presentAlert()) === -1) throw new Error("Nicht angemeldet")
  return auth("password", { email: a.textFieldValue(0).trim(), password: a.textFieldValue(1) })
}

function isoDay(d = new Date()) {
  const z = x => String(x).padStart(2, "0")
  return `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}`
}

// Zahl aus Kurzbefehl-Eingabe lesen (kann Text mit Komma sein)
const num = v => {
  if (v == null) return 0
  if (typeof v === "number") return v
  let t = String(v).replace(/[^\d.,]/g, "")
  if (t.includes(".") && t.includes(",")) t = t.replace(/\./g, "").replace(",", ".")
  else if (/^\d{1,3}(\.\d{3})+$/.test(t)) t = t.replace(/\./g, "")
  else t = t.replace(",", ".")
  const n = Number(t)
  return Number.isFinite(n) ? n : 0
}

// Eingabe lesen: Text "5432;310" oder Wörterbuch
function readInput() {
  let p = args.shortcutParameter
  if (p == null && args.plainTexts && args.plainTexts.length) p = args.plainTexts.join(";")
  if (p && typeof p === "object" && !Array.isArray(p)) return { steps: p.steps, activeKcal: p.activeKcal, date: p.date }
  if (Array.isArray(p)) p = p.join(";")
  const text = String(p ?? "").trim()
  if (text.startsWith("{")) { try { return readJSON(JSON.parse(text)) } catch (e) {} }
  const parts = text.split(/[;|\n]+/).map(x => x.trim()).filter(Boolean)
  return { steps: parts[0], activeKcal: parts[1] }
}
function readJSON(o) { return { steps: o.steps, activeKcal: o.activeKcal, date: o.date } }
const input = readInput()

const s = await session()
const row = {
  user_id: s.user.id,
  day: input.date || isoDay(),
  steps: Math.round(num(input.steps)),
  active_kcal: Math.round(num(input.activeKcal)),
}
const r = new Request(`${SUPABASE_URL}/rest/v1/activity_days?on_conflict=user_id,day`)
r.method = "POST"
r.headers = {
  apikey: SUPABASE_KEY,
  Authorization: `Bearer ${s.access_token}`,
  "Content-Type": "application/json",
  Prefer: "resolution=merge-duplicates,return=minimal",
}
r.body = JSON.stringify(row)
await r.loadString()
const ok = r.response.statusCode < 300
const msg = ok ? `${row.steps} Schritte, ${row.active_kcal} kcal übertragen` : `Fehler ${r.response.statusCode}`
if (config.runsInApp) { const a = new Alert(); a.title = "Ernährung"; a.message = msg; a.addAction("OK"); await a.presentAlert() }
Script.setShortcutOutput(msg)
Script.complete()
