// Ernährung – Scriptable-Widget
// Zeigt die Restkalorien von heute im Kreis und das Eiweiß.
// Einrichtung: Script einmal in Scriptable starten und mit den Zugangsdaten der App anmelden.
// Das Passwort wird nicht gespeichert, nur ein Anmelde-Schlüssel im iOS-Schlüsselbund.

const SUPABASE_URL = "https://hriwlvlpbiykondbcufw.supabase.co"
const SUPABASE_KEY = "sb_publishable_QWTxtQCPScc_Ijgs6KKdOg_x1e-Ql6K"
const APP_URL = "https://marlene-lgtm02.github.io/ernaehrung/"
const KC_TOKEN = "ernaehrung_refresh_token"

// Design wie die Startseite der App: dunkle Karte, mintfarbener Kreis, fette Zahlen
const F = {
  reg:  s => Font.mediumSystemFont(s),
  bold: s => Font.heavySystemFont(s),
  ital: s => Font.regularSystemFont(s),
}
const C = {
  text:    new Color("#FFFFFF"),
  dim:     new Color("#C9CBD1"),
  track:   new Color("#2C2F36"),
  ring:    new Color("#7FE0C2"),
  over:    new Color("#F0913C"),
  protein: new Color("#3FC2A8"),
  bg:      new Color("#16181D"),
}

// ---------- Anmeldung ----------
async function auth(grant, body) {
  const r = new Request(`${SUPABASE_URL}/auth/v1/token?grant_type=${grant}`)
  r.method = "POST"
  r.headers = { apikey: SUPABASE_KEY, "Content-Type": "application/json" }
  r.body = JSON.stringify(body)
  const j = await r.loadJSON()
  if (!j.access_token) throw new Error(j.error_description || j.msg || "Anmeldung fehlgeschlagen")
  Keychain.set(KC_TOKEN, j.refresh_token)
  return j.access_token
}

async function login() {
  const a = new Alert()
  a.title = "Ernährung verbinden"
  a.message = "Melde dich einmal mit den Zugangsdaten deiner App an. Das Passwort wird nicht gespeichert."
  a.addTextField("E-Mail")
  a.addSecureTextField("Passwort")
  a.addAction("Anmelden")
  a.addCancelAction("Abbrechen")
  if ((await a.presentAlert()) === -1) return null
  return auth("password", { email: a.textFieldValue(0).trim(), password: a.textFieldValue(1) })
}

async function accessToken() {
  if (Keychain.contains(KC_TOKEN)) {
    try { return await auth("refresh_token", { refresh_token: Keychain.get(KC_TOKEN) }) }
    catch (e) { Keychain.remove(KC_TOKEN) }
  }
  if (config.runsInApp) return login()
  return null
}

// ---------- Daten ----------
async function get(token, path) {
  const r = new Request(`${SUPABASE_URL}/rest/v1/${path}`)
  r.headers = { apikey: SUPABASE_KEY, Authorization: `Bearer ${token}` }
  const j = await r.loadJSON()
  if (!Array.isArray(j)) throw new Error(j.message || "Daten konnten nicht geladen werden")
  return j
}

function isoDay(d = new Date()) {
  const z = x => String(x).padStart(2, "0")
  return `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}`
}

function ageFrom(b) {
  const t = new Date(), d = new Date(b)
  let a = t.getFullYear() - d.getFullYear()
  if (t.getMonth() < d.getMonth() || (t.getMonth() === d.getMonth() && t.getDate() < d.getDate())) a--
  return a
}

// Gleiche Rechnung wie in der App
function goals(p, weight) {
  const w = Number(weight || p.start_weight_kg)
  const base = 10 * w + 6.25 * Number(p.height_cm) - 5 * ageFrom(p.birth_date) + (p.sex === "m" ? 5 : -161)
  const tdee = base * (Number(p.activity_factor) || 1.2)
  const deficit = p.phase === "halten" ? 0 : (Number(p.loss_per_week_kg) || 0) * 1000
  const kcal = Math.max(1200, Math.round(tdee - deficit))
  return { kcal, protein: Math.round((Number(p.protein_g_per_kg) || 1.8) * w) }
}

async function loadData() {
  const token = await accessToken()
  if (!token) return { needsLogin: true }
  const day = isoDay()
  const [profiles, weights, entries, act] = await Promise.all([
    get(token, "profiles?select=*"),
    get(token, "weights?select=weight_kg&order=day.desc&limit=1"),
    get(token, `entries?select=kcal,protein_g&day=eq.${day}`),
    get(token, `activity_days?select=active_kcal&day=eq.${day}`),
  ])
  if (!profiles.length) return { needsProfile: true }
  const g = goals(profiles[0], weights[0]?.weight_kg)
  const eaten = entries.reduce((a, e) => a + (Number(e.kcal) || 0), 0)
  const protein = entries.reduce((a, e) => a + (Number(e.protein_g) || 0), 0)
  const burned = Number(act[0]?.active_kcal) || 0
  const data = { budget: g.kcal + burned, eaten: Math.round(eaten), protein: Math.round(protein), proteinGoal: g.protein, day, at: Date.now() }
  saveCache(data)
  return data
}

// Letzten Stand merken, falls kein Netz da ist
const fm = FileManager.local()
const cachePath = fm.joinPath(fm.documentsDirectory(), "ernaehrung-widget.json")
function saveCache(d) { fm.writeString(cachePath, JSON.stringify(d)) }
function readCache() {
  if (!fm.fileExists(cachePath)) return null
  const d = JSON.parse(fm.readString(cachePath))
  return d.day === isoDay() ? d : null
}

// ---------- Darstellung ----------
function ringImage(size, stroke, share, color) {
  const dc = new DrawContext()
  dc.size = new Size(size, size)
  dc.opaque = false
  dc.respectScreenScale = true
  const r = (size - stroke) / 2, cx = size / 2, cy = size / 2
  const arc = (from, to, color) => {
    const path = new Path()
    const steps = Math.max(2, Math.ceil((to - from) * 120))
    for (let i = 0; i <= steps; i++) {
      const a = -Math.PI / 2 + 2 * Math.PI * (from + (to - from) * i / steps)
      const p = new Point(cx + r * Math.cos(a), cy + r * Math.sin(a))
      i === 0 ? path.move(p) : path.addLine(p)
    }
    dc.addPath(path)
    dc.setStrokeColor(color)
    dc.setLineWidth(stroke)
    dc.strokePath()
  }
  arc(0, 1, C.track)
  if (share > 0) arc(0, Math.min(1, share), color)
  return dc.getImage()
}

function barImage(w, h, share) {
  const dc = new DrawContext()
  dc.size = new Size(w, h); dc.opaque = false; dc.respectScreenScale = true
  const track = new Path(); track.addRoundedRect(new Rect(0, 0, w, h), h / 2, h / 2)
  dc.addPath(track); dc.setFillColor(C.track); dc.fillPath()
  if (share > 0) {
    const bar = new Path(); bar.addRoundedRect(new Rect(0, 0, Math.max(h, w * Math.min(1, share)), h), h / 2, h / 2)
    dc.addPath(bar); dc.setFillColor(C.protein); dc.fillPath()
  }
  return dc.getImage()
}

const de = n => new Intl.NumberFormat("de-DE").format(Math.round(n))

function build(d) {
  const w = new ListWidget()
  w.backgroundColor = C.bg
  w.url = APP_URL
  w.setPadding(14, 14, 14, 14)
  const now = new Date()
  const midnight = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1).getTime()
  w.refreshAfterDate = new Date(Math.min(midnight, now.getTime() + 30 * 60 * 1000))

  if (!d || d.needsLogin || d.needsProfile || d.error) {
    const t = w.addText(d?.needsProfile ? "Bitte zuerst das Profil in der App ausfüllen." : d?.error ? "Gerade keine Verbindung." : "Script einmal in Scriptable öffnen und anmelden.")
    t.font = F.ital(14)
    t.textColor = C.dim
    return w
  }

  const left = d.budget - d.eaten
  const big = config.widgetFamily === "medium"
  const ringSize = big ? 120 : 96

  const row = w.addStack()
  row.layoutHorizontally()
  row.centerAlignContent()
  if (!big) row.addSpacer()

  // Kreis mit Zahl in der Mitte
  const ring = row.addStack()
  ring.size = new Size(ringSize, ringSize)
  ring.backgroundImage = ringImage(ringSize, big ? 10 : 8, d.budget > 0 ? d.eaten / d.budget : 0, left < 0 ? C.over : C.ring)
  ring.layoutVertically()
  ring.centerAlignContent()
  ring.addSpacer()
  const nr = ring.addStack(); nr.addSpacer()
  const n = nr.addText(de(Math.abs(left)))
  n.font = F.bold(big ? 30 : 24); n.textColor = C.text; n.minimumScaleFactor = 0.6; n.lineLimit = 1
  nr.addSpacer()
  const lr = ring.addStack(); lr.addSpacer()
  const l = lr.addText(left < 0 ? "kcal drüber" : "kcal übrig")
  l.font = F.ital(big ? 12 : 10); l.textColor = C.dim
  lr.addSpacer()
  ring.addSpacer()

  if (big) {
    row.addSpacer(18)
    const col = row.addStack()
    col.layoutVertically()
    const line = (label, value) => {
      const a = col.addText(label); a.font = F.ital(12); a.textColor = C.dim
      const b = col.addText(value); b.font = F.bold(20); b.textColor = C.text
      col.addSpacer(6)
    }
    line("Gegessen", `${de(d.eaten)} von ${de(d.budget)} kcal`)
    line("Eiweiß", `${de(d.protein)} von ${de(d.proteinGoal)} g`)
    col.addImage(barImage(130, 6, d.proteinGoal ? d.protein / d.proteinGoal : 0)).imageSize = new Size(130, 6)
    row.addSpacer()
  } else {
    row.addSpacer()
    w.addSpacer(8)
    const pr = w.addStack(); pr.addSpacer()
    const p = pr.addText(`Eiweiß ${de(d.protein)} / ${de(d.proteinGoal)} g`)
    p.font = F.reg(13); p.textColor = C.protein; p.minimumScaleFactor = 0.7; p.lineLimit = 1
    pr.addSpacer()
  }
  return w
}

// ---------- Start ----------
let data
try { data = await loadData() }
catch (e) { data = readCache() || { error: true } }

const widget = build(data)
if (config.runsInWidget) {
  Script.setWidget(widget)
} else {
  await widget.presentMedium()
}
Script.complete()
