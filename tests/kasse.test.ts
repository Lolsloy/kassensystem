import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { makeCloud, type Cloud } from '../src/lib/cloud'
import { derive } from '../src/lib/model'
import { addDays, dayStart, forecasts, dayKey, hours, openDays, paidIn, sellers, shopping, topItems, totals, why } from '../src/lib/stats'
import type { Row } from '../src/lib/types'
// @ts-ignore reines JS-Skript
import { startCloud } from '../scripts/local-cloud.mjs'
vi.stubGlobal('BroadcastChannel', class { postMessage() {} })
vi.stubGlobal('localStorage', { getItem: () => null, setItem() {}, removeItem() {} })
const { align, merge } = await import('../src/lib/hq')
const { priceCart, saleLine, when } = await import('../src/lib/offers')
const { sellerName } = await import('../src/lib/name')
const { cleanCode } = await import('../src/lib/code')
const { matches, parseMoney } = await import('../src/lib/format')

const id = () => crypto.randomUUID()
const mk = (kind: Row['kind'], data: any, i = id()): Row => ({ id: i, kind, data, deleted: false })
const now = new Date(2026, 5, 20, 15).getTime()
const cola = id(), max = id()
const item = mk('item', { name: 'Cola', categoryId: '', price: 250, cost: 80, track: true }, cola)
const sale = (day: number, qty: number, more = {}) => mk('sale', { ts: addDays(now, day), lines: [{ itemId: cola, name: 'Cola', qty, price: 250, cost: 80 }], total: qty * 250, pay: 'cash', ...more })
const stock = (qty: number, day = -30) => mk('move', { itemId: cola, qty, ts: addDays(now, day), reason: 'buy' })

describe('Berechnung', () => {
  it('Bestand, Plus und Schulden stimmen, Storno nimmt alles zurück', () => {
    const rows = [item, stock(20), sale(0, 2), sale(0, 3, { pay: 'tab', personId: max }), sale(0, 4, { pay: 'tab', personId: max, void: true }),
      mk('debt', { personId: max, amount: -250, ts: now }), mk('expense', { amount: 100, note: 'Eis', ts: now })]
    const m = derive(rows)
    expect(m.stock.get(cola)).toBe(15)
    expect(m.balance.get(max)).toBe(500)
    const t = totals(m, dayStart(now), addDays(dayStart(now), 1))
    expect(t).toMatchObject({ revenue: 1250, goods: 400, expenses: 100, plus: 750, count: 2, pieces: 5 })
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
