import { addDays, dayStart } from './stats'
import type { Kind, Kinds, Line, Row } from './types'
type Mk = <K extends Kind>(kind: K, data: Kinds[K], id?: string) => Row
/** Erfundene Daten zum Ausprobieren: 16 Verkaufstage eines Standes. */
export function demo(mk: Mk): Row[] {
  let seed = 7
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  const cats = ([['Softdrinks', 'cup-with-straw', '#2f8fd8'], ['Essen', 'hamburger', '#e2572b'], ['Süßspeisen', 'waffle', '#d6478f'], ['Heißes', 'hot-beverage', '#8a5a3c']] as const)
    .map(([name, icon, color], sort) => mk('category', { name, icon, color, sort }))
  const items = ([
    ['Cola', 0, 'cup-with-straw', 250, 70, 9, 1.4], ['Eistee', 0, 'beverage-box', 250, 80, 6, 4], ['Wasser', 0, 'potable-water', 150, 30, 7, 6], ['Limo', 0, 'tropical-drink', 280, 90, 4, 2.2],
    ['Hotdog', 1, 'hot-dog', 400, 140, 8, 0.6], ['Pommes', 1, 'french-fries', 350, 90, 10, 3.4], ['Burger', 1, 'hamburger', 650, 260, 5, 2.4], ['Brezel', 1, 'pretzel', 220, 70, 6, 5],
    ['Waffel', 2, 'waffle', 350, 80, 9, 1.8], ['Muffin', 2, 'cupcake', 200, 65, 5, 4], ['Crêpe', 2, 'pancakes', 380, 90, 6, 7], ['Donut', 2, 'doughnut', 220, 75, 5, 0],
    ['Kaffee', 3, 'hot-beverage', 230, 40, 8, 5], ['Tee', 3, 'teacup-without-handle', 200, 25, 4, 9],
  ] as const).map(([name, c, icon, price, cost, rate, left]) => ({ rate, left, row: mk('item', { name, categoryId: cats[c].id, icon, price, cost, track: true }) }))
  const people = ['Alex Berger', 'Mia Schuster', 'Jonas Weber', 'Familie Huber', 'Sam Köhler'].map(name => mk('person', { name }))
  const today = dayStart(Date.now()), out: Row[] = [], sold = new Map<string, number>()
  for (let back = 18; back >= 0; back--) {
    if (back === 4 || back === 11) continue // Ruhetage
    const day = addDays(today, -back), weekend = [0, 6].includes(new Date(day).getDay()) ? 1.5 : 1
    const basket = items.flatMap(i => Array.from({ length: Math.round(i.rate * weekend * (0.7 + rnd() * 0.6) * (1.25 - back * 0.02)) }, () => i))
    while (basket.length) {
      const pick = Array.from({ length: 1 + Math.floor(rnd() * 3) }, () => basket.splice(Math.floor(rnd() * basket.length), 1)[0]).filter(Boolean)
      const d = new Date(day); d.setHours(10 + Math.floor((rnd() + rnd()) * 4.5), Math.floor(rnd() * 60))
      if (d.getTime() > Date.now()) continue
      const lines: Line[] = []
      for (const p of pick) {
        const l = lines.find(x => x.itemId === p.row.id)
        if (l) l.qty++; else lines.push({ itemId: p.row.id, name: p.row.data.name, qty: 1, price: p.row.data.price, cost: p.row.data.cost })
        sold.set(p.row.id, (sold.get(p.row.id) ?? 0) + 1)
      }
      const r = rnd(), pay = r < 0.72 ? 'cash' : r < 0.95 ? 'card' : 'tab'
      out.push(mk('sale', { ts: d.getTime(), lines, total: lines.reduce((a, l) => a + l.qty * l.price, 0), pay, ...(pay === 'tab' ? { personId: people[Math.floor(rnd() * 5)].id } : {}) }))
    }
    if (back % 6 === 0) out.push(mk('expense', { amount: 2500, note: 'Standgebühr', ts: day + 9 * 3600000 }))
  }
  items.forEach(i => out.push(mk('move', { itemId: i.row.id, qty: (sold.get(i.row.id) ?? 0) + Math.round(i.rate * i.left), ts: addDays(today, -19), reason: 'buy' })))
  out.push(mk('debt', { personId: people[1].id, amount: -500, ts: addDays(today, -2) }))
  out.push(mk('debt', { personId: people[3].id, amount: -5000, ts: addDays(today, -1), note: 'Im Voraus bezahlt' }))
  return [...cats, ...items.map(i => i.row), ...people, ...out]
}
