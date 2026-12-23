// Test-Cloud ohne Supabase: echtes Postgres (PGlite) mit supabase/setup.sql.
// Start: npm run cloud, dann npm run dev:cloud
import { createServer } from 'node:http'
import { readFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
import { PGlite } from '@electric-sql/pglite'

const FN = { kasse_create: ['p_id', 'p_code'], kasse_pull: ['p_code', 'p_since'], kasse_push: ['p_code', 'p_rows'], kasse_change_code: ['p_old', 'p_new'],
  kasse_hq_list: ['p_code'], kasse_hq_add: ['p_code', 'p_stand_code'], kasse_hq_pull: ['p_code', 'p_stand', 'p_since'],
  kasse_hq_new_code: ['p_code', 'p_stand', 'p_new'], kasse_hq_remove: ['p_code', 'p_stand'], kasse_hq_delete_stand: ['p_code', 'p_stand'], kasse_hq_change_code: ['p_old', 'p_new'],
  kasse_hq_backups: ['p_code', 'p_stand'], kasse_hq_backup_now: ['p_code', 'p_stand'], kasse_hq_restore: ['p_code', 'p_stand', 'p_id'],
  kasse_shop: ['p_stand', 'p_tag'], kasse_shop_login: ['p_stand', 'p_first', 'p_last', 'p_pin'], kasse_pin_reset: ['p_code', 'p_person'], kasse_shop_me: ['p_stand', 'p_person'], kasse_shop_history: ['p_stand', 'p_person'],
  kasse_shop_order: ['p_stand', 'p_person', 'p_id', 'p_items', 'p_note', 'p_total'], kasse_shop_cancel: ['p_stand', 'p_person', 'p_id'] }

export async function startCloud(port = 0, admin = '') {
  const db = new PGlite()
  await db.exec('create role anon; create role authenticated; create role service_role;')
  const sql = readFileSync(new URL('../supabase/setup.sql', import.meta.url), 'utf8')
  await db.exec(sql)
  await db.exec(sql) // muss wiederholbar sein
  if (admin) await db.query('select public.kasse_hq_create($1)', [admin])
  await db.exec('set role anon')
  const server = createServer(async (req, res) => {
    res.setHeader('access-control-allow-origin', '*')
    res.setHeader('access-control-allow-headers', '*')
    if (req.method === 'OPTIONS') return res.end()
    let body = ''
    for await (const c of req) body += c
    const name = req.url.split('/').pop()
    res.setHeader('content-type', 'application/json')
    try {
      const args = JSON.parse(body || '{}')
      const keys = FN[name].filter(k => k in args)
      const r = await db.query(`select public.${name}(${keys.map((k, i) => `${k} => $${i + 1}`).join(', ')}) as r`, keys.map(k => args[k]))
      res.end(JSON.stringify(r.rows[0].r || null))
    } catch (e) {
      res.statusCode = 400
      res.end(JSON.stringify({ message: e.message, code: 'P0001' }))
    }
  })
  await new Promise(r => server.listen(port, '127.0.0.1', r))
  return { db, url: `http://127.0.0.1:${server.address().port}`, stop: async () => { server.close(); await db.close() } }
}
if (import.meta.url === pathToFileURL(process.argv[1]).href) console.log('Test-Cloud läuft:', (await startCloud(54399, 'TESTT-TESTT-TESTT')).url, 'Admin-Key TESTT-TESTT-TESTT')
