import { fold } from './name'
import { ZUTATEN } from './types'
import type { Category, Debt, Expense, Item, Move, Offer, Order, Person, Row, Sale, Settings, Want, With } from './types'

export interface Model {
  settings: Settings
  categories: With<Category>[]
  items: With<Item>[] // was verkauft wird
  ingredients: With<Item>[] // Zutaten, werden nur verbraucht
  /** auch gelöschte Artikel, damit alte Verkäufe ihr Bild behalten */
  itemById: Map<string, With<Item>>
  sales: With<Sale>[] // neueste zuerst, Stornos inklusive
  valid: With<Sale>[] // ohne Stornos
  people: With<Person>[]
  debts: With<Debt>[]
  expenses: With<Expense>[]
  moves: With<Move>[]
  offers: With<Offer>[]
  wants: With<Want>[]
  orders: With<Order>[] // älteste zuerst, so wird abgearbeitet
  stock: Map<string, number>
  balance: Map<string, number>
}

/** Bestand und Schulden werden nie direkt gespeichert, sondern aus den Buchungen berechnet.
 *  So stimmen sie auch dann, wenn zwei Geräte gleichzeitig verkaufen. */
export function derive(all: Iterable<Row>): Model {
  const m: Model = {
    settings: { name: 'Mein Stand', currency: 'EUR', goal: 0, horizon: 3, limit: 1000 },
    categories: [], items: [], ingredients: [], itemById: new Map(), sales: [], valid: [], people: [], debts: [], expenses: [], moves: [], offers: [], wants: [], orders: [],
    stock: new Map(), balance: new Map(),
  }
  for (const r of all) {
    const v = { ...r.data, id: r.id }
    if (r.kind === 'item') m.itemById.set(r.id, v)
    if (r.deleted) continue
    if (r.kind === 'settings') m.settings = { ...m.settings, ...r.data }
    else if (r.kind === 'category') m.categories.push(v)
    else if (r.kind === 'item') (v.categoryId === ZUTATEN ? m.ingredients : m.items).push(v)
    else if (r.kind === 'sale') m.sales.push(v)
    else if (r.kind === 'person') m.people.push(v)
    else if (r.kind === 'debt') m.debts.push(v)
    else if (r.kind === 'expense') m.expenses.push(v)
    else if (r.kind === 'move') m.moves.push(v)
    else if (r.kind === 'offer') m.offers.push(v)
    else if (r.kind === 'want') m.wants.push(v)
    else if (r.kind === 'order') m.orders.push(v)
  }
  // „max“ und „Max“ sind ein Konto, auch wenn zwei Geräte sie gleichzeitig angelegt haben. Sonst gäbe es die Schuldengrenze doppelt.
  const byName = new Map<string, With<Person>>(), alias = new Map<string, string>()
  for (const p of m.people.sort((a, b) => (a.id < b.id ? -1 : 1))) {
    const k = fold(p.name), first = byName.get(k)
    if (first) { (first.also ??= []).push(p.id); alias.set(p.id, first.id) } else byName.set(k, p)
  }
  if (alias.size) {
    m.people = [...byName.values()]
    for (const x of [...m.sales, ...m.debts, ...m.orders]) if (x.personId && alias.has(x.personId)) x.personId = alias.get(x.personId)!
  }
  m.categories.sort((a, b) => a.sort - b.sort || a.name.localeCompare(b.name, 'de'))
  m.items.sort((a, b) => a.name.localeCompare(b.name, 'de'))
  m.ingredients.sort((a, b) => a.name.localeCompare(b.name, 'de'))
  m.people.sort((a, b) => a.name.localeCompare(b.name, 'de'))
  const byTime = (a: { ts: number }, b: { ts: number }) => b.ts - a.ts
  m.sales.sort(byTime); m.debts.sort(byTime); m.expenses.sort(byTime); m.moves.sort(byTime); m.wants.sort(byTime)
  // Kunde sagt ab, während der Verkäufer gerade anfängt: der stornierte Verkauf entscheidet
  const dead = new Set(m.sales.filter(s => s.void).map(s => s.id))
  m.orders = m.orders.map(o => (dead.has(o.saleId) && o.status !== 'no' ? { ...o, status: 'cancel' as const } : o)).sort((a, b) => a.ts - b.ts)
  // Eine Bestellung zählt bei dem Verkäufer, der sie angenommen hat
  const by = new Map(m.orders.filter(o => o.seller).map(o => [o.saleId, o.seller!]))
  if (by.size) for (const s of m.sales) s.seller ||= by.get(s.id)
  m.valid = m.sales.filter(s => !s.void)
  const bump = (map: Map<string, number>, k: string, n: number) => map.set(k, (map.get(k) ?? 0) + n)
  m.moves.forEach(x => bump(m.stock, x.itemId, x.qty))
  for (const s of m.valid) {
    s.lines.forEach(l => bump(m.stock, l.itemId, -l.qty))
    if (s.pay === 'tab' && s.personId) bump(m.balance, s.personId, s.total)
  }
  m.debts.forEach(d => bump(m.balance, d.personId, d.amount))
  return m
}
/** Viele Schulden: wird überall markiert, gesperrt wird niemand. */
export const heavy = (balance: number, limit: number) => balance > 0 && balance >= limit
