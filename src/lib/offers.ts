import type { Cart, Cut } from './cart'
import type { Model } from './model'
import { addDays, dayStart, keyDay } from './stats'
import type { Item, Line, Offer, With } from './types'

const minutes = (t: string) => { const [h, m] = t.split(':').map(Number); return h * 60 + m }
const at = (day: number, min: number) => { const d = new Date(day); d.setHours(0, min); return d.getTime() }
/** Zeitfenster eines Tages. Endet die Aktion „vor“ dem Anfang, geht sie über Mitternacht. */
function slot(o: Offer, day: number): [number, number] {
  if (!o.start || !o.end) return [day, addDays(day, 1)]
  const a = minutes(o.start), b = minutes(o.end)
  return [at(day, a), at(b > a ? day : addDays(day, 1), b)]
}
export type When = { state: 'on' | 'soon' | 'over' | 'off'; from: number; to: number }
/** Läuft die Aktion gerade, kommt sie noch oder ist sie vorbei? from/to ist das laufende oder nächste Zeitfenster. */
export function when(o: Offer, now = Date.now()): When {
  const last = keyDay(o.until), first = keyDay(o.from)
  let [from, to] = slot(o, last)
  for (let d = Math.max(first, addDays(dayStart(now), -1)); d <= last; d = addDays(d, 1)) {
    const s = slot(o, d)
    if (now < s[1]) { [from, to] = s; break }
  }
  return { state: now >= to ? 'over' : o.off ? 'off' : now >= from ? 'on' : 'soon', from, to }
}
export const covers = (o: Offer, i: With<Item>) => o.scope === 'all' || (o.scope === 'cat' ? o.ids.includes(i.categoryId) : o.ids.includes(i.id))
export const percentOff = (c: number, pct: number) => Math.round(c * (100 - pct) / 100)
/** Preis mit dieser Aktion, nie teurer als normal. */
export const offerPrice = (o: Offer, price: number) => Math.min(price, o.kind === 'percent' ? percentOff(price, o.value) : o.value)

export interface Priced { price: number; offer?: With<Offer> }
/** Der günstigste Preis, der gerade gilt. Aktionen werden nicht zusammengezählt. */
export function priceNow(m: Model, i: With<Item>, now = Date.now()): Priced {
  let best: Priced = { price: i.price }
  for (const o of m.offers) if (covers(o, i) && when(o, now).state === 'on') { const p = offerPrice(o, i.price); if (p < best.price) best = { price: p, offer: o } }
  return best
}

export const lineSum = (l: Line) => l.price * l.qty - (l.off ?? 0)
export interface BonLine extends Line { key: string; unit: number /* Stückpreis mit Aktion oder eigenem Rabatt */; cut?: Cut }
export interface Bon { lines: BonLine[]; sub: number /* vor dem Rabatt auf den ganzen Bon */; total: number; off: number; stale: boolean }

/** Rechnet den Bon aus. Jeder Rabatt landet als Betrag auf den Zeilen, damit Statistik und Summe immer zusammenpassen. */
export function priceCart(m: Model, { lines: cart, cut }: Cart, now = Date.now()): Bon {
  const lines = cart.flatMap((c): BonLine[] => {
    const i = c.itemId ? m.items.find(x => x.id === c.itemId) : undefined
    if (c.itemId && !i) return []
    const price = i ? i.price : c.price!, p: Priced = i ? priceNow(m, i, now) : { price }
    const unit = !c.cut ? p.price : c.cut.kind === 'percent' ? percentOff(p.price, c.cut.value) : Math.min(price, c.cut.value)
    return [{ key: c.key, itemId: i?.id ?? '', name: i ? i.name : c.name!, qty: c.qty, price, cost: i?.cost ?? 0, off: (price - unit) * c.qty, unit, cut: c.cut, ...(p.offer && !c.cut ? { offer: p.offer.name } : {}) }]
  })
  const sub = lines.reduce((a, l) => a + lineSum(l), 0)
  // Ein fester Preis gilt nur für genau den Bon, für den er eingegeben wurde.
  const stale = cut?.kind === 'price' && cut.base !== sub
  const total = !cut || stale ? sub : cut.kind === 'percent' ? percentOff(sub, cut.value) : Math.min(sub, cut.value)
  let rest = sub - total, left = sub
  for (const l of lines) { // anteilig verteilen, auf den Cent genau
    const s = lineSum(l), part = left ? Math.round(rest * s / left) : 0
    l.off = (l.off ?? 0) + part; rest -= part; left -= s
  }
  return { lines, sub, total, off: sub - total, stale }
}
/** So wird eine Zeile im Verkauf gespeichert. */
export const saleLine = ({ itemId, name, qty, price, cost, off, offer }: BonLine): Line => ({ itemId, name, qty, price, cost, ...(off ? { off } : {}), ...(off && offer ? { offer } : {}) })
