import type { Row } from './types'
type StoreName = 'rows' | 'outbox' | 'meta'
let dbp: Promise<IDBDatabase> | undefined
const open = () => (dbp ??= new Promise((ok, bad) => {
  const r = indexedDB.open('kasse', 1)
  r.onupgradeneeded = () => {
    r.result.createObjectStore('rows', { keyPath: 'id' })
    r.result.createObjectStore('outbox', { keyPath: 'id' })
    r.result.createObjectStore('meta')
  }
  r.onsuccess = () => ok(r.result)
  r.onerror = () => bad(r.error)
}))

async function tx(mode: IDBTransactionMode, run: (s: (n: StoreName) => IDBObjectStore) => void) {
  const t = (await open()).transaction(['rows', 'outbox', 'meta'], mode)
  const done = new Promise<void>((ok, bad) => { t.oncomplete = () => ok(); t.onerror = t.onabort = () => bad(t.error) })
  run(n => t.objectStore(n))
  await done
}
export async function load() {
  let rows!: IDBRequest<Row[]>, outbox!: IDBRequest<Row[]>, meta!: IDBRequest
  await tx('readonly', s => { rows = s('rows').getAll(); outbox = s('outbox').getAll(); meta = s('meta').get('meta') })
  return { rows: rows.result, outbox: outbox.result, meta: meta.result }
}
export const saveRows = (rows: Row[], queue: boolean) =>
  tx('readwrite', s => rows.forEach(r => { s('rows').put(r); if (queue) s('outbox').put(r) }))
export const dequeue = (ids: string[]) => tx('readwrite', s => ids.forEach(id => s('outbox').delete(id)))
export const saveMeta = (meta: unknown) => tx('readwrite', s => { s('meta').put(meta, 'meta') })
export const wipe = () => tx('readwrite', s => { s('rows').clear(); s('outbox').clear(); s('meta').clear() })
