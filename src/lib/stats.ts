import type { Model } from './model'
import { fold } from './name'
import { ZUTATEN, type Item, type Sale, type With } from './types'

export const DAY = 86400000
export const dayStart = (t: number) => { const d = new Date(t); d.setHours(0, 0, 0, 0); return d.getTime() }
/** Tage über den Kalender verschieben, damit die Zeitumstellung nichts verrutscht. */
export const addDays = (t: number, n: number) => { const d = new Date(t); d.setDate(d.getDate() + n); return d.getTime() }

const goods = (s: Sale) => s.lines.reduce((a, l) => a + l.cost * l.qty, 0)

export interface Totals { revenue: number; goods: number; expenses: number; plus: number; count: number; pieces: number; cash: number; card: number; tab: number; off: number }
export function totals(m: Model, from: number, to: number): Totals {
  const t: Totals = { revenue: 0, goods: 0, expenses: 0, plus: 0, count: 0, pieces: 0, cash: 0, card: 0, tab: 0, off: 0 }
  for (const s of m.valid) if (s.ts >= from && s.ts < to) {
    t.revenue += s.total; t.goods += goods(s); t.count++; t[s.pay] += s.total
    for (const l of s.lines) { t.pieces += l.qty; t.off += l.off ?? 0 }
  }
  for (const e of m.expenses) if (e.ts >= from && e.ts < to) t.expenses += e.amount
  t.plus = t.revenue - t.goods - t.expenses
  return t
}

export interface Bucket { from: number; to: number; revenue: number; plus: number }
export function perDay(m: Model, from: number, to: number): Bucket[] {
  const out: Bucket[] = []
  for (let d = dayStart(from); d < to; d = addDays(d, 1)) { const t = totals(m, Math.max(from, d), Math.min(to, addDays(d, 1))); out.push({ from: d, to: addDays(d, 1), revenue: t.revenue, plus: t.plus }) }
  return out
}
const hourStart = (t: number) => new Date(t).setMinutes(0, 0, 0)
export function perHour(m: Model, from: number, to: number): Bucket[] {
  const sales = m.valid.filter(s => s.ts >= from && s.ts < to)
  if (!sales.length) return []
  const h = sales.map(s => hourStart(s.ts)), lo = Math.min(...h), hi = Math.max(...h)
  return Array.from({ length: Math.round((hi - lo) / 3600000) + 1 }, (_, i) => {
    const at = lo + i * 3600000, inHour = sales.filter((_, k) => h[k] === at)
    const revenue = inHour.reduce((a, s) => a + s.total, 0)
    return { from: at, to: at + 3600000, revenue, plus: revenue - inHour.reduce((a, s) => a + goods(s), 0) }
  })
}

export interface Top { itemId: string; name: string; qty: number; revenue: number; plus: number; cost: number /* Einkaufspreis zusammen */; noCost: number /* Stück ohne Einkaufspreis */ }
export function topItems(m: Model, from: number, to: number): Top[] {
  const map = new Map<string, Top>()
  for (const s of m.valid) if (s.ts >= from && s.ts < to) for (const l of s.lines) {
    const key = l.itemId || 'frei'
    const t = map.get(key) ?? { itemId: l.itemId, name: m.itemById.get(l.itemId)?.name ?? l.name, qty: 0, revenue: 0, plus: 0, cost: 0, noCost: 0 }
    const sum = l.qty * l.price - (l.off ?? 0)
    t.qty += l.qty; t.revenue += sum; t.plus += sum - l.qty * l.cost; t.cost += l.qty * l.cost; if (!l.cost) t.noCost += l.qty
    map.set(key, t)
  }
  return [...map.values()].sort((a, b) => b.qty - a.qty || b.revenue - a.revenue)
}

/** Wofür ging Geld weg? sold und paid ergeben zusammen die Ausgaben. bought ist nachgekaufte Ware:
 *  nur zur Info, denn sie zählt erst beim Verkaufen, sonst wäre sie doppelt abgezogen. Zutaten stehen mit ihrem Betrag in paid. */
export function costs(m: Model, from: number, to: number) {
  const buys = new Map<string, { item: With<Item>; qty: number; ts: number }>()
  for (const x of m.moves) if (x.reason === 'buy' && x.ts >= from && x.ts < to) {
    const item = m.itemById.get(x.itemId); if (!item || item.categoryId === ZUTATEN) continue
    const b = buys.get(x.itemId) ?? { item, qty: 0, ts: x.ts }
    b.qty += x.qty; b.ts = Math.max(b.ts, x.ts); buys.set(x.itemId, b)
  }
  return {
    sold: topItems(m, from, to).filter(t => t.itemId && t.qty).sort((a, b) => b.cost - a.cost || b.qty - a.qty),
    paid: m.expenses.filter(e => e.ts >= from && e.ts < to),
    bought: [...buys.values()].filter(b => b.qty > 0).map(b => ({ ...b, cost: Math.round(b.qty * b.item.cost) })).sort((a, b) => b.ts - a.ts),
  }
}

export type Level = 'leer' | 'knapp' | 'bald' | 'gut' | 'neu'
export interface Forecast {
  item: With<Item>; stock: number; perDay: number; daysLeft: number; hoursLeft: number | null
  buy: number; learned: number; level: Level
}

/** Prognose aus der Erfahrung: Durchschnitt je Verkaufstag, neuere Tage zählen mehr (Faktor 0,85 pro Tag zurück).
 *  Verkaufstage sind nur Tage mit Verkäufen, Ruhetage verfälschen also nichts.
 *  Der heutige Tag zählt erst mit, wenn er den Schnitt übertrifft oder noch keine Erfahrung da ist. */
export function forecasts(m: Model, now = Date.now(), horizon = planDays(m, now)): Forecast[] {
  const left = openDays(m.settings, now), closing = left !== null && horizon >= left
  const today = dayStart(now)
  const days = new Map<number, Map<string, number>>()
  const first = new Map<string, number>()
  const seen = (id: string, t: number) => { const d = dayStart(t); if (d < (first.get(id) ?? Infinity)) first.set(id, d) }
  m.moves.forEach(x => seen(x.itemId, x.ts))
  for (const s of m.valid) {
    const d = dayStart(s.ts)
    let day = days.get(d)
    if (!day) days.set(d, day = new Map())
    for (const l of s.lines) { day.set(l.itemId, (day.get(l.itemId) ?? 0) + l.qty); seen(l.itemId, s.ts) }
  }
  const past = [...days.keys()].filter(d => d < today).sort((a, b) => b - a).slice(0, 30)
  const moved = new Map<string, Map<number, number>>()
  m.moves.forEach(x => { const d = dayStart(x.ts), k = moved.get(x.itemId) ?? new Map<number, number>(); k.set(d, (k.get(d) ?? 0) + x.qty); moved.set(x.itemId, k) })
  // Tage, an denen der Artikel schon morgens leer war, sagen nichts darüber, wie gut er läuft.
  const wasOut = (id: string, d: number) => {
    if (days.get(d)?.get(id) || (moved.get(id)?.get(d) ?? 0) > 0) return false
    let s = m.stock.get(id) ?? 0
    days.forEach((q, k) => { if (k >= d) s += q.get(id) ?? 0 })
    moved.get(id)?.forEach((q, k) => { if (k >= d) s -= q })
    return s <= 0
  }
  const order: Level[] = ['leer', 'knapp', 'bald', 'gut', 'neu']

  return m.items.filter(i => i.track).map((item): Forecast => {
    const stock = m.stock.get(item.id) ?? 0
    const mine = past.filter(d => d >= (first.get(item.id) ?? Infinity) && !wasOut(item.id, d)).map(d => days.get(d)!.get(item.id) ?? 0)
    const sold = days.get(today)?.get(item.id) ?? 0
    let w = 0, sum = 0
    mine.forEach((q, i) => { const k = 0.85 ** i; w += k; sum += k * q })
    let perDay = w ? sum / w : 0
    const spread = w ? Math.sqrt(mine.reduce((a, q, i) => a + 0.85 ** i * (q - perDay) ** 2, 0) / w) : 0
    if (sold > perDay) perDay = mine.length ? (perDay * w + sold) / (w + 1) : sold
    const learned = mine.length + (!mine.length && sold ? 1 : 0)

    let hoursLeft: number | null = null
    if (sold >= 3 && stock > 0) {
      const start = m.valid.filter(s => s.ts >= today && s.lines.some(l => l.itemId === item.id)).at(-1)!.ts
      const hours = (now - start) / 3600000
      if (hours >= 0.75) { const h = stock / (sold / hours); if (h <= 6) hoursLeft = h }
    }
    const daysLeft = stock <= 0 ? 0 : perDay ? stock / perDay : Infinity
    // Kurz vor Schluss ohne Reserve, und was heute schon verkauft ist, zählt nicht doppelt.
    const need = closing ? perDay * Math.max(0, horizon - 1) + (horizon ? Math.max(0, perDay - sold) : 0) : perDay * horizon + spread * Math.sqrt(horizon)
    const buy = Math.max(0, Math.ceil(need - Math.max(0, stock) - 1e-9))
    const level: Level = stock <= 0 ? 'leer' : !learned ? 'neu' : daysLeft <= 1 || (hoursLeft ?? 9) <= 2 ? 'knapp' : daysLeft < horizon ? 'bald' : 'gut'
    return { item, stock, perDay, daysLeft, hoursLeft, buy: level === 'gut' && !closing ? 0 : buy, learned, level }
  }).sort((a, b) => order.indexOf(a.level) - order.indexOf(b.level) || a.daysLeft - b.daysLeft)
}

/** Bester Wochentag und beste Stunde, sobald genug Tage da sind. */
export function habits(m: Model) {
  const day = new Map<number, number>()
  const hour = Array(24).fill(0) as number[]
  for (const s of m.valid) { const d = dayStart(s.ts); day.set(d, (day.get(d) ?? 0) + s.total); hour[new Date(s.ts).getHours()] += s.total }
  if (day.size < 3) return null
  const wd = Array.from({ length: 7 }, () => [] as number[])
  day.forEach((v, d) => wd[new Date(d).getDay()].push(v))
  const avg = wd.map(a => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0))
  const best = [...day].sort((a, b) => b[1] - a[1])[0]
  return { weekday: avg.indexOf(Math.max(...avg)), weekdayAvg: Math.max(...avg), hour: hour.indexOf(Math.max(...hour)), record: { day: best[0], revenue: best[1] }, days: day.size }
}

/** Auf Konten eingezahltes Geld: abbezahlte Schulden und neues Guthaben. */
export const paidIn = (m: Model, from: number, to: number) => m.debts.reduce((a, d) => a + (d.amount < 0 && d.ts >= from && d.ts < to ? -d.amount : 0), 0)

interface Sold { name: string; revenue: number; count: number; items: Map<string, number>; cash: number; card: number; tab: number; paid: number; owed: Map<string, number>; sales: Model['valid'] }
/** Pro Verkäufer: Umsatz, Artikel und wem er wie viel aufgeschrieben hat. */
export function sellers(m: Model, from: number, to: number) {
  const map = new Map<string, Sold>(), who = new Map(m.people.map(p => [p.id, p.name]))
  const get = (seller?: string) => { const name = (seller ?? '').trim(), k = fold(name); let x = map.get(k); if (!x) map.set(k, x = { name, revenue: 0, count: 0, items: new Map(), cash: 0, card: 0, tab: 0, paid: 0, owed: new Map(), sales: [] }); return x }
  const owe = (x: Sold, id: string | undefined, n: number) => { const p = who.get(id ?? '') ?? 'Gelöschte Person'; x.owed.set(p, (x.owed.get(p) ?? 0) + n) }
  for (const s of m.valid) if (s.ts >= from && s.ts < to) {
    // „ahmed“ und „Ahmed “ sind dieselbe Person
    const x = get(s.seller)
    x.revenue += s.total; x.count++; x[s.pay] += s.total; x.sales.push(s)
    if (s.pay === 'tab') owe(x, s.personId, s.total)
    for (const l of s.lines) x.items.set(l.name, (x.items.get(l.name) ?? 0) + l.qty)
  }
  for (const d of m.debts) if (d.seller && d.ts >= from && d.ts < to) { const x = get(d.seller); if (d.amount < 0) x.paid -= d.amount; else owe(x, d.personId, d.amount) }
  return [...map.values()].map(x => ({ ...x, items: [...x.items].sort((a, b) => b[1] - a[1]), owed: [...x.owed].sort((a, b) => b[1] - a[1]) })).sort((a, b) => b.revenue - a.revenue)
}

export function heat(m: Model) {
  const days = Array.from({ length: 7 }, () => new Set<number>())
  const sum = Array.from({ length: 7 }, () => Array(24).fill(0) as number[])
  for (const s of m.valid) { const d = new Date(s.ts), w = d.getDay(); days[w].add(dayStart(s.ts)); sum[w][d.getHours()] += s.total }
  if (days.reduce((a, d) => a + d.size, 0) < 3) return null
  const avg = sum.map((r, w) => r.map(v => (days[w].size ? v / days[w].size : 0)))
  const used = Array.from({ length: 24 }, (_, h) => h).filter(h => sum.some(r => r[h] > 0))
  const hours = Array.from({ length: used.at(-1)! - used[0] + 1 }, (_, i) => used[0] + i)
  return { avg, hours, days: days.map(d => d.size), max: Math.max(...avg.flat()) }
}

/** Tage als 'JJJJ-MM-TT', damit sie auf jedem Gerät derselbe Kalendertag sind. */
export const keyDay = (k: string) => { const [y, m, d] = k.split('-').map(Number); return new Date(y, m - 1, d).getTime() }
export const dayKey = (t: number) => { const d = new Date(t); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` }
/** Wie viele Tage ist der Stand noch offen, heute mitgezählt? null = ohne Ende. */
/** Länger als 5 Tage steht kein Stand. */
export const MAX_DAYS = 5
export function openDays(s: { from?: string; until?: string }, now = Date.now()) {
  if (!s.until) return null
  const start = Math.max(dayStart(now), s.from ? keyDay(s.from) : 0)
  return Math.max(0, Math.round((keyDay(s.until) - start) / DAY) + 1)
}
/** Für so viele Tage wird eingekauft: bei absehbarem Ende genau bis dahin. */
export function planDays(m: Model, now = Date.now()) {
  const left = openDays(m.settings, now)
  return Math.min(MAX_DAYS, left ?? m.settings.horizon)
}

export interface Buy { f: Forecast; gain: number; top: boolean; no: string }
/** Einkaufsliste: was fertig ist, was bald fertig ist und was sich nicht (mehr) lohnt. */
export function shopping(m: Model, h = planDays(m), now = Date.now()) {
  const left = openDays(m.settings, now), fc = forecasts(m, now, h)
  const margin = (f: Forecast) => f.item.price - f.item.cost
  const best = fc.filter(f => f.learned && f.perDay * margin(f) > 0).sort((a, b) => b.perDay * margin(b) - a.perDay * margin(a)).slice(0, 3)
  const all = fc.map((f): Buy => ({
    f, gain: f.buy * margin(f), top: best.includes(f),
    no: f.item.cost > 0 && margin(f) <= 0 ? 'Bringt kein Plus, der Einkauf ist so teuer wie der Verkauf'
      : f.learned >= 2 && f.perDay * h < 0.5 ? 'Wird kaum noch verkauft'
      : left !== null && h >= left && f.learned && f.stock > 0 && !f.buy ? 'Reicht bis zum Schluss' : '',
  }))
  const byGain = (a: Buy, b: Buy) => b.gain - a.gain
  const out = all.filter(b => !b.no && b.f.stock <= 0).sort(byGain), soon = all.filter(b => !b.no && b.f.stock > 0 && b.f.buy > 0).sort(byGain), need = [...out, ...soon]
  return { out, soon, skip: all.filter(b => b.no), cost: need.reduce((a, b) => a + b.f.buy * b.f.item.cost, 0), gain: need.reduce((a, b) => a + b.gain, 0), noCost: need.filter(b => b.f.buy && !b.f.item.cost).length }
}

/** Dieselbe Uhrzeit an den letzten 7 Verkaufstagen davor, zum Vergleichen. */
export function sameTime(m: Model, from: number, to: number): [number, number][] {
  const day = dayStart(from)
  return [...new Set(m.valid.filter(s => s.ts < day).map(s => dayStart(s.ts)))].map((d): [number, number] => { const n = Math.round((d - day) / DAY); return [addDays(from, n), addDays(to, n)] })
    .filter(([a, b]) => m.valid.some(s => s.ts >= a && s.ts < b)).slice(0, 7)
}

export interface Reason { text: string; amount: number }
/** Woran lag es? Zerlegt das Plus in Artikel und Ausgaben, verglichen mit sonst.
 *  Ein Tag wird mit den letzten 7 Verkaufstagen verglichen (heute nur bis zur gleichen Uhrzeit), sonst mit dem Zeitraum davor. */
export function why(m: Model, r: { span: number; from: number; to: number }, now = Date.now()) {
  const end = Math.min(r.to, Math.max(now, r.from))
  const windows: [number, number][] = r.span === 1
    ? sameTime(m, r.from, r.to).map(([a, b]) => [a, end === r.to ? b : a + end - r.from])
    : [[addDays(r.from, -r.span), addDays(end, -r.span)]]
  const cur = totals(m, r.from, end), old = windows.map(w => totals(m, ...w))
  const hasBase = old.some(t => t.count > 0), n = Math.max(1, windows.length)
  const avg = (k: keyof Totals) => (hasBase ? old.reduce((a, t) => a + t[k], 0) / n : 0)
  const items = new Map<string, { name: string; id: string; qty: number; plus: number; was: number; wasPlus: number }>()
  const put = (t: Top, before: boolean) => {
    const k = t.itemId || 'frei', x = items.get(k) ?? { name: t.itemId ? t.name : 'Freie Beträge', id: t.itemId, qty: 0, plus: 0, was: 0, wasPlus: 0 }
    if (before) { x.was += t.qty / n; x.wasPlus += t.plus / n } else { x.qty += t.qty; x.plus += t.plus }
    items.set(k, x)
  }
  topItems(m, r.from, end).forEach(t => put(t, false))
  if (hasBase) windows.forEach(w => topItems(m, ...w).forEach(t => put(t, true)))
  const parts = [...items.values()].map(x => ({ ...x, amount: Math.round(x.plus - x.wasPlus) }))
  return { cur, hasBase, diff: Math.round(cur.plus - avg('plus')), base: { plus: avg('plus'), expenses: avg('expenses'), count: avg('count'), revenue: avg('revenue') }, parts, costs: Math.round(avg('expenses') - cur.expenses) }
}

/** Umsatz je Uhrzeit im Schnitt der Verkaufstage, dazu wann der Stand gearbeitet hat (erster bis letzter Verkauf). */
export function hours(m: Model, from: number, to: number) {
  // Ein Zeitraum über Mitternacht bleibt ein Verkaufstag: 1 Uhr nachts ist dann Stunde 25
  const night = to - from <= DAY && dayStart(to - 1) > dayStart(from) ? dayStart(from) : 0
  const days = new Map<number, { first: number; last: number }>(), sum = Array(48).fill(0) as number[], count = Array(48).fill(0) as number[]
  for (const s of m.valid) if (s.ts >= from && s.ts < to) {
    const k = night || dayStart(s.ts), d = days.get(k), t = new Date(s.ts), h = t.getHours() + (night && dayStart(s.ts) > night ? 24 : 0), min = h * 60 + t.getMinutes()
    days.set(k, { first: Math.min(d?.first ?? 2880, min), last: Math.max(d?.last ?? 0, min) })
    sum[h] += s.total; count[h]++
  }
  if (!days.size) return null
  const used = sum.map((_, h) => h).filter(h => count[h]), n = days.size, all = [...days.values()]
  const curve = Array.from({ length: used.at(-1)! - used[0] + 1 }, (_, i) => ({ hour: used[0] + i, revenue: sum[used[0] + i] / n, count: count[used[0] + i] / n }))
  const byRev = [...curve].sort((a, b) => b.revenue - a.revenue)
  return { days: n, curve, best: byRev[0], worst: byRev.at(-1)!, first: all.reduce((a, d) => a + d.first, 0) / n, last: all.reduce((a, d) => a + d.last, 0) / n }
}

export interface Usage { item: With<Item>; ingredient: boolean; start: number; bought: number; sold: number; used: number /* verbraucht oder Schwund */; found: number /* beim Zählen mehr da als gedacht */; end: number }
/** Was war da, was kam dazu, was ging weg? Für Zutaten und alle Artikel mit Bestand. Es gilt immer: start + bought + found − sold − used = end. */
export function usage(m: Model, from: number, to: number): Usage[] {
  const live = new Set([...m.items, ...m.ingredients].map(i => i.id)), map = new Map<string, Usage & { net: number }>()
  m.itemById.forEach((item, id) => { const ingredient = item.categoryId === ZUTATEN; if (item.track || ingredient) map.set(id, { item: { ...item, id }, ingredient, start: 0, bought: 0, sold: 0, used: 0, found: 0, end: 0, net: 0 }) })
  for (const x of m.moves) { const u = map.get(x.itemId); if (!u || x.ts >= to) continue
    if (x.ts < from || x.reason === 'start') u.start += x.qty; else if (x.reason === 'buy') u.bought += x.qty; else u.net += x.qty }
  for (const s of m.valid) if (s.ts < to) for (const l of s.lines) { const u = map.get(l.itemId); if (!u) continue; if (s.ts < from) u.start -= l.qty; else u.sold += l.qty }
  const r = (n: number) => Math.round(n * 1000) / 1000 || 0
  return [...map.values()].map(({ net, ...u }) => ({ ...u, start: r(u.start), bought: r(u.bought), sold: r(u.sold), used: r(Math.max(0, -net)), found: r(Math.max(0, net)), end: r(u.start + u.bought + net - u.sold) }))
    .filter(u => u.bought || u.sold || u.used || u.found || (live.has(u.item.id) && (u.start || u.end)))
    .sort((a, b) => +b.ingredient - +a.ingredient || b.sold + b.used - a.sold - a.used || a.item.name.localeCompare(b.item.name, 'de'))
}
