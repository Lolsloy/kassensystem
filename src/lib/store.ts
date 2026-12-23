import { useSyncExternalStore } from 'react'
import { SUPABASE_KEY, SUPABASE_URL } from '../config'
import { makeCloud } from './cloud'
import { cleanCode, newCode } from './code'
import * as idb from './idb'
import { derive, type Model } from './model'
import { sellerName } from './name'
import type { Kind, Kinds, Row } from './types'

// Jede Änderung landet sofort auf dem Gerät (IndexedDB) und in einer Warteschlange.
// Der Abgleich schickt die Warteschlange an Supabase und holt, was andere Geräte geändert haben.
export interface Meta { standId: string; code: string; since: number; registered: boolean; demo: boolean; seller: string }
export type SyncState = 'local' | 'ok' | 'busy' | 'offline' | 'locked'
export interface Snapshot { ready: boolean; meta: Meta | null; model: Model; sync: SyncState; pending: number }

export const cloud = makeCloud(SUPABASE_URL, SUPABASE_KEY)
const rows = new Map<string, Row>()
const outbox = new Map<string, Row>()
let meta: Meta | null = null
let snap: Snapshot = { ready: false, meta: null, model: derive([]), sync: 'local', pending: 0 }
let dirty = false
const subs = new Set<() => void>()
const tabs = new BroadcastChannel('kasse')

function emit(change: Partial<Snapshot> = {}) {
  snap = { ...snap, ...change, meta, pending: outbox.size, model: dirty ? derive(rows.values()) : snap.model }
  dirty = false
  subs.forEach(f => f())
}
const subscribe = (f: () => void) => { subs.add(f); return () => { subs.delete(f) } }
export const useKasse = () => useSyncExternalStore(subscribe, () => snap)
export const getSnapshot = () => snap

let onError: (msg: string) => void = () => {}
export const setErrorHandler = (f: (msg: string) => void) => { onError = f }

function write(list: Row[]) {
  const queue = !meta?.demo
  for (const r of list) { rows.set(r.id, r); if (queue) outbox.set(r.id, r) }
  dirty = true
  emit()
  tabs.postMessage({ rows: list })
  idb.saveRows(list, queue).then(() => sync(), () => onError('Speichern auf diesem Gerät ging schief. Ist der Speicher voll?'))
}
const row = <K extends Kind>(kind: K, data: Kinds[K], id: string = crypto.randomUUID()): Row => ({ id, kind, data, deleted: false })

export function add<K extends Kind>(kind: K, data: Kinds[K]) { const r = row(kind, data); write([r]); return r.id }
export function patch<K extends Kind>(kind: K, id: string, change: Partial<Kinds[K]>) {
  const old = rows.get(id)
  if (old) write([{ id, kind, deleted: false, data: { ...old.data, ...change } }])
}
export function remove(...ids: string[]) {
  write(ids.flatMap(id => { const r = rows.get(id); return r ? [{ ...r, deleted: true }] : [] }))
}

const STARTER = [
  ['Softdrinks', 'cup-with-straw', '#2f8fd8'], ['Essen', 'hamburger', '#e2572b'], ['Süßspeisen', 'waffle', '#d6478f'],
] as const

export async function createStand(name: string, seller: string, demo?: (r: typeof row) => Row[], open: { from?: string; until?: string } = {}) {
  await reset()
  const standId = crypto.randomUUID()
  meta = { standId, code: newCode(), since: 0, registered: false, demo: !!demo, seller }
  await idb.saveMeta(meta)
  write([
    row('settings', { name, currency: 'EUR', goal: 0, horizon: 3, limit: 1000, ...open }, standId),
    ...(demo ? demo(row) : STARTER.map(([n, icon, color], sort) => row('category', { name: n, icon, color, sort }))),
  ])
  navigator.storage?.persist?.()
}

export async function joinStand(input: string, seller: string) {
  if (!cloud) throw new Error('Die Cloud ist noch nicht eingerichtet. Beitreten geht erst danach.')
  const code = cleanCode(input)
  const got: Row[] = []
  let since = 0, standId = ''
  try {
    for (let more = true; more;) {
      const p = await cloud.pull(code, since)
      standId = p.stand; more = p.more
      for (const { rev, ...r } of p.rows) { got.push(r); since = rev }
    }
  } catch (e) { throw new Error(explain(e)) }
  await reset()
  meta = { standId, code, since, registered: true, demo: false, seller: sellerName(derive(got), seller) }
  await idb.saveRows(got, false)
  await idb.saveMeta(meta)
  got.forEach(r => rows.set(r.id, r))
  dirty = true
  emit({ sync: 'ok' })
  navigator.storage?.persist?.()
}

export function explain(e: unknown) {
  const m = e instanceof Error ? e.message : String(e)
  if (m.includes('bad_code')) return 'Diesen Code gibt es nicht. Prüf ihn bitte noch mal.'
  if (m.includes('bad_hq')) return 'Dieser Admin-Key stimmt nicht. Prüf ihn bitte noch mal.'
  if (m.includes('has_hq')) return 'Den Code kann nur der Admin ändern. Frag ihn danach.'
  if (/fetch|network|load failed/i.test(m)) return 'Keine Verbindung. Bitte Internet prüfen und noch mal versuchen.'
  return 'Das hat nicht geklappt: ' + m
}

export async function setMeta(change: Partial<Meta>) {
  if (!meta) return
  meta = { ...meta, ...change }
  emit()
  await idb.saveMeta(meta)
}
/** Neuer Code: alle anderen Geräte müssen ihn einmal eintippen. */
export async function changeCode() {
  if (!meta) return
  const next = newCode()
  if (meta.registered && cloud) {
    try { await cloud.changeCode(meta.code, next) } catch (e) { throw new Error(explain(e)) }
  }
  await setMeta({ code: next })
}
export async function enterNewCode(input: string) {
  if (!cloud || !meta) return
  const code = cleanCode(input)
  try {
    const p = await cloud.pull(code, Number.MAX_SAFE_INTEGER)
    if (p.stand !== meta.standId) throw new Error('bad_code')
  } catch (e) { throw new Error(explain(e)) }
  await setMeta({ code })
  emit({ sync: 'busy' })
  sync()
}
async function reset() {
  await idb.wipe()
  rows.clear(); outbox.clear(); meta = null; dirty = true
}
export async function leave() { await reset(); tabs.postMessage({ reload: true }); emit({ sync: 'local' }) }

export const exportBackup = () => JSON.stringify({ app: 'kasse', version: 1, meta, rows: [...rows.values()] })
export async function importBackup(text: string) {
  let b: any
  try { b = JSON.parse(text) } catch { /* unten */ }
  if (b?.app !== 'kasse' || !b.meta?.standId || !Array.isArray(b.rows)) throw new Error('Das ist keine Sicherung aus dieser Kasse.')
  await reset()
  // Bei einem Stand in der Cloud gewinnt der Stand dort, sonst würden alte Preise neuere überschreiben.
  meta = { ...b.meta, since: 0 } as Meta
  await idb.saveRows(b.rows, !meta.demo && !meta.registered)
  await idb.saveMeta(meta)
  await boot()
}

let running = false, again = false
export async function sync() {
  if (!meta || meta.demo || !cloud) return
  if (running) { again = true; return }
  running = true
  const stand = meta.standId
  const here = () => meta?.standId === stand
  try {
    if (outbox.size) emit({ sync: 'busy' })
    if (!meta.registered) { await cloud.create(meta.standId, meta.code); if (!here()) return; await setMeta({ registered: true }) }
    while (outbox.size && here()) {
      const batch = [...outbox.values()].slice(0, 40)
      await cloud.push(meta.code, batch)
      if (!here()) return
      const done = batch.filter(r => outbox.get(r.id) === r).map(r => r.id)
      done.forEach(id => outbox.delete(id))
      await idb.dequeue(done)
      // Während des Löschens kann eine neuere Änderung dazugekommen sein: die bleibt in der Schlange.
      const kept = done.flatMap(id => outbox.get(id) ?? [])
      if (kept.length) await idb.saveRows(kept, true)
    }
    for (let more = true; more && here();) {
      const p = await cloud.pull(meta.code, meta.since)
      if (!here()) return
      more = p.more
      if (!p.rows.length) break
      const fresh = p.rows.filter(r => !outbox.has(r.id)).map(({ rev: _, ...r }) => r)
      fresh.forEach(r => rows.set(r.id, r))
      dirty = true
      await idb.saveRows(fresh, false)
      tabs.postMessage({ rows: fresh })
      await setMeta({ since: p.rows[p.rows.length - 1].rev })
    }
    emit({ sync: 'ok' })
  } catch (e) {
    const m = String(e)
    if (m.includes('bad_code')) emit({ sync: 'locked' })
    else { if (navigator.onLine) console.warn('Abgleich', e); emit({ sync: 'offline' }) }
  } finally {
    running = false
    if (again) { again = false; sync() }
  }
}

export async function boot() {
  const d = await idb.load()
  rows.clear(); outbox.clear()
  d.rows.forEach(r => rows.set(r.id, r))
  d.outbox.forEach(r => outbox.set(r.id, r))
  meta = d.meta ?? null
  dirty = true
  emit({ ready: true, sync: 'local' })
  sync()
}
export function startSync() {
  tabs.onmessage = e => {
    if (e.data.reload) return location.reload()
    e.data.rows.forEach((r: Row) => rows.set(r.id, r)); dirty = true; emit()
  }
  addEventListener('online', () => sync())
  document.addEventListener('visibilitychange', () => { if (!document.hidden) sync() })
  setInterval(() => { if (!document.hidden) sync() }, 5000)
}
