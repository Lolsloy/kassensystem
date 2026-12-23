import type { Row } from './types'
export class CloudError extends Error {}
export interface Cloud {
  create(id: string, code: string): Promise<void>
  pull(code: string, since: number): Promise<{ stand: string; rows: (Row & { rev: number })[]; more: boolean }>
  push(code: string, rows: Row[]): Promise<void>
  changeCode(old: string, next: string): Promise<void>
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
    create: (p_id, p_code) => rpc('kasse_create', { p_id, p_code }),
    pull: (p_code, p_since) => rpc('kasse_pull', { p_code, p_since }),
    push: (p_code, p_rows) => rpc('kasse_push', { p_code, p_rows }),
    changeCode: (p_old, p_new) => rpc('kasse_change_code', { p_old, p_new }),
  }
}
