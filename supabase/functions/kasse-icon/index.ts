// Zeichnet aus einem Foto ein neues Icon (Cloudflare Workers AI, FLUX.2 klein).
// Der Cloudflare-Schlüssel steht nur in den Supabase-Secrets, nie im Code und nie im Browser.
// Ohne gültigen Stand-Code und über dem Tageslimit wird Cloudflare gar nicht erst gefragt.
declare const Deno: { env: { get(k: string): string | undefined }; serve(h: (r: Request) => Promise<Response>): void }

const MODEL = '@cf/black-forest-labs/flux-2-klein-4b'
const CORS = { 'access-control-allow-origin': '*', 'access-control-allow-headers': 'apikey, authorization, content-type, x-client-info', 'access-control-allow-methods': 'POST, OPTIONS' }
const reply = (status: number, body: object) => new Response(JSON.stringify(body), { status, headers: { ...CORS, 'content-type': 'application/json' } })

const promptFor = (name: string) => `Redraw the main object of image 0${name ? ` (it is: ${name})` : ''} as one single polished 3D emoji icon. ` +
  'Style: modern glossy 3D emoji, simplified rounded chunky shapes, smooth soft gradients, vivid friendly colors, gentle light from the top left, no outlines, clearly an illustration and not a photo. ' +
  'Keep the typical shape and colors of the object so it is recognized at a very small size. ' +
  'The whole object is centered, fully visible and fills most of the picture. ' +
  'Background: one completely flat uniform pure magenta color (#FF00FF) like a chroma key screen, no magenta light or reflections on the object, no shadow, no table, no plate unless it belongs to the object, no hands, no people, no text, no logo.'

async function useOne(code: string): Promise<string> {
  const env = (k: string) => Deno.env.get(k)
  const key = env('SUPABASE_SERVICE_ROLE_KEY') ?? JSON.parse(env('SUPABASE_SECRET_KEYS') ?? '{}').default
  const headers: Record<string, string> = { apikey: key, 'content-type': 'application/json' }
  if (key?.startsWith('eyJ')) headers.authorization = `Bearer ${key}`
  const r = await fetch(`${env('SUPABASE_URL')}/rest/v1/rpc/kasse_icon_use`, { method: 'POST', headers, body: JSON.stringify({ p_code: code }) })
  if (r.ok) return ''
  const m = (await r.json().catch(() => ({}))).message
  return ['bad_code', 'limit_stand', 'limit_all'].includes(m) ? m : 'failed'
}

Deno.serve(async req => {
  if (req.method === 'OPTIONS') return new Response(null, { headers: CORS })
  if (req.method !== 'POST') return reply(405, { error: 'failed' })
  try {
    const text = await req.text()
    if (text.length > 400_000) return reply(413, { error: 'bad_image' })
    let input: { code?: unknown; image?: unknown; name?: unknown }
    try { input = JSON.parse(text) ?? {} } catch { return reply(400, { error: 'bad_image' }) }
    const image = /^data:image\/jpeg;base64,([A-Za-z0-9+/=]+)$/.exec(String(input.image ?? ''))?.[1]
    if (!image) return reply(400, { error: 'bad_image' })
    const account = Deno.env.get('CLOUDFLARE_ACCOUNT_ID')?.trim(), raw = Deno.env.get('CLOUDFLARE_API_TOKEN')?.trim()
    const token = raw?.match(/cf[a-z]*_[A-Za-z0-9_-]+/)?.[0] ?? raw // Reste vom Kopieren wie Anführungszeichen weglassen
    if (!account || !token) return reply(503, { error: 'not_set_up', missing: [!account && 'CLOUDFLARE_ACCOUNT_ID', !token && 'CLOUDFLARE_API_TOKEN'].filter(Boolean) })
    const no = await useOne(String(input.code ?? ''))
    if (no) return reply(no === 'bad_code' ? 403 : no === 'failed' ? 500 : 429, { error: no })

    const name = String(input.name ?? '').replace(/[^\p{L}\p{N} ]/gu, ' ').trim().slice(0, 40)
    const form = new FormData()
    form.append('prompt', promptFor(name))
    form.append('input_image_0', new Blob([Uint8Array.from(atob(image), c => c.charCodeAt(0))], { type: 'image/jpeg' }), 'foto.jpg')
    form.append('width', '512'); form.append('height', '512')
    form.append('seed', String(crypto.getRandomValues(new Uint32Array(1))[0] % 1_000_000))
    const r = await fetch(`https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(account)}/ai/run/${MODEL}`, { method: 'POST', headers: { authorization: `Bearer ${token}` }, body: form, signal: AbortSignal.timeout(60_000) })
    const out = await r.json().catch(() => null)
    const b64 = out?.result?.image ?? out?.image
    if (!r.ok || typeof b64 !== 'string') {
      console.error('Cloudflare', r.status, JSON.stringify(out?.errors ?? null).slice(0, 300))
      if (r.status === 401 || r.status === 403) {
        // Hilfe bei der Einrichtung: gilt der Token überhaupt, oder fehlt nur das Recht? Der Token selbst wird nie geloggt.
        const v = await fetch('https://api.cloudflare.com/client/v4/user/tokens/verify', { headers: { authorization: 'Bearer ' + token } }).then(x => x.json()).catch(() => null)
        console.error('Token-Check', JSON.stringify({ gueltig: v?.success ?? null, status: v?.result?.status ?? null, code: v?.errors?.[0]?.code ?? null, laenge: token.length, form: /^cf[a-z]*_[A-Za-z0-9_-]+$/.test(token) }))
      }
      return reply(502, { error: r.status === 401 || r.status === 403 || r.status === 404 ? 'bad_key' : r.status === 429 ? 'limit_all' : 'failed' })
    }
    return reply(200, { image: `data:image/${b64.startsWith('/9j') ? 'jpeg' : b64.startsWith('UklG') ? 'webp' : 'png'};base64,${b64}` })
  } catch (e) {
    console.error(String(e))
    return reply(500, { error: 'failed' })
  }
})
export {}
