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
  fiber:   new Color("#A98BDF"),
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
  const protein = Math.round((Number(p.protein_g_per_kg) || 1.8) * w)
  const share = p.carb_share == null ? 0.6 : Number(p.carb_share)
  const carbs = Math.round(Math.max(0, kcal - protein * 4) * share / 4)
  return { kcal, protein, carbs, fiber: Number(p.fiber_goal_g) || 30, steps: Number(p.step_goal) || 8000 }
}

async function loadData() {
  const token = await accessToken()
  if (!token) return { needsLogin: true }
  const day = isoDay()
  const [profiles, weights, entries, act] = await Promise.all([
    get(token, "profiles?select=*"),
    get(token, "weights?select=weight_kg&order=day.desc&limit=1"),
    get(token, `entries?select=kcal,protein_g,carbs_g,fiber_g,meal&day=eq.${day}`),
    get(token, `activity_days?select=active_kcal,steps&day=eq.${day}`),
  ])
  if (!profiles.length) return { needsProfile: true }
  const g = goals(profiles[0], weights[0]?.weight_kg)
  const sum = (k, list = entries) => Math.round(list.reduce((a, e) => a + (Number(e[k]) || 0), 0))
  const burned = Math.round(Number(act[0]?.active_kcal) || 0)
  const meals = {}
  for (const m of ["fruehstueck", "mittag", "abend", "snack"]) meals[m] = sum("kcal", entries.filter(e => e.meal === m))
  const data = {
    budget: g.kcal + burned, goal: g.kcal, burned, eaten: sum("kcal"),
    protein: sum("protein_g"), proteinGoal: g.protein, carbs: sum("carbs_g"), carbsGoal: g.carbs,
    fiber: sum("fiber_g"), fiberGoal: g.fiber, steps: Number(act[0]?.steps) || 0, stepGoal: g.steps,
    weight: weights[0]?.weight_kg ? Number(weights[0].weight_kg) : null, meals, day, at: Date.now()
  }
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

function barImage(w, h, share, color = C.protein) {
  const dc = new DrawContext()
  dc.size = new Size(w, h); dc.opaque = false; dc.respectScreenScale = true
  const track = new Path(); track.addRoundedRect(new Rect(0, 0, w, h), h / 2, h / 2)
  dc.addPath(track); dc.setFillColor(C.track); dc.fillPath()
  if (share > 0) {
    const bar = new Path(); bar.addRoundedRect(new Rect(0, 0, Math.max(h, w * Math.min(1, share)), h), h / 2, h / 2)
    dc.addPath(bar); dc.setFillColor(color); dc.fillPath()
  }
  return dc.getImage()
}

const de = n => new Intl.NumberFormat("de-DE").format(Math.round(n))

function centerText(stack, text, font, color) {
  const r = stack.addStack(); r.addSpacer()
  const t = r.addText(text); t.font = font; t.textColor = color; t.lineLimit = 1; t.minimumScaleFactor = 0.6
  r.addSpacer()
  return t
}

// Kreis mit Restkalorien in der Mitte
function addRing(parent, d, size, stroke, numSize) {
  const left = d.budget - d.eaten
  const ring = parent.addStack()
  ring.size = new Size(size, size)
  ring.backgroundImage = ringImage(size, stroke, d.budget > 0 ? d.eaten / d.budget : 0, left < 0 ? C.over : C.ring)
  ring.layoutVertically()
  ring.addSpacer()
  centerText(ring, de(Math.abs(left)), F.bold(numSize), C.text)
  centerText(ring, left < 0 ? "kcal drüber" : "kcal übrig", F.ital(Math.round(numSize * 0.42)), C.dim)
  ring.addSpacer()
}

// Einzelne Zahl mit Beschriftung (links gegessen, rechts verbrannt)
function addSideNumber(parent, value, label) {
  const s = parent.addStack()
  s.layoutVertically()
  s.size = new Size(78, 0)
  centerText(s, value, F.bold(22), C.text)
  centerText(s, label, F.ital(11), C.dim)
}

function addProteinLine(parent, d, size) {
  const r = parent.addStack(); r.addSpacer()
  const p = r.addText(`Eiweiß ${de(d.protein)} / ${de(d.proteinGoal)} g`)
  p.font = F.reg(size); p.textColor = C.protein; p.lineLimit = 1; p.minimumScaleFactor = 0.7
  r.addSpacer()
}

// Zeile mit Balken für das große Widget
function addBarRow(parent, label, value, goal, unit, color) {
  const r = parent.addStack()
  r.layoutHorizontally()
  r.centerAlignContent()
  const l = r.addText(label); l.font = F.reg(12); l.textColor = C.dim
  r.addSpacer()
  const v = r.addText(`${de(value)} / ${de(goal)} ${unit}`); v.font = F.bold(13); v.textColor = C.text
  parent.addSpacer(4)
  const img = parent.addImage(barImage(300, 6, goal ? value / goal : 0, color))
  img.imageSize = new Size(300, 6)
  parent.addSpacer(7)
}

function build(d) {
  const w = new ListWidget()
  w.backgroundColor = C.bg
  w.url = APP_URL
  const now = new Date()
  const midnight = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1).getTime()
  w.refreshAfterDate = new Date(Math.min(midnight, now.getTime() + 30 * 60 * 1000))

  if (!d || d.needsLogin || d.needsProfile || d.error) {
    w.setPadding(14, 14, 14, 14)
    const t = w.addText(d?.needsProfile ? "Bitte zuerst das Profil in der App ausfüllen." : d?.error ? "Gerade keine Verbindung." : "Script einmal in Scriptable öffnen und anmelden.")
    t.font = F.ital(14)
    t.textColor = C.dim
    return w
  }

  const fam = previewFamily || config.widgetFamily || "medium"

  if (fam === "small") {
    w.setPadding(10, 10, 10, 10)
    const row = w.addStack(); row.addSpacer()
    addRing(row, d, 104, 9, 26)
    row.addSpacer()
    w.addSpacer(6)
    addProteinLine(w, d, 12)
    return w
  }

  // Mittel und groß: gegessen | Kreis | verbrannt
  w.setPadding(12, 12, 12, 12)
  const top = w.addStack()
  top.layoutHorizontally()
  top.centerAlignContent()
  top.addSpacer()
  addSideNumber(top, de(d.eaten), "gegessen")
  top.addSpacer()
  addRing(top, d, fam === "large" ? 112 : 104, 10, 26)
  top.addSpacer()
  addSideNumber(top, de(d.burned), "verbrannt")
  top.addSpacer()

  if (fam !== "large") {
    w.addSpacer(6)
    addProteinLine(w, d, 12)
    return w
  }

  // Groß: zusätzlich Makros, Schritte und Mahlzeiten
  w.addSpacer(10)
  addBarRow(w, "Eiweiß", d.protein, d.proteinGoal, "g", C.protein)
  addBarRow(w, "Kohlenhydrate", d.carbs, d.carbsGoal, "g", C.over)
  addBarRow(w, "Ballaststoffe", d.fiber, d.fiberGoal, "g", C.fiber)
  addBarRow(w, "Schritte", d.steps, d.stepGoal, "", C.text)

  const grid = w.addStack()
  grid.layoutHorizontally()
  const names = [["fruehstueck", "Frühst."], ["mittag", "Mittag"], ["abend", "Abend"], ["snack", "Snacks"]]
  names.forEach(([k, label], i) => {
    const c = grid.addStack(); c.layoutVertically()
    centerText(c, de(d.meals?.[k] || 0), F.bold(15), C.text)
    centerText(c, label, F.ital(10), C.dim)
    if (i < names.length - 1) grid.addSpacer()
  })
  if (d.weight) {
    w.addSpacer(8)
    const wr = w.addStack(); wr.addSpacer()
    const t = wr.addText(`Gewicht ${new Intl.NumberFormat("de-DE", { maximumFractionDigits: 1 }).format(d.weight)} kg`)
    t.font = F.reg(12); t.textColor = C.dim
    wr.addSpacer()
  }
  return w
}

// ---------- Start ----------
let data
try { data = await loadData() }
catch (e) { data = readCache() || { error: true } }

// Für die Vorschau eine Größe vorgeben
function buildFor(d, fam) {
  previewFamily = fam
  const w = build(d)
  previewFamily = null
  return w
}
let previewFamily = null

const widget = build(data)
if (config.runsInWidget) {
  Script.setWidget(widget)
} else {
  // Vorschau beim Antippen in Scriptable
  const a = new Alert()
  a.title = "Vorschau"
  a.addAction("Klein"); a.addAction("Mittel"); a.addAction("Groß")
  const pick = await a.presentSheet()
  const fam = ["small", "medium", "large"][pick] || "medium"
  const preview = buildFor(data, fam)
  if (fam === "small") await preview.presentSmall()
  else if (fam === "large") await preview.presentLarge()
  else await preview.presentMedium()
}
Script.complete()
