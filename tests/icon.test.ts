import { afterAll, beforeAll, expect, test, vi } from 'vitest'
// @ts-expect-error reines JS
import { startCloud } from '../scripts/local-cloud.mjs'

let local: any, handler: (r: Request) => Promise<Response>
const env: Record<string, string> = { SUPABASE_URL: 'http://db', SUPABASE_SERVICE_ROLE_KEY: 'geheim' }
const calls: { url: string; init: any }[] = []
let answer = () => new Response(JSON.stringify({ success: true, result: { image: '/9jabc' } }))
const IMG = 'data:image/jpeg;base64,' + btoa('bild')
const ask = async (body: object) => { const r = await handler(new Request('http://f', { method: 'POST', body: JSON.stringify(body) })); return [r.status, await r.json()] as const }

beforeAll(async () => {
  local = await startCloud()
  await local.db.query(`select public.kasse_create(gen_random_uuid(), 'AAAAA-AAAAA')`)
  await local.db.query(`select public.kasse_create(gen_random_uuid(), 'BBBBB-BBBBB')`)
  vi.stubGlobal('Deno', { env: { get: (k: string) => env[k] }, serve: (h: typeof handler) => { handler = h } })
  vi.stubGlobal('fetch', async (url: string, init: any) => {
    if (url.startsWith('http://db')) {
      await local.db.exec('set role service_role')
      try { await local.db.query('select public.kasse_icon_use($1)', [JSON.parse(init.body).p_code]); return new Response(null, { status: 204 }) } catch (e) { return new Response(JSON.stringify({ message: (e as Error).message }), { status: 400 }) } finally { await local.db.exec('set role anon') }
    }
    calls.push({ url, init }); return answer()
  })
  await import('../supabase/functions/kasse-icon/index.ts')
})
afterAll(async () => { vi.unstubAllGlobals(); await local.stop() })

test('Icon zeichnen: nur mit Schlüssel, gültigem Code und unter dem Limit', async () => {
  expect(await ask({ code: 'AAAAA-AAAAA', image: IMG })).toEqual([503, { error: 'not_set_up', missing: ['CLOUDFLARE_ACCOUNT_ID', 'CLOUDFLARE_API_TOKEN'] }])
  env.CLOUDFLARE_ACCOUNT_ID = ' konto '; env.CLOUDFLARE_API_TOKEN = 'Bearer cfut_abc123"'
  expect(await ask({ code: 'XXXXX-XXXXX', image: IMG })).toEqual([403, { error: 'bad_code' }])
  expect((await ask({ code: 'AAAAA-AAAAA', image: 'http://boese' }))[0]).toBe(400)
  expect((await ask({ code: 'AAAAA-AAAAA', image: IMG + 'A'.repeat(500_000) }))[0]).toBe(413)
  expect(calls.length).toBe(0)
  expect(await ask({ code: 'AAAAA-AAAAA', image: IMG, name: 'Baklava "<x>' })).toEqual([200, { image: 'data:image/jpeg;base64,/9jabc' }])
  expect(calls[0].init.headers.authorization).toBe('Bearer cfut_abc123')
  expect(calls[0].url).toContain('/accounts/konto/ai/run/@cf/')
  expect(calls[0].init.body.get('prompt')).toContain('it is: Baklava')
  expect(calls[0].init.body.get('input_image_0').size).toBe(4)
  answer = () => new Response('{"errors":[{"code":10000}]}', { status: 401 })
  expect(await ask({ code: 'AAAAA-AAAAA', image: IMG })).toEqual([502, { error: 'bad_key' }])
  answer = () => new Response('{}', { status: 429 })
  expect(await ask({ code: 'AAAAA-AAAAA', image: IMG })).toEqual([502, { error: 'limit_all' }])
  for (let i = 0; i < 117; i++) await ask({ code: 'AAAAA-AAAAA', image: IMG })
  const n = calls.length
  expect(await ask({ code: 'AAAAA-AAAAA', image: IMG })).toEqual([429, { error: 'limit_stand' }])
  expect(calls.length).toBe(n)
  expect((await ask({ code: 'BBBBB-BBBBB', image: IMG }))[1]).toEqual({ error: 'limit_all' })
  expect(calls.length).toBe(n + 1)
})
