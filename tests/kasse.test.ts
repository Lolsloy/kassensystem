import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { makeCloud, type Cloud } from '../src/lib/cloud'
import { derive } from '../src/lib/model'
import { addDays, dayStart, forecasts, totals } from '../src/lib/stats'
import type { Row } from '../src/lib/types'
// @ts-ignore reines JS-Skript
import { startCloud } from '../scripts/local-cloud.mjs'
vi.stubGlobal('BroadcastChannel', class { postMessage() {} })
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
  it('liest Geldbeträge und sucht tolerant', () => {
    expect(['2,50', '2.5', '1.234,5', '1.234', '7', 'x'].map(parseMoney)).toEqual([250, 250, 123450, 123400, 700, null])
    expect(matches('Süße Waffel', 'waffel suss')).toBe(true)
  })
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
})
