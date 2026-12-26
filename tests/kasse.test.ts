import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { makeCloud, type Cloud } from '../src/lib/cloud'
import { derive, heavy } from '../src/lib/model'
import { addDays, costs, dayStart, forecasts, dayKey, hours, openDays, paidIn, perDay, perHour, sameTime, sellers, shopping, topItems, totals, usage, why } from '../src/lib/stats'
import type { Row } from '../src/lib/types'
// @ts-ignore reines JS-Skript
import { startCloud } from '../scripts/local-cloud.mjs'
vi.stubGlobal('BroadcastChannel', class { postMessage() {} })
vi.stubGlobal('localStorage', { getItem: () => null, setItem() {}, removeItem() {} })
const { align, merge } = await import('../src/lib/hq')
const { priceCart, saleLine, when } = await import('../src/lib/offers')
const { sellerName } = await import('../src/lib/name')
const { cleanCode } = await import('../src/lib/code')
const { after, historyOf, notices, summary } = await import('../src/lib/history')
const { search } = await import('../src/lib/search')
const { matches, parseMoney } = await import('../src/lib/format')

const id = () => crypto.randomUUID()
const mk = (kind: Row['kind'], data: any, i = id()): Row => ({ id: i, kind, data, deleted: false })
const now = new Date(2026, 5, 20, 15).getTime()
const cola = id(), max = id()
const item = mk('item', { name: 'Cola', categoryId: '', price: 250, cost: 80, track: true }, cola)
const sale = (day: number, qty: number, more = {}) => mk('sale', { ts: addDays(now, day), lines: [{ itemId: cola, name: 'Cola', qty, price: 250, cost: 80 }], total: qty * 250, pay: 'cash', ...more })
const stock = (qty: number, day = -30) => mk('move', { itemId: cola, qty, ts: addDays(now, day), reason: 'buy' })

describe('Berechnung', () => {
  it('Zutaten: Anfang, Nachkauf, Verbrauch und Ende gehen auf, auch in der Zentrale', () => {
    type Id = ReturnType<typeof id>; const mk1 = (unit: string, cid: Id, zid: Id) => [mk('item', { name: 'Cola', categoryId: '', price: 250, cost: 80, track: true }, cid), mk('item', { name: 'Mehl', categoryId: 'zutaten', price: 0, cost: 90, track: true, unit }, zid)]
    const mv = (itemId: string, qty: number, day: number, reason: string) => mk('move', { itemId, qty, ts: addDays(now, day), reason })
    const z = id(), rows = [...mk1('kg', cola, z), mv(z, 5, -4, 'start'), mv(z, -0.1, -3, 'use'), mv(z, -0.2, -3, 'use'), mv(z, 2.5, -1, 'buy'), mv(z, -3, 0, 'count'), mv(z, 9, 1, 'buy'), stock(20), sale(-3, 2), sale(-1, 3), sale(0, 4), sale(0, 1, { void: true }), mv(cola, -2, 0, 'count'), mv(cola, 10, 0, 'buy')]
    const m = derive(rows), day = dayStart(now), get = (x: typeof m, from: number, to: number) => new Map(usage(x, from, to).map(u => [u.item.name, u]))
    expect(m.items.map(i => i.name)).toEqual(['Cola']); expect(m.ingredients.map(i => i.name)).toEqual(['Mehl'])
    expect(forecasts(m, now).map(f => f.item.name)).toEqual(['Cola']) // Zutaten stören die Prognose nicht
    const u = get(m, addDays(day, -1), addDays(day, 1))
    expect(u.get('Mehl')).toMatchObject({ ingredient: true, start: 4.7, bought: 2.5, used: 3, sold: 0, end: 4.2 })
    expect(u.get('Cola')).toMatchObject({ ingredient: false, start: 18, bought: 10, sold: 7, used: 2, end: 19 })
    // angelegt im Zeitraum: war schon da, nicht nachgekauft
    expect(get(m, addDays(day, -5), addDays(day, 1)).get('Mehl')).toMatchObject({ start: 5, bought: 2.5, used: 3.3, end: 4.2 })
    expect(get(derive([...mk1('kg', cola, z), mv(z, 4, 0, 'count')]), day, addDays(day, 1)).get('Mehl')).toMatchObject({ used: 0, found: 4, end: 4 })
    // zweiter Stand: gleiche Zutat wird addiert, andere Einheit bleibt getrennt, Prognose stimmt weiter
    const c2 = id(), z2 = id(), z3 = id(), two = [...mk1('kg', c2, z2), mk('item', { name: 'Mehl', categoryId: 'zutaten', price: 0, cost: 0, track: true, unit: 'Packungen' }, z3), mv(z2, 1, 0, 'buy'), mv(z3, 7, 0, 'buy'), mv(c2, 6, -9, 'buy'), mk('sale', { ts: addDays(now, -1), lines: [{ itemId: c2, name: 'Cola', qty: 3, price: 250, cost: 80 }], total: 750, pay: 'cash' })]
    const stalls = align([{ id: 'a', code: '', name: 'A', model: m }, { id: 'b', code: '', name: 'B', model: derive(two) }]), all = usage(merge(stalls), addDays(day, -1), addDays(day, 1))
    expect(all.filter(x => x.ingredient).map(x => [x.item.unit, x.bought]).sort()).toEqual([['Packungen', 7], ['kg', 3.5]]); expect(all.find(x => x.item.name === 'Cola')!.sold).toBe(10)
    const f = (x: typeof m) => forecasts(x, now).map(({ item: _, ...rest }) => rest); expect(f(stalls[1].model)).toEqual(f(derive(two)))
  })
  it('Bestand, Plus und Schulden stimmen, Storno nimmt alles zurück', () => {
    const rows = [item, stock(20), sale(0, 2), sale(0, 3, { pay: 'tab', personId: max }), sale(0, 4, { pay: 'tab', personId: max, void: true }),
      mk('debt', { personId: max, amount: -250, ts: now }), mk('expense', { amount: 100, note: 'Eis', ts: now })]
    const m = derive(rows)
    expect(m.stock.get(cola)).toBe(15)
    expect(m.balance.get(max)).toBe(500)
    const t = totals(m, dayStart(now), addDays(dayStart(now), 1))
    expect(t).toMatchObject({ revenue: 1250, goods: 400, expenses: 100, plus: 750, count: 2, pieces: 5 })
  })
  it('Ausgaben einzeln: verkaufte Ware und Eingetragenes, Nachkauf zählt nicht doppelt', () => {
    const w = id(), m = derive([item, stock(20), stock(24, 0), mk('item', { name: 'Wasser', categoryId: '', price: 100, cost: 0, track: true }, w), sale(0, 2), sale(0, 4, { void: true }), sale(-1, 3),
      mk('sale', { ts: now, lines: [{ itemId: w, name: 'Wasser', qty: 1, price: 100, cost: 0 }], total: 100, pay: 'cash' }), mk('expense', { amount: 500, note: 'Mehl', ts: now })])
    const from = dayStart(now), to = addDays(from, 1), c = costs(m, from, to), t = totals(m, from, to)
    expect(c.sold.map(x => [x.name, x.qty, x.cost, x.noCost])).toEqual([['Cola', 2, 160, 0], ['Wasser', 1, 0, 1]])
    expect(c.paid.map(x => x.note)).toEqual(['Mehl']); expect(c.bought.map(x => [x.item.name, x.qty, x.cost])).toEqual([['Cola', 24, 1920]])
    expect(c.sold.reduce((a, x) => a + x.cost, 0)).toBe(t.goods); expect(t.plus).toBe(600 - 160 - 500)
  })
  it('Prognose lernt aus Verkaufstagen und ignoriert Ruhetage', () => {
    const f = forecasts(derive([item, stock(55), sale(-1, 10), sale(-8, 10), sale(-15, 10)]), now)[0]
    expect(f).toMatchObject({ stock: 25, perDay: expect.closeTo(10), daysLeft: expect.closeTo(2.5), learned: 3, level: 'bald', buy: 5 })
  })
  it('neue Tage zählen mehr, Schwankung gibt Reserve', () => {
    const f = forecasts(derive([item, stock(40), sale(-1, 20), sale(-2, 10)]), now)[0]
    expect(f.perDay).toBeGreaterThan(15)
    expect(f.buy).toBeGreaterThan(Math.ceil(f.perDay * 3) - 10)
    expect(f.level).toBe('knapp')
  })
  it('leer und ohne Erfahrung', () => {
    expect(forecasts(derive([item]), now)[0]).toMatchObject({ level: 'leer', buy: 0 })
    expect(forecasts(derive([item, stock(5)]), now)[0]).toMatchObject({ level: 'neu', buy: 0 })
  })
  it('Konto: Guthaben wird aufgebraucht und rutscht dann in Schulden', () => {
    const pay = mk('debt', { personId: max, amount: -1000, ts: now }), buy = (q: number) => sale(0, q, { pay: 'tab', personId: max })
    expect(derive([pay, buy(2)]).balance.get(max)).toBe(-500)
    expect(derive([pay, buy(4)]).balance.get(max)).toBe(0)
    const m = derive([pay, buy(6)])
    expect(m.balance.get(max)).toBe(500)
    expect(totals(m, dayStart(now), addDays(dayStart(now), 1)).revenue).toBe(1500) // Einzahlung ist kein Umsatz
    expect(paidIn(m, dayStart(now), addDays(dayStart(now), 1))).toBe(1000)
  })
  it('Zentrale zählt gleichnamige Artikel verschiedener Stände zusammen', () => {
    const other = id()
    const B = [mk('item', { ...item.data, name: 'cola ' }, other), mk('sale', { ts: now, lines: [{ itemId: other, name: 'cola', qty: 4, price: 300, cost: 80 }], total: 1200, pay: 'card' })]
    const stalls = align([{ id: 'a', code: '', name: 'A', model: derive([item, sale(0, 2)]) }, { id: 'b', code: '', name: 'B', model: derive(B) }])
    const top = topItems(merge(stalls), dayStart(now), addDays(dayStart(now), 1))
    expect(top).toHaveLength(1)
    expect(top[0]).toMatchObject({ qty: 6, revenue: 1700 })
    expect(cleanCode('abcde fghjk-lmnpq99')).toBe('ABCDE-FGHJK-LMNPQ')
  })
  const until = (n: number) => mk('settings', { name: 'S', until: dayKey(addDays(now, n)) })
  it('Stand mit letztem Tag: kauft nur noch bis zum Schluss', () => {
    const m = derive([item, stock(55), sale(-1, 10), sale(-8, 10), sale(-15, 10), until(3)])
    expect(m.settings.limit).toBe(1000)
    expect(openDays(m.settings, now)).toBe(4)
    expect(shopping(m, 4, now).soon[0].f.buy).toBe(15) // 4 Tage zu 10, 25 sind da
    const today = derive([item, stock(55), sale(-1, 10), sale(-8, 10), sale(0, 10), until(0)])
    expect(shopping(today, 1, now)).toMatchObject({ soon: [], skip: [{ no: 'Reicht bis zum Schluss' }] })
    expect(openDays({ until: dayKey(addDays(now, -1)) }, now)).toBe(0)
  })
  it('ausverkaufte Tage senken den Bedarf nicht', () => {
    const other = mk('sale', { ts: addDays(now, -1), lines: [{ itemId: '', name: 'x', qty: 1, price: 1, cost: 0 }], total: 1, pay: 'cash' })
    const s = shopping(derive([item, stock(20), sale(-4, 10), sale(-3, 10), { ...other, id: id(), data: { ...other.data, ts: addDays(now, -2) } }, other]), 3, now)
    expect(s.out[0].f).toMatchObject({ perDay: expect.closeTo(10), buy: 30 })
    expect(s.gain).toBe(30 * 170)
    const loss = derive([{ ...item, data: { ...item.data, cost: 300 } }, stock(10), sale(-1, 10)])
    expect(shopping(loss, 3, now)).toMatchObject({ out: [], skip: [{ no: expect.stringContaining('kein Plus') }] })
  })
  it('Gründe ergeben zusammen genau den Unterschied', () => {
    const d = dayStart(now), m = derive([item, sale(-1, 10), sale(-2, 6), sale(0, 3), mk('expense', { amount: 900, note: 'x', ts: now - 1000 })])
    const w = why(m, { span: 1, from: d, to: addDays(d, 1) }, now + 1)
    expect(w.diff).toBe(3 * 170 - 900 - 8 * 170)
    expect(w.parts[0].amount + w.costs).toBe(w.diff)
  })
  it('Uhrzeiten: Schnitt pro Verkaufstag, viel und wenig', () => {
    const at = (day: number, h: number, q: number) => sale(0, q, { ts: new Date(addDays(dayStart(now), day)).setHours(h, 30) })
    const h = hours(derive([item, at(-1, 10, 2), at(-1, 12, 6), at(0, 10, 2), at(0, 13, 2)]), addDays(dayStart(now), -6), addDays(dayStart(now), 1))!
    expect(h.curve.map(c => c.revenue)).toEqual([500, 0, 750, 250])
    expect(h).toMatchObject({ days: 2, best: { hour: 12 }, worst: { hour: 11 }, first: 630, last: 780 })
  })
  it('Uhrzeit-Filter: jeder Verkauf zählt in genau einem Zeitraum, auch über Mitternacht und mehrere Tage', () => {
    const d = dayStart(now), at = (day: number, h: number, min = 0) => new Date(addDays(d, day)).setHours(h, min, 0, 0), s = (ts: number, q: number) => sale(0, q, { ts })
    const m = derive([item, s(at(-1, 19), 5), s(at(-1, 9), 40), s(at(0, 10), 1), s(at(0, 17, 59), 2), s(at(0, 18), 4), s(at(0, 23, 50), 8), s(at(1, 1, 30), 16), mk('expense', { amount: 300, note: 'x', ts: at(0, 18, 5) })])
    const sum = (a: number, b: number) => totals(m, a, b).pieces
    expect([sum(d, at(0, 18)), sum(at(0, 18), addDays(d, 1)), sum(d, addDays(d, 1))]).toEqual([3, 12, 15])
    expect(totals(m, at(0, 18), at(0, 19)).expenses).toBe(300); expect(totals(m, d, at(0, 18)).expenses).toBe(0)
    const a = at(0, 18), b = at(1, 2), night = perHour(m, a, b)
    expect(night.map(x => x.revenue)).toEqual([1000, 0, 0, 0, 0, 2000, 0, 4000]); expect(new Date(night.at(-1)!.from).getHours()).toBe(1)
    expect(hours(m, a, b)).toMatchObject({ days: 1, first: 18 * 60, last: 25 * 60 + 30, best: { hour: 25 } })
    expect(perDay(m, at(-1, 12), at(0, 18)).map(x => x.revenue)).toEqual([5 * 250, 3 * 250])
    expect(sameTime(m, a, addDays(d, 1))).toEqual([[at(-1, 18), d]])
    expect(why(m, { span: 1, from: a, to: addDays(d, 1) }, addDays(now, 9)).base.revenue).toBe(1250) // nur gestern Abend, nicht gestern früh
  })
  const offer = (d: object) => mk('offer', { name: 'Aktion', scope: 'all', ids: [], kind: 'percent', value: 20, from: '2026-06-20', until: '2026-06-20', ...d })
  const T = (h: number, min = 0, day = 20) => new Date(2026, 5, day, h, min).getTime()
  it('Aktion gilt nur in ihrem Zeitfenster, auch über Mitternacht', () => {
    const st = (d: object, t: number) => when(offer(d).data, t).state
    const w = { start: '16:00', end: '18:00' }
    expect([T(15, 59), T(16), T(17, 59), T(18)].map(t => st(w, t))).toEqual(['soon', 'on', 'on', 'over'])
    expect(st({ ...w, off: true }, T(17))).toBe('off')
    const two = { ...w, until: '2026-06-21' }
    expect([T(19), T(17, 0, 21), T(18, 0, 21)].map(t => st(two, t))).toEqual(['soon', 'on', 'over'])
    const night = { start: '22:00', end: '02:00' }
    expect([T(1), T(23), T(1, 30, 21), T(2, 0, 21)].map(t => st(night, t))).toEqual(['soon', 'on', 'on', 'over'])
    expect([T(0), T(23, 59), T(0, 0, 21)].map(t => st({}, t))).toEqual(['on', 'on', 'over'])
  })
  it('Preise: günstigste Aktion, eigener Rabatt, neuer Bonpreis, auf den Cent verteilt', () => {
    const tea = mk('item', { name: 'Tee', categoryId: 'heiss', price: 100, cost: 20, track: false })
    const lines = [{ key: 'a', itemId: cola, qty: 3 }, { key: 'b', itemId: tea.id, qty: 1 }, { key: 'c', itemId: '', qty: 1, name: 'Tüte', price: 33 }]
    const m = derive([item, tea, offer({}), offer({ name: 'Cola-Stunde', scope: 'item', ids: [cola], kind: 'price', value: 100 }), offer({ kind: 'price', value: 900 })])
    const a = priceCart(m, { lines, cut: null }, now)
    expect(a.lines.map(l => [l.unit, l.off, l.offer])).toEqual([[100, 450, 'Cola-Stunde'], [80, 20, 'Aktion'], [33, 0, undefined]])
    expect([a.sub, a.total]).toEqual([413, 413])
    for (const value of [0, 1, 200, 399, 412]) {
      const b = priceCart(m, { lines, cut: { kind: 'price', value, base: 413 } }, now), L = b.lines.map(saleLine)
      expect(L.reduce((x, l) => x + l.price * l.qty - (l.off ?? 0), 0)).toBe(value)
      expect(b.total).toBe(value)
      const t = topItems(derive([mk('sale', { ts: now, lines: L, total: b.total, pay: 'cash' })]), 0, now + 1)
      expect(t.reduce((x, l) => x + l.revenue, 0)).toBe(value)
    }
    expect(priceCart(m, { lines, cut: { kind: 'percent', value: 10 } }, now)).toMatchObject({ total: 372, off: 41 })
    // Bon hat sich geändert: der feste Preis gilt nicht mehr
    expect(priceCart(m, { lines: lines.slice(1), cut: { kind: 'price', value: 200, base: 413 } }, now)).toMatchObject({ total: 113, off: 0, stale: true })
    const own = priceCart(m, { lines: [{ ...lines[0], cut: { kind: 'price', value: 50 } }], cut: null }, now)
    expect(own).toMatchObject({ total: 150 }); expect(own.lines[0].offer).toBeUndefined()
  })
  it('ein Konto pro Name: doppelt angelegte Personen teilen sich Schulden und Grenze', () => {
    const [a, b] = ['a', 'b'].map(x => mk('person', { name: x === 'a' ? 'Max' : ' MAX ' }, x as any))
    const rows = [b, a, item, sale(0, 2, { pay: 'tab', personId: 'a' }), sale(0, 2, { pay: 'tab', personId: 'b' }), mk('debt', { personId: 'b', amount: -100, ts: now })]
    const m = derive(rows)
    expect(m.people).toMatchObject([{ id: 'a', name: 'Max', also: ['b'] }])
    expect(m.balance.get('a')).toBe(900)
    expect(rows[4].data.personId).toBe('b') // gespeicherte Daten bleiben unberührt
    expect(derive(rows).balance.get('a')).toBe(900)
  })
  it('Verkäufer bleiben dieselben, egal wie sie ihren Namen schreiben', () => {
    const m = derive([item, sale(0, 1, { seller: 'Ahmed' }), sale(0, 2, { seller: 'ahmed ' }), sale(0, 3, { seller: 'Lukas' })])
    expect(sellers(m, 0, now + 1).map(x => [x.name.toLowerCase(), x.count, x.items])).toEqual(expect.arrayContaining([['ahmed', 2, [['Cola', 3]]], ['lukas', 1, [['Cola', 3]]]]))
    expect([sellerName(m, ' LUKAS '), sellerName(m, 'Lukas  K')]).toEqual(['Lukas', 'Lukas K'])
  })
  it('Suche findet trotz Tippfehlern das Richtige und nicht alles', () => {
    const items = ['Döner', 'Pizza Margherita', 'Cola', 'Cola Zero', 'Eistee Pfirsich', 'Süße Waffel', 'Hamburger', 'Pommes', 'Wasser', 'Ayran', 'Kaffee', 'Tee']
    const f = (q: string) => search(items, q, x => x)
    for (const [q, want] of [['DÖNER', 'Döner'], ['doener', 'Döner'], ['dönner', 'Döner'], ['donr', 'Döner'], ['piza', 'Pizza Margherita'], ['pitza', 'Pizza Margherita'], ['magarita', 'Pizza Margherita'], ['kola', 'Cola'], ['cloa', 'Cola'], ['eis tee', 'Eistee Pfirsich'], ['pfirsch', 'Eistee Pfirsich'], ['wafel', 'Süße Waffel'], ['hambruger', 'Hamburger'], ['pomes', 'Pommes'], ['airan', 'Ayran'], ['kafe', 'Kaffee'], ['zero kola', 'Cola Zero']]) expect([q, f(q)[0]]).toEqual([q, want])
    expect(f('cola')).toEqual(['Cola', 'Cola Zero']); expect(f('pomes')).toEqual(['Pommes']); expect(f('')).toEqual(items)
    for (const q of ['xyz', 'schnitzel', 'q', '!!!']) expect([q, f(q)]).toEqual([q, []])
    const people = ['Lukas Huber', 'Ahmed Yılmaz', 'Eva Klein', 'Mohammed Ali', 'Maria Schmidt'], p = (q: string) => search(people, q, x => x)
    for (const [q, want] of [['LUKAS', 'Lukas Huber'], ['lucas', 'Lukas Huber'], ['lukaz hubr', 'Lukas Huber'], ['huber lukas', 'Lukas Huber'], ['achmed', 'Ahmed Yılmaz'], ['yilmaz', 'Ahmed Yılmaz'], ['muhamed', 'Mohammed Ali'], ['schmitt', 'Maria Schmidt'], ['klien', 'Eva Klein']]) expect([q, p(q)]).toEqual([q, [want]])
  })
  it('liest Geldbeträge und sucht tolerant', () => {
    expect(['2,50', '2.5', '1.234,5', '1.234', '7', 'x'].map(parseMoney)).toEqual([250, 250, 123450, 123400, 700, null])
    expect(matches('Süße Waffel', 'waffel suss')).toBe(true)
  })
})

it('Motiv ausschneiden: Hintergrund mit Verlauf weg, Motiv und Loch-Farbe bleiben', async () => {
  const { mask } = await import('../src/lib/sticker')
  const w = 60, px = new Uint8ClampedArray(w * w * 4)
  for (let i = 0; i < w * w; i++) { const x = i % w, y = (i / w) | 0, d = Math.hypot(x - 30, y - 30); px.set(d < 8 ? [240, 240, 240, 255] : d < 18 ? [200, 60, 40, 255] : [235 - y / 3, 236 - y / 3, 240 - y / 3, 255], i * 4) }
  const m = mask(px, w, w, 45)
  expect([m[0], m[59 * 60 + 59], m[30 * 60 + 30], m[30 * 60 + 15]]).toEqual([0, 0, 1, 1])
  expect(m.reduce((a, b) => a + b, 0)).toBeGreaterThan(950)
})

describe('Datenbank (echtes Postgres mit supabase/setup.sql)', () => {
  let c: any, a: Cloud
  beforeAll(async () => { c = await startCloud(); a = makeCloud(c.url, 'x')! })
  afterAll(() => c?.stop())
  const s1 = id(), s2 = id()
  it('zwei Stände bleiben getrennt, Änderungen kommen an', async () => {
    await a.create(s1, 'AAAAA-AAAAA'); await a.create(s1, 'aaaaaaaaaa'); await a.create(s2, 'BBBBB-BBBBB')
    await a.push('AAAAA-AAAAA', [item, stock(5)])
    await a.push('BBBBB-BBBBB', [{ ...item, data: { name: 'Fremd' } }])
    const p = await a.pull('AAAAA-AAAAA', 0)
    expect(p.stand).toBe(s1)
    expect(p.rows.map(r => r.rev)).toEqual([1, 2])
    expect(p.rows[0].data.name).toBe('Cola')
    await a.push('AAAAA-AAAAA', [{ ...item, deleted: true }])
    const q = await a.pull('AAAAA-AAAAA', 2)
    expect(q.rows).toHaveLength(1)
    expect(q.rows[0]).toMatchObject({ rev: 3, deleted: true })
  })
  it('große Mengen kommen in Seiten', async () => {
    for (let i = 0; i < 3; i++) await a.push('BBBBB-BBBBB', Array.from({ length: 200 }, () => stock(1)))
    const p = await a.pull('BBBBB-BBBBB', 0)
    expect([p.rows.length, p.more]).toEqual([400, true])
    const q = await a.pull('BBBBB-BBBBB', p.rows.at(-1)!.rev)
    expect([q.rows.length, q.more]).toEqual([201, false])
  })
  it('Zutaten bleiben vor Kunden verborgen und lassen sich nicht bestellen', async () => {
    const S = id(), C = 'ZZZZZ-ZZZZZ', mehl = id(), brot = id(); await a.create(S, C)
    await a.push(C, [mk('settings', { name: 'Z', currency: 'EUR', orders: true }, S), mk('item', { name: 'Mehl', categoryId: 'zutaten', price: 0, cost: 90, track: true, unit: 'kg' }, mehl), mk('move', { itemId: mehl, qty: 2.5, ts: 1, reason: 'start' }), mk('item', { name: 'Brot', categoryId: '', price: 200, cost: 0, track: false }, brot)])
    const s = await a.shop(S, '') as any; expect(s.items.map((i: any) => i.name)).toEqual(['Brot']); expect(JSON.stringify(s)).not.toMatch(/Mehl|zutaten/i)
    const t = (await a.shopLogin(S, 'Ida', 'Wolf', '1111')).id!
    await expect(a.shopOrder(S, t, id(), [{ id: mehl, qty: 1 }], '', 0)).rejects.toThrow('item_gone')
    await a.shopOrder(S, t, id(), [{ id: brot, qty: 1 }], '', 200)
  })
  it('Versteckter Artikel: Kunden sehen und bestellen ihn nicht, nach dem Zeigen wieder', async () => {
    const S = id(), C = 'VVVVV-VVVVV', brot = id(), tee = id(), B = { name: 'Brot', categoryId: '', price: 200, cost: 0, track: false }; await a.create(S, C)
    const put = (hidden?: boolean) => a.push(C, [mk('item', { ...B, hidden }, brot)]), names = async () => (await a.shop(S, '') as any).items.map((i: any) => i.name)
    await a.push(C, [mk('settings', { name: 'V', currency: 'EUR', orders: true }, S), mk('item', { ...B, name: 'Tee' }, tee)]); await put()
    const t = (await a.shopLogin(S, 'Ida', 'Wolf', '1111')).id!, tag = (await a.shop(S, '')).tag
    expect(await names()).toEqual(['Brot', 'Tee'])
    await put(true); expect(await names()).toEqual(['Tee']); expect((await a.shop(S, tag)).tag).not.toBe(tag)
    await expect(a.shopOrder(S, t, id(), [{ id: tee, qty: 1 }, { id: brot, qty: 1 }], '', 400)).rejects.toThrow('item_gone')
    expect((await a.pull(C, 0)).rows.find(r => r.id === brot)!.deleted).toBe(false)
    await put(false); expect(await names()).toEqual(['Brot', 'Tee']); await a.shopOrder(S, t, id(), [{ id: brot, qty: 1 }], '', 200)
  })
  it('Bestellen: Preis und Vorrat prüft die Datenbank, gebucht wird aufs Konto', async () => {
    const S = id(), C = 'QQQQQ-QQQQQ', pizza = id(), geheim = id(), cat = id()
    await a.create(S, C)
    const set = (more = {}) => a.push(C, [mk('settings', { name: 'Baraka', currency: 'EUR', limit: 1000, ...more }, S)])
    await expect(a.shop(S, '')).rejects.toThrow('no_shop')
    await set()
    const day = dayKey(Date.now())
    await a.push(C, [mk('category', { name: 'Essen', color: '#e2572b', sort: 0 }, cat), mk('item', { name: 'Pizza', categoryId: cat, price: 300, cost: 110, track: true }, pizza), mk('item', { name: 'Wasser', categoryId: '', price: 100, cost: 20, track: false }, geheim), mk('move', { itemId: pizza, qty: 6, ts: 1, reason: 'buy' })])
    const model = async () => { const rows = new Map<string, Row>(); for (const r of (await a.pull(C, 0)).rows) rows.set(r.id, r); return derive(rows.values()) }
    await expect(a.shopLogin(S, 'Max', 'Müller', '1234')).rejects.toThrow('shop_closed')
    await set({ orders: true })
    const shop = await a.shop(S, '') as any
    expect(shop).toMatchObject({ name: 'Baraka', open: true }); expect(shop.items[0]).toMatchObject({ name: 'Pizza', price: 300, full: 300, left: null })
    expect(JSON.stringify(shop)).not.toMatch(/cost|:\s*"?110\b/)
    expect(await a.shop(S, shop.tag)).toEqual({ tag: shop.tag })
    // Name: groß/klein und Umlaute egal, neu nur einmal
    expect(await a.shopLogin(S, 'Max', 'Müller')).toEqual({ next: 'new' }); expect((await model()).people).toHaveLength(0)
    await expect(a.shopLogin(S, 'Max', '', '1234')).rejects.toThrow('bad_name')
    for (const bad of ['123', '12345', 'abcd', '12 4', '1234\n']) await expect(a.shopLogin(S, 'Max', 'Müller', bad)).rejects.toThrow('bad_pin')
    const me = (await a.shopLogin(S, ' max ', 'Müller', '0427')).id!, pMe = (await model()).people[0].id
    expect(await a.shopLogin(S, 'MAX', 'MÜLLER')).toEqual({ next: 'pin' })
    expect((await a.shopLogin(S, 'MAX', 'MULLER', '0427')).id).toBe(me)
    // Die Nummer des Kontos reicht nicht zum Anmelden, und der Code taucht beim Verkäufer nirgends auf
    expect(me).not.toBe(pMe); await expect(a.shopMe(S, pMe)).rejects.toThrow('no_person')
    const seen = JSON.stringify((await a.pull(C, 0)).rows); expect(seen).not.toContain('0427'); expect(seen).not.toContain(me)
    // Bestellen
    const o1 = id(), order = (oid: string, qty: number, total: number, note = '') => a.shopOrder(S, me, oid, [{ id: pizza, qty }], note, total)
    await expect(order(id(), 51, 15300)).rejects.toThrow('item_gone')
    await expect(order(id(), 1, 1)).rejects.toThrow('price_changed')
    await expect(order(id(), -1, -300)).rejects.toThrow('item_gone')
    await expect(a.shopOrder(S, me, id(), [{ id: pizza, qty: 3 }, { id: pizza, qty: -2 }], '', 300)).rejects.toThrow('item_gone')
    await expect(a.shopOrder(S, id(), id(), [{ id: pizza, qty: 1 }], '', 300)).rejects.toThrow('no_person')
    await order(o1, 2, 600, ' ohne Käse '); await order(o1, 2, 600)
    let m = await model()
    expect(m.orders).toHaveLength(1); expect(m.orders[0]).toMatchObject({ no: 1, name: 'max Müller', note: 'ohne Käse', status: 'new', total: 600 })
    expect(m.balance.get(pMe)).toBe(600); expect(m.stock.get(pizza)).toBe(4); expect(m.valid[0]).toMatchObject({ pay: 'tab', total: 600, id: m.orders[0].saleId })
    const mine = await a.shopMe(S, me)
    expect(mine.name).toBe('max Müller'); expect(mine.balance).toBe(600); expect(mine.orders[0]).toMatchObject({ status: 'new', lines: [{ name: 'Pizza', qty: 2 }] }); expect(JSON.stringify(mine)).not.toContain('cost')
    // Absagen storniert die Schulden, aber nur solange niemand angefangen hat
    const { id: _, ...data } = m.orders[0]
    await a.push(C, [mk('order', { ...data, status: 'making' }, o1)])
    expect((await a.shopMe(S, me)).orders[0].status).toBe('making')
    await expect(a.shopCancel(S, me, o1)).rejects.toThrow('too_late')
    await a.push(C, [mk('order', { ...data, status: 'new' }, o1)])
    const eva = (await a.shopLogin(S, 'Eva', 'Klein', '1111')).id!, pEva = (await model()).people.find(p => p.name === 'Eva Klein')!.id
    await expect(a.shopCancel(S, eva, o1)).rejects.toThrow('bad_order')
    expect((await a.shopMe(S, eva)).orders).toEqual([])
    await a.shopCancel(S, me, o1)
    m = await model(); expect(m.balance.get(pMe) ?? 0).toBe(0); expect(m.stock.get(pizza)).toBe(6); expect(m.orders[0].status).toBe('cancel')
    // Überschreibt der Verkäufer die Absage gleichzeitig, bleibt sie abgesagt
    await a.push(C, [mk('order', { ...data, status: 'making' }, o1)])
    expect((await model()).orders[0].status).toBe('cancel'); expect((await a.shopMe(S, me)).orders[0].status).toBe('cancel')
    // Schulden steigen einfach weiter, aber der Vorrat reicht nicht doppelt
    await order(id(), 3, 900)
    const both = await Promise.allSettled([order(id(), 2, 600), order(id(), 2, 600)])
    expect(both.filter(x => x.status === 'fulfilled')).toHaveLength(1)
    m = await model(); expect(m.balance.get(pMe)).toBe(1500); expect(heavy(1500, m.settings.limit)).toBe(true); expect(heavy(900, 1000)).toBe(false)
    await a.push(C, [mk('move', { itemId: pizza, qty: 0, ts: 2, reason: 'count' })])
    expect(((await a.shop(S, '')) as any).items[0].left).toBe(1)
    await expect(a.shopOrder(S, eva, id(), [{ id: pizza, qty: 2 }], '', 600)).rejects.toThrow('sold_out')
    // Aktion gilt auch für Kunden, gleicher Preis wie in der Kasse
    const { id: _w, ...happy } = { id: '', name: 'Happy', scope: 'cat', ids: [cat], kind: 'percent', value: 15, from: day, until: day }
    await a.push(C, [mk('offer', happy)])
    m = await model()
    const bon = priceCart(m, { lines: [{ key: 'x', itemId: pizza, qty: 1 }], cut: null })
    expect(((await a.shop(S, '')) as any).items[0]).toMatchObject({ price: bon.total, full: 300, offer: 'Happy' })
    await a.shopOrder(S, eva, id(), [{ id: pizza, qty: 1 }, { id: geheim, qty: 2 }], '', bon.total + 200)
    m = await model(); expect(m.valid.find(s => s.personId === pEva)!.lines[0]).toMatchObject({ name: 'Pizza', price: 300, off: 45, offer: 'Happy', cost: 110 })
    // Doppelte Konten zählen zusammen
    const twin = id(); await a.push(C, [mk('person', { name: 'EVA klein' }, twin), mk('debt', { personId: twin, amount: 500, ts: 1 })])
    expect((await model()).balance.get(m.people.find(p => p.name === 'Eva Klein')!.id) ?? (await model()).balance.get(twin)).toBe(bon.total + 700)
    // Verlauf: gleicher Inhalt wie in der Kasse, nur eigene Einträge, nichts Internes
    const at = { making: 5, ready: 6 }, evaOrder = (await model()).orders.find(o => o.name === 'Eva Klein')!, { id: _eo, ...ed } = evaOrder, eo = _eo as ReturnType<typeof id>
    await a.push(C, [mk('order', { ...ed, status: 'ready', at, seller: 'Ahmed' }, eo), mk('debt', { personId: pEva, amount: -200, ts: Date.now() + 5, note: 'geheime Notiz', seller: 'Ahmed' }), mk('sale', { ts: Date.now() + 9, lines: [{ itemId: geheim, name: 'Wasser', qty: 1, price: 100, cost: 20 }], total: 100, pay: 'tab', personId: twin, seller: 'Lukas' })])
    m = await model()
    const pid = m.people.find(x => x.name.toLowerCase() === 'eva klein')!.id, h = await a.shopHistory(S, eva), own1 = historyOf(m, pid), meNow = await a.shopMe(S, eva)
    expect(h.map(e => [e.id, e.type, e.amount, e.status])).toEqual(own1.map(e => [e.id, e.type, e.amount, e.status])); expect(h.map(e => e.type)).toEqual(['sale', 'debt', 'order', 'debt'])
    expect(JSON.stringify(h)).not.toMatch(/cost|geheime|Ahmed|Lukas|Müller/)
    expect(meNow.balance).toBe(m.balance.get(pid)); expect([...after(h, meNow.balance).values()].at(-1)).toBe(500); expect(summary(h)).toMatchObject({ count: 2, paid: 200 })
    expect(notices(h, String).map(n => n.title)).toEqual(expect.arrayContaining(['200 eingezahlt', `Bestellung ${evaOrder.no} ist fertig`]))
    const maxLog = await a.shopHistory(S, me); expect(maxLog.filter(e => e.status === 'cancel').every(e => e.amount === 0)).toBe(true); expect(maxLog.reduce((x, e) => x + e.amount, 0)).toBe((await a.shopMe(S, me)).balance)
    await expect(a.shopHistory(S, id())).rejects.toThrow('no_person'); await expect(a.shopHistory(s1, eva)).rejects.toThrow('no_person')
    // Verkäufer: wer wem wie viel aufgeschrieben hat
    const by = sellers(m, 0, Date.now() + 99999), ah = by.find(x => x.name === 'Ahmed')!, lu = by.find(x => x.name === 'Lukas')!
    expect(ah.owed).toEqual([[m.people.find(x => x.id === pid)!.name, evaOrder.total]]); expect(ah).toMatchObject({ tab: evaOrder.total, paid: 200, count: 1 }); expect(lu.items).toEqual([['Wasser', 1]])
    // Über 10 € auf einmal ist erlaubt
    await a.shopOrder(S, eva, id(), [{ id: geheim, qty: 25 }], '', 2500); expect((await a.shopMe(S, eva)).orders[0].total).toBe(2500)
    await set({ orders: false }); await expect(a.shopOrder(S, eva, id(), [{ id: geheim, qty: 1 }], '', 100)).rejects.toThrow('shop_closed')
    for (const q of [`select public.kasse_put('${S}', '${id()}', 'debt', '{}')`, `select public.kasse_shop_who('${S}', '${me}')`, `select * from public.kasse_shop_stock('${S}')`, `select public.kasse_shop_ids('${S}', 'Eva Klein')`, `select * from public.kasse_pins`, `delete from public.kasse_pins`, `select public.kasse_pin_hash('${me}', '1')`])
      await expect(c.db.query(q)).rejects.toThrow('permission denied')
  })
  it('Kunden-Code: Sperre, Zurücksetzen, Konten ohne Code', async () => {
    const S = id(), C = 'PPPPP-PPPPP', old = id(); await a.create(S, C)
    await a.push(C, [mk('settings', { name: 'X', currency: 'EUR', orders: true }, S), mk('person', { name: 'Ali Kaya' }, old), mk('debt', { personId: old, amount: 700, ts: 1 })])
    const log = (pin?: string) => a.shopLogin(S, 'ali', 'KAYA', pin), wrong = async (n: number) => { let r; for (let i = 0; i < n; i++) r = await log('9999'); return r }
    // Schon vom Verkäufer angelegt: Code festlegen, Schulden sind da
    expect(await log()).toEqual({ next: 'set' }); const t = (await log('5555')).id!; expect((await a.shopMe(S, t)).balance).toBe(700)
    expect(await log('9999')).toEqual({ next: 'wrong', left: 4 }); expect(await wrong(3)).toEqual({ next: 'wrong', left: 1 })
    expect(await log('9999')).toEqual({ next: 'locked', minutes: 10 }); expect((await log('5555')).next).toBe('locked'); expect((await log()).next).toBe('locked')
    expect((await a.shopMe(S, t)).name).toBe('Ali Kaya') // wer schon drin ist, bleibt drin
    const db = async (q: string) => { await c.db.exec('reset role'); await c.db.query(q); await c.db.exec('set role anon') }, wait = () => db('update public.kasse_pins set locked_until = now()')
    await wait(); expect(await wrong(5)).toEqual({ next: 'locked', minutes: 20 }) // jedes Mal länger
    await wait(); expect((await log('5555')).id).toBe(t); expect(await log('9999')).toEqual({ next: 'wrong', left: 4 })
    // gleichzeitig raten hilft nicht
    const many = await Promise.all(Array.from({ length: 20 }, (_, i) => log(String(1000 + i)))); expect(many.filter(r => r.next === 'wrong')).toHaveLength(3)
    // Zurücksetzen: nur mit dem richtigen Stand-Code, danach gilt die alte Anmeldung nicht mehr
    await expect(a.pinReset('AAAAA-BBBBB', old)).rejects.toThrow('bad_code'); await a.create(id(), 'OOOOO-OOOOO'); expect(await a.pinReset('OOOOO-OOOOO', old)).toBe(false)
    expect((await a.shopMe(S, t)).balance).toBe(700)
    expect(await a.pinReset(C, old)).toBe(true); expect(await a.pinReset(C, old)).toBe(false)
    await expect(a.shopMe(S, t)).rejects.toThrow('no_person'); expect(await log()).toEqual({ next: 'set' })
    const t2 = (await log('0000')).id!; expect(t2).not.toBe(t)
    await a.push(C, [mk('person', { name: 'Ali Demir' }, old)]); expect((await a.shopMe(S, t2)).name).toBe('Ali Demir') // Umbenennen behält den Code
    await a.push(C, [{ ...mk('person', { name: 'Ali Demir' }, old), deleted: true }]); await expect(a.shopMe(S, t2)).rejects.toThrow('no_person')
  })
  it('Zeitfenster der Aktionen: Datenbank und Kasse rechnen gleich', async () => {
    const S = id(), it1 = id(), day = '2026-06-20', tz = process.env.TZ
    await a.create(S, 'RRRRR-RRRRR'); process.env.TZ = 'Europe/Berlin'
    try {
      for (const o of [{ start: '14:00', end: '16:00' }, { start: '22:00', end: '02:00' }, {}, { start: '10:00', end: '10:00' }] as any[]) {
        const row = mk('offer', { name: 'A', scope: 'item', ids: [it1], kind: 'price', value: 100, from: day, until: day, ...o })
        await a.push('RRRRR-RRRRR', [row])
        for (let h = -3; h < 40; h += 1.5) {
          const t = Date.UTC(2026, 5, 19, 22) + h * 3600000
          await c.db.exec('reset role'); const r = await c.db.query(`select public.kasse_shop_price('${S}', '${it1}', '{"price":300}', to_timestamp(${t / 1000})) as p`); await c.db.exec('set role anon')
          expect([o, h, Number(r.rows[0].p.price)]).toEqual([o, h, when({ ...row.data }, t).state === 'on' ? 100 : 300])
        }
        await a.push('RRRRR-RRRRR', [{ ...row, deleted: true }])
      }
    } finally { if (tz === undefined) delete process.env.TZ; else process.env.TZ = tz }
  })
  it('ohne richtigen Code kommt niemand hinein', async () => {
    await expect(a.pull('CCCCC-CCCCC', 0)).rejects.toThrow('bad_code')
    await expect(a.push('CCCCC-CCCCC', [item])).rejects.toThrow('bad_code')
    await expect(a.create(s1, 'CCCCC-CCCCC')).rejects.toThrow('bad_code')
    await expect(a.create(id(), 'kurz')).rejects.toThrow('code_too_short')
    await expect(c.db.query('select * from public.kasse_rows')).rejects.toThrow('permission denied')
    await expect(c.db.query('select * from public.kasse_stands')).rejects.toThrow('permission denied')
  })
  it('nach Code-Wechsel gilt der alte nicht mehr', async () => {
    await a.changeCode('AAAAA-AAAAA', 'DDDDD-DDDDD')
    await expect(a.pull('AAAAA-AAAAA', 0)).rejects.toThrow('bad_code')
    expect((await a.pull('DDDDD-DDDDD', 0)).stand).toBe(s1)
  })
  it('Zentrale sieht nur ihre Stände und verwaltet die Codes', async () => {
    const H = 'HHHHH-HHHHH-HHHHH', X = 'XXXXX-XXXXX-XXXXX'
    await expect(c.db.query("select public.kasse_hq_create('AAAAA-AAAAA-AAAAA')")).rejects.toThrow('permission denied')
    const own = async (q: string) => { await c.db.exec('reset role'); try { return await c.db.query(q) } finally { await c.db.exec('set role anon') } }
    await own(`select public.kasse_hq_create('${H}')`); await own(`select public.kasse_hq_create('${X}')`)
    expect(await a.hqList(H)).toEqual([])
    expect(await a.hqAdd(H, 'DDDDD-DDDDD')).toBe(s1)
    await a.hqAdd(H, 'BBBBB-BBBBB'); await a.hqAdd(H, 'BBBBB-BBBBB')
    expect((await a.hqList(H)).map(s => s.stand)).toEqual([s1, s2])
    expect((await a.hqPull(H, s1, 0)).rows.length).toBe(2)
    // fremde Zentrale kommt an nichts
    await expect(a.hqAdd(X, 'DDDDD-DDDDD')).rejects.toThrow('has_hq')
    await expect(a.hqPull(X, s1, 0)).rejects.toThrow('not_yours')
    await expect(a.hqNewCode(X, s1, 'FFFFF-FFFFF')).rejects.toThrow('not_yours')
    await expect(a.hqList('DDDDD-DDDDD')).rejects.toThrow('bad_hq')
    // Helfer können den Code nicht mehr ändern, die Zentrale schon
    await expect(a.changeCode('DDDDD-DDDDD', 'FFFFF-FFFFF')).rejects.toThrow('has_hq')
    await a.hqNewCode(H, s1, 'FFFFF-FFFFF')
    await expect(a.pull('DDDDD-DDDDD', 0)).rejects.toThrow('bad_code')
    expect((await a.pull('FFFFF-FFFFF', 0)).stand).toBe(s1)
    expect((await a.hqList(H))[0].code).toBe('FFFFF-FFFFF')
    await a.hqRemove(X, s1)
    expect(await a.hqList(H)).toHaveLength(2)
    await a.hqRemove(H, s2)
    expect(await a.hqList(H)).toHaveLength(1)
    // Neue Stände kommen von selbst in die Zentrale, alte beim nächsten Abgleich
    const s3 = id(), s4 = id()
    await a.create(s3, 'KKKKK-KKKKK')
    expect((await a.hqList(H)).map(s => s.stand)).toContain(s3)
    await own(`insert into public.kasse_stands (id, code_hash) values ('${s4}', public.kasse_hash('LLLLL-LLLLL'))`)
    await a.pull('LLLLL-LLLLL', 0)
    expect((await a.hqList(H)).find(s => s.stand === s4)?.code).toBe('LLLLL-LLLLL')
    await a.hqRemove(H, s3); await a.pull('KKKKK-KKKKK', 0)
    expect((await a.hqList(H)).map(s => s.stand)).not.toContain(s3)
    // Löschen: nur die eigene Zentrale, danach ist alles weg und andere Stände bleiben
    await expect(a.hqDelete(X, s4)).rejects.toThrow('not_yours')
    await a.push('LLLLL-LLLLL', [mk('person', { name: 'Max' })])
    await a.hqDelete(H, s4)
    await expect(a.pull('LLLLL-LLLLL', 0)).rejects.toThrow('bad_code')
    expect((await own(`select count(*)::int as n from public.kasse_rows where stand_id = '${s4}'`)).rows[0].n).toBe(0)
    expect((await a.pull('FFFFF-FFFFF', 0)).rows.length).toBe(2)
    // Icon zeichnen: zählen darf nur die Edge Function
    await expect(c.db.query(`select public.kasse_icon_use('FFFFF-FFFFF')`)).rejects.toThrow('permission denied')
    // Sicherungen: Zurückholen bringt Geändertes, Gelöschtes und Neues auf den alten Stand, und die Geräte bekommen es
    const F = 'FFFFF-FFFFF', p1 = mk('person', { name: 'Eva' }), want = mk('want', { name: 'Ketchup', ts: 1 })
    await a.push(F, [p1, want, mk('offer', { name: 'x' })])
    await own('select public.kasse_backup_all()'); await own('select public.kasse_backup_all()')
    const [b1, ...rest] = await a.hqBackups(H, s1)
    expect(rest).toEqual([]); expect(b1).toMatchObject({ people: 1 })
    const before = (await a.pull(F, 0)).rows, rev = before.at(-1)!.rev, late = sale(0, 1)
    await a.push(F, [{ ...p1, data: { name: 'Falsch' } }, { ...want, deleted: true }, late])
    await expect(a.hqRestore(X, s1, b1.id)).rejects.toThrow('not_yours')
    await expect(a.hqBackups(X, s1)).rejects.toThrow('not_yours')
    await a.hqRestore(H, s1, b1.id)
    const changed = (await a.pull(F, rev + 3)).rows
    expect(changed).toHaveLength(3)
    expect(changed.find(r => r.id === late.id)!.deleted).toBe(true)
    const strip = (rows: any[]) => rows.filter(r => !r.deleted).map(({ rev: _, ...r }) => r).sort((x, y) => (x.id < y.id ? -1 : 1))
    expect(strip((await a.pull(F, 0)).rows)).toEqual(strip(before))
    expect(await a.hqBackups(H, s1)).toHaveLength(2) // vorher gesichert
    for (let i = 0; i < 12; i++) { await a.push(F, [p1]); await a.hqBackupNow(H, s1) }
    expect(await a.hqBackups(H, s1)).toHaveLength(10)
    await expect(c.db.query('select * from public.kasse_backups')).rejects.toThrow('permission denied')
    await expect(c.db.query('select public.kasse_backup_all()')).rejects.toThrow('permission denied')
    await a.hqChangeCode(H, 'JJJJJ-JJJJJ-JJJJJ')
    await expect(a.hqList(H)).rejects.toThrow('bad_hq')
    await expect(c.db.query('select * from public.kasse_hq_stands')).rejects.toThrow('permission denied')
    await expect(c.db.query('select * from public.kasse_codes')).rejects.toThrow('permission denied')
    await expect(c.db.query("select public.kasse_hq_id('x')")).rejects.toThrow('permission denied')
  })
})
it('Gezeichnetes Icon freistellen: Magenta, Schatten und Löcher weg, Rot, Rosa, Lila und Weiß bleiben', async () => {
  const { key } = await import('../src/lib/sticker')
  const w = 40, px = new Uint8ClampedArray(w * w * 4)
  const box = (x: number, y: number, s: number, c: number[]) => { for (let j = y; j < y + s; j++) for (let i = x; i < x + s; i++) px.set([...c, 255], (j * w + i) * 4) }
  box(0, 0, w, [250, 20, 245])
  box(10, 5, 10, [225, 30, 60]); box(20, 5, 10, [250, 150, 200]); box(10, 15, 10, [120, 50, 190]); box(20, 15, 10, [250, 245, 250])
  box(18, 13, 4, [250, 20, 245]) // Loch
  box(12, 25, 8, [150, 5, 115]) // Schatten
  const m = key(px, w, w)!, at = (x: number, y: number) => m[y * w + x]
  expect([at(12, 8), at(27, 8), at(12, 20), at(27, 20)]).toEqual([1, 1, 1, 1])
  expect([at(2, 2), at(19, 14), at(15, 28)]).toEqual([0, 0, 0])
  px.fill(255)
  expect(key(px, w, w)).toBeNull()
})
