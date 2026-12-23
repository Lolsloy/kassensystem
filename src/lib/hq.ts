import { useSyncExternalStore } from 'react'
import { cleanCode, newCode } from './code'
import { same } from './format'
import { derive, type Model } from './model'
import { cloud, explain, getSnapshot, setMeta } from './store'
import { ZUTATEN, type Category, type Item, type Row } from './types'

// Die Zentrale: ein Admin-Key, alle Stände. Sie liest nur mit und verwaltet die Stand-Codes.
export interface Stall { id: string; code: string; name: string; model: Model }
export interface Hq { name: string; code: string | null; stalls: Stall[]; loaded: boolean; error: string; at: number /* letzter geglückter Abgleich */ }
const KEY = 'kasse-zentrale'
const data = new Map<string, { rows: Map<string, Row>; since: number; model: Model }>()
const NAME = 'kasse-admin'
let hq: Hq = { name: localStorage.getItem(NAME) ?? '', code: localStorage.getItem(KEY), stalls: [], loaded: false, error: '', at: 0 }
const subs = new Set<() => void>()
const emit = (c: Partial<Hq>) => { hq = { ...hq, ...c }; subs.forEach(f => f()) }
export const useHq = () => useSyncExternalStore(f => { subs.add(f); return () => { subs.delete(f) } }, () => hq)
const need = () => { if (!cloud) throw new Error('Die Cloud ist nicht eingerichtet.'); return cloud }
const call = async <T,>(p: Promise<T>) => { try { return await p } catch (e) { throw new Error(explain(e)) } }

function setCode(code: string | null) {
  if (code) localStorage.setItem(KEY, code); else localStorage.removeItem(KEY)
  data.clear()
  emit({ code, stalls: [], loaded: false, error: '' })
}
export async function openHq(name: string, input: string) {
  const code = cleanCode(input)
  await call(need().hqList(code))
  localStorage.setItem(NAME, name)
  emit({ name })
  setCode(code)
  await refresh()
}
export const closeHq = () => setCode(null)

let running: Promise<void> | null = null
export const refresh = () => (running ??= load().finally(() => { running = null }))
async function load() {
  const code = hq.code
  if (!code || !cloud) return
  try {
    const list = await cloud.hqList(code)
    let changed = list.length !== hq.stalls.length || list.some((s, i) => s.code !== hq.stalls[i].code || s.stand !== hq.stalls[i].id)
    await Promise.all(list.map(async ({ stand }) => {
      let d = data.get(stand)
      if (!d) { d = { rows: new Map(), since: 0, model: derive([]) }; data.set(stand, d); changed = true }
      let fresh = false
      for (let more = true; more;) {
        const p = await cloud!.hqPull(code, stand, d.since)
        more = p.more
        for (const r of p.rows) { d.rows.set(r.id, r); d.since = r.rev; fresh = true }
      }
      if (fresh) { d.model = derive(d.rows.values()); changed = true }
    }))
    if (hq.code !== code) return
    emit({ at: Date.now(), error: '' })
    if (changed || !hq.loaded) emit({ loaded: true, error: '', stalls: list.map(s => ({ id: s.stand, code: s.code, model: data.get(s.stand)!.model, name: data.get(s.stand)!.model.settings.name })) })
  } catch (e) { if (hq.code === code) emit({ error: explain(e) }) }
}

export async function addStall(standCode: string) { await call(need().hqAdd(hq.code!, cleanCode(standCode))); await refresh() }
export async function removeStall(id: string) { await call(need().hqRemove(hq.code!, id)); data.delete(id); await refresh() }
/** Endgültig: der Stand und alles darin ist danach aus der Datenbank weg. */
export async function deleteStall(id: string) { await call(need().hqDelete(hq.code!, id)); data.delete(id); await refresh() }
export const listBackups = (id: string) => call(need().hqBackups(hq.code!, id))
export const backupNow = (id: string) => call(need().hqBackupNow(hq.code!, id))
/** Der Stand sieht danach aus wie zum Zeitpunkt der Sicherung. Vorher wird der jetzige Zustand gesichert. */
export async function restoreBackup(id: string, backup: number) { await call(need().hqRestore(hq.code!, id, backup)); await refresh() }
/** Sicherung eines Standes. Wird sie später geladen, legt die Kasse ihn mit demselben Code neu an. */
export const stallBackup = (s: Stall) => JSON.stringify({ app: 'kasse', version: 1, meta: { standId: s.id, code: s.code, since: 0, registered: false, demo: false, seller: '' }, rows: [...data.get(s.id)!.rows.values()] })
export async function setPerson(s: Stall, id: string, deleted: boolean) {
  const also = s.model.people.find(p => p.id === id)?.also ?? []
  const rows = [id, ...also].flatMap(i => { const r = data.get(s.id)?.rows.get(i); return r ? [{ id: i, kind: 'person' as const, data: r.data, deleted }] : [] })
  if (!rows.length) return
  await call(need().push(s.code, rows))
  await refresh()
}
export async function renewStallCode(id: string) {
  const next = newCode()
  await call(need().hqNewCode(hq.code!, id, next))
  if (getSnapshot().meta?.standId === id) await setMeta({ code: next })
  await refresh()
}
export async function renewHqCode() {
  const next = newCode() + '-' + newCode().slice(0, 5)
  await call(need().hqChangeCode(hq.code!, next))
  localStorage.setItem(KEY, next)
  emit({ code: next })
}
/** Neuer Stand, auf Wunsch mit Kategorien und Artikeln eines vorhandenen (ohne Bestand). */
export async function createStall(name: string, copyFrom: string, open: { from?: string; until?: string } = {}) {
  const id = crypto.randomUUID(), code = newCode(), c = need()
  const src = hq.stalls.find(s => s.id === copyFrom)?.model
  const mk = (kind: Row['kind'], d: object, rid: string = crypto.randomUUID()): Row => ({ id: rid, kind, data: d, deleted: false })
  const cats = new Map(src?.categories.map(x => [x.id, crypto.randomUUID() as string]))
  const strip = <T extends { id: string }>({ id: _, ...d }: T) => d
  const rows = [
    mk('settings', { currency: 'EUR', goal: 0, horizon: 3, limit: 1000, ...src?.settings, name, from: open.from, until: open.until }, id),
    ...(src ? src.categories.map(x => mk('category', strip<Category & { id: string }>(x), cats.get(x.id)))
      : [['Softdrinks', 'cup-with-straw', '#2f8fd8'], ['Essen', 'hamburger', '#e2572b'], ['Süßspeisen', 'waffle', '#d6478f']].map(([n, icon, color], sort) => mk('category', { name: n, icon, color, sort }))),
    ...([...src?.items ?? [], ...src?.ingredients ?? []].map(x => mk('item', { ...strip<Item & { id: string }>(x), categoryId: x.categoryId === ZUTATEN ? ZUTATEN : cats.get(x.categoryId) ?? '' }))),
  ]
  await call((async () => {
    await c.create(id, code)
    for (let i = 0; i < rows.length; i += 40) await c.push(code, rows.slice(i, i + 40))
    await c.hqAdd(hq.code!, code)
  })())
  await refresh()
}

/** Fasst Stände zusammen. Artikel mit gleichem Namen gelten als derselbe Artikel. */
export function align(stalls: Stall[]): Stall[] {
  // 2 kg Mehl und 3 Packungen Mehl sind nicht dasselbe, eine Zutat ist kein Artikel
  const known: { id: string; name: string; kind: string }[] = [], kindOf = (i: Item) => (i.categoryId === ZUTATEN ? 'z:' + (i.unit ?? '') : '')
  return stalls.map(s => {
    const map = new Map<string, string>()
    s.model.itemById.forEach(i => {
      let k = known.find(x => x.kind === kindOf(i) && same(x.name, i.name))
      if (!k) known.push(k = { id: i.id, name: i.name, kind: kindOf(i) })
      map.set(i.id, k.id)
    })
    const sales = s.model.sales.map(x => ({ ...x, lines: x.lines.map(l => ({ ...l, itemId: map.get(l.itemId) ?? '' })) }))
    const moves = s.model.moves.map(x => ({ ...x, itemId: map.get(x.itemId) ?? x.itemId })), own = <T extends { id: string }>(l: T[]) => l.map(i => ({ ...i, id: map.get(i.id)! })), stock = new Map<string, number>()
    s.model.stock.forEach((q, i) => { const k = map.get(i) ?? i; stock.set(k, (stock.get(k) ?? 0) + q) })
    return { ...s, model: { ...s.model, moves, stock, items: own(s.model.items), ingredients: own(s.model.ingredients), sales, valid: sales.filter(x => !x.void), itemById: new Map([...s.model.itemById].map(([id, i]) => [map.get(id)!, i])) } }
  })
}
export function merge(stalls: Stall[]): Model {
  const m = derive([])
  for (const { model } of stalls) {
    m.sales.push(...model.sales); m.valid.push(...model.valid); m.expenses.push(...model.expenses); m.debts.push(...model.debts); m.people.push(...model.people); m.moves.push(...model.moves); m.items.push(...model.items); m.ingredients.push(...model.ingredients)
    model.itemById.forEach((i, id) => { if (!m.itemById.has(id)) m.itemById.set(id, i) })
    m.settings.goal += model.settings.goal
  }
  const by = (a: { ts: number }, b: { ts: number }) => b.ts - a.ts
  m.sales.sort(by); m.valid.sort(by); m.expenses.sort(by); m.debts.sort(by)
  m.settings.currency = stalls[0]?.model.settings.currency ?? 'EUR'
  return m
}
