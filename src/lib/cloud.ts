import type { Entry } from './history'
import type { Category, Look, OrderStatus, Row, With } from './types'
export class CloudError extends Error {}
export interface Page { stand: string; rows: (Row & { rev: number })[]; more: boolean }
export interface Backup { id: number; at: string; sales: number; items: number; people: number }
export interface ShopItem extends Look { id: string; name: string; categoryId: string; full: number; price: number; offer: string | null; left: number | null }
export interface Shop { tag: string; name: string; currency: string; open: boolean; categories: With<Category>[]; items: ShopItem[] }
export interface MyOrder { id: string; no: number; ts: number; total: number; note?: string; status: OrderStatus; lines: { name: string; qty: number }[] }
export interface Me { name: string; open: boolean; balance: number /* plus sind Schulden */; rev: number; orders: MyOrder[] }
export interface Login { id?: string; next?: 'new' | 'set' | 'pin' | 'wrong' | 'locked'; left?: number; minutes?: number }
export interface Cloud {
  /** Ohne Stand-Code, für Kunden. Gibt nur { tag } zurück, wenn sich nichts geändert hat. */
  shop(stand: string, tag: string): Promise<Shop | { tag: string }>
  /** Ohne pin: wie es weitergeht. Mit pin: id ist die Anmeldung für alle anderen shop-Aufrufe. */
  shopLogin(stand: string, first: string, last: string, pin?: string): Promise<Login>
  /** Löscht den 4-stelligen Code eines Kunden. false: es gab keinen. */
  pinReset(code: string, person: string): Promise<boolean>
  shopMe(stand: string, person: string): Promise<Me>
  shopHistory(stand: string, person: string): Promise<Entry[]>
  shopOrder(stand: string, person: string, id: string, items: { id: string; qty: number }[], note: string, total: number): Promise<void>
  shopCancel(stand: string, person: string, id: string): Promise<void>
  create(id: string, code: string): Promise<void>
  pull(code: string, since: number): Promise<Page>
  push(code: string, rows: Row[]): Promise<void>
  changeCode(old: string, next: string): Promise<void>
  /** Lässt aus einem Foto (JPEG) ein neues Icon zeichnen. */
  drawIcon(code: string, image: string, name: string): Promise<string>
  hqList(hq: string): Promise<{ stand: string; code: string }[]>
  hqAdd(hq: string, standCode: string): Promise<string>
  hqPull(hq: string, stand: string, since: number): Promise<Page>
  hqNewCode(hq: string, stand: string, next: string): Promise<void>
  hqRemove(hq: string, stand: string): Promise<void>
  hqDelete(hq: string, stand: string): Promise<void>
  hqChangeCode(old: string, next: string): Promise<void>
  hqBackups(hq: string, stand: string): Promise<Backup[]>
  hqBackupNow(hq: string, stand: string): Promise<void>
  hqRestore(hq: string, stand: string, id: number): Promise<void>
}
/** Ruft die Funktionen aus supabase/setup.sql auf. */
export function makeCloud(url: string, key: string): Cloud | null {
  if (!url || !key) return null
  let client: Promise<{ rpc: (fn: string, a: object) => PromiseLike<{ data: any; error: { message: string } | null }> }> | undefined
  const rpc = async (fn: string, args: object) => {
    client ??= import('@supabase/supabase-js').then(m => m.createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } }) as any)
    const { data, error } = await (await client).rpc(fn, args)
    if (error) throw new CloudError(error.message)
    return data
  }
  return {
    shop: (p_stand, p_tag) => rpc('kasse_shop', { p_stand, p_tag }),
    shopLogin: (p_stand, p_first, p_last, p_pin) => rpc('kasse_shop_login', { p_stand, p_first, p_last, ...(p_pin ? { p_pin } : {}) }),
    pinReset: async (p_code, p_person) => !!(await rpc('kasse_pin_reset', { p_code, p_person })),
    shopMe: (p_stand, p_person) => rpc('kasse_shop_me', { p_stand, p_person }),
    shopHistory: (p_stand, p_person) => rpc('kasse_shop_history', { p_stand, p_person }),
    shopOrder: (p_stand, p_person, p_id, p_items, p_note, p_total) => rpc('kasse_shop_order', { p_stand, p_person, p_id, p_items, p_note, p_total }),
    shopCancel: (p_stand, p_person, p_id) => rpc('kasse_shop_cancel', { p_stand, p_person, p_id }),
    create: (p_id, p_code) => rpc('kasse_create', { p_id, p_code }),
    pull: (p_code, p_since) => rpc('kasse_pull', { p_code, p_since }),
    push: (p_code, p_rows) => rpc('kasse_push', { p_code, p_rows }),
    changeCode: (p_old, p_new) => rpc('kasse_change_code', { p_old, p_new }),
    drawIcon: async (code, image, name) => {
      const r = await fetch(`${url}/functions/v1/kasse-icon`, { method: 'POST', headers: { apikey: key, 'content-type': 'application/json' }, body: JSON.stringify({ code, image, name }) })
      const out = await r.json().catch(() => null)
      if (!r.ok || !out?.image) throw new CloudError(out?.error ?? 'failed')
      return out.image
    },
    hqList: p_code => rpc('kasse_hq_list', { p_code }),
    hqAdd: (p_code, p_stand_code) => rpc('kasse_hq_add', { p_code, p_stand_code }),
    hqPull: (p_code, p_stand, p_since) => rpc('kasse_hq_pull', { p_code, p_stand, p_since }),
    hqNewCode: (p_code, p_stand, p_new) => rpc('kasse_hq_new_code', { p_code, p_stand, p_new }),
    hqRemove: (p_code, p_stand) => rpc('kasse_hq_remove', { p_code, p_stand }),
    hqDelete: (p_code, p_stand) => rpc('kasse_hq_delete_stand', { p_code, p_stand }),
    hqChangeCode: (p_old, p_new) => rpc('kasse_hq_change_code', { p_old, p_new }),
    hqBackups: (p_code, p_stand) => rpc('kasse_hq_backups', { p_code, p_stand }),
    hqBackupNow: (p_code, p_stand) => rpc('kasse_hq_backup_now', { p_code, p_stand }),
    hqRestore: (p_code, p_stand, p_id) => rpc('kasse_hq_restore', { p_code, p_stand, p_id }),
  }
}
