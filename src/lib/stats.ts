import type { Model } from './model'
import type { Item, Sale, With } from './types'

export const DAY = 86400000
export const dayStart = (t: number) => { const d = new Date(t); d.setHours(0, 0, 0, 0); return d.getTime() }
/** Tage über den Kalender verschieben, damit die Zeitumstellung nichts verrutscht. */
export const addDays = (t: number, n: number) => { const d = new Date(t); d.setDate(d.getDate() + n); return d.getTime() }

const goods = (s: Sale) => s.lines.reduce((a, l) => a + l.cost * l.qty, 0)

export interface Totals { revenue: number; goods: number; expenses: number; plus: number; count: number; pieces: number; cash: number; card: number; tab: number }
export function totals(m: Model, from: number, to: number): Totals {
  const t: Totals = { revenue: 0, goods: 0, expenses: 0, plus: 0, count: 0, pieces: 0, cash: 0, card: 0, tab: 0 }
  for (const s of m.valid) if (s.ts >= from && s.ts < to) {
    t.revenue += s.total; t.goods += goods(s); t.count++; t[s.pay] += s.total
    t.pieces += s.lines.reduce((a, l) => a + l.qty, 0)
  }
  for (const e of m.expenses) if (e.ts >= from && e.ts < to) t.expenses += e.amount
  t.plus = t.revenue - t.goods - t.expenses
  return t
}

export interface Bucket { from: number; to: number; revenue: number; plus: number }
export function perDay(m: Model, from: number, to: number): Bucket[] {
  const out: Bucket[] = []
  for (let d = from; d < to; d = addDays(d, 1)) { const t = totals(m, d, addDays(d, 1)); out.push({ from: d, to: addDays(d, 1), revenue: t.revenue, plus: t.plus }) }
  return out
}
export function perHour(m: Model, day: number): Bucket[] {
  const sales = m.valid.filter(s => s.ts >= day && s.ts < addDays(day, 1))
  if (!sales.length) return []
  const h = sales.map(s => new Date(s.ts).getHours())
  const lo = Math.min(...h), hi = Math.max(...h)
  return Array.from({ length: hi - lo + 1 }, (_, i) => {
    const d = new Date(day); d.setHours(lo + i)
    const inHour = sales.filter(s => new Date(s.ts).getHours() === lo + i)
    const revenue = inHour.reduce((a, s) => a + s.total, 0)
    return { from: d.getTime(), to: d.getTime() + 3600000, revenue, plus: revenue - inHour.reduce((a, s) => a + goods(s), 0) }
  })
}

export interface Top { itemId: string; name: string; qty: number; revenue: number; plus: number }
export function topItems(m: Model, from: number, to: number): Top[] {
  const map = new Map<string, Top>()
  for (const s of m.valid) if (s.ts >= from && s.ts < to) for (const l of s.lines) {
    const key = l.itemId || 'frei'
    const t = map.get(key) ?? { itemId: l.itemId, name: m.itemById.get(l.itemId)?.name ?? l.name, qty: 0, revenue: 0, plus: 0 }
    t.qty += l.qty; t.revenue += l.qty * l.price; t.plus += l.qty * (l.price - l.cost)
    map.set(key, t)
  }
  return [...map.values()].sort((a, b) => b.qty - a.qty || b.revenue - a.revenue)
}

export type Level = 'leer' | 'knapp' | 'bald' | 'gut' | 'neu'
export interface Forecast {
  item: With<Item>; stock: number; perDay: number; daysLeft: number; hoursLeft: number | null
  buy: number; learned: number; level: Level
}

/** Prognose aus der Erfahrung: Durchschnitt je Verkaufstag, neuere Tage zählen mehr (Faktor 0,85 pro Tag zurück).
 *  Verkaufstage sind nur Tage mit Verkäufen, Ruhetage verfälschen also nichts.
 *  Der heutige Tag zählt erst mit, wenn er den Schnitt übertrifft oder noch keine Erfahrung da ist. */
export function forecasts(m: Model, now = Date.now()): Forecast[] {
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
  const order: Level[] = ['leer', 'knapp', 'bald', 'gut', 'neu']

  return m.items.filter(i => i.track).map((item): Forecast => {
    const stock = m.stock.get(item.id) ?? 0
    const mine = past.filter(d => d >= (first.get(item.id) ?? Infinity)).map(d => days.get(d)!.get(item.id) ?? 0)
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
    const horizon = m.settings.horizon
    const buy = Math.max(0, Math.ceil(perDay * horizon + spread * Math.sqrt(horizon) - Math.max(0, stock) - 1e-9))
    const level: Level = stock <= 0 ? 'leer' : !learned ? 'neu' : daysLeft <= 1 || (hoursLeft ?? 9) <= 2 ? 'knapp' : daysLeft < horizon ? 'bald' : 'gut'
    return { item, stock, perDay, daysLeft, hoursLeft, buy: level === 'gut' ? 0 : buy, learned, level }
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

export function sellers(m: Model, from: number, to: number) {
  const map = new Map<string, { name: string; revenue: number; count: number }>()
  for (const s of m.valid) if (s.ts >= from && s.ts < to) {
    const k = s.seller ?? '', x = map.get(k) ?? { name: k, revenue: 0, count: 0 }
    x.revenue += s.total; x.count++; map.set(k, x)
  }
  return [...map.values()].sort((a, b) => b.revenue - a.revenue)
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
