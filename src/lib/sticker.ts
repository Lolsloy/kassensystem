// Macht aus einem Foto ein Icon: Hintergrund weg, zuschneiden, weißer Rand und weicher Schatten wie bei einem Sticker.
// Läuft komplett auf dem Gerät. Klappt gut bei ruhigem, einfarbigem Hintergrund.
/** drawn = von der KI gezeichnet: nur freistellen, ohne Rand und Glanz. */
export type Cut = 'cut' | 'round' | 'drawn'
const S = 320, OUT = 256

/** Vom Rand aus wird alles gelöscht, was der Randfarbe ähnelt. 1 = Motiv, 0 = Hintergrund. */
export function mask(px: Uint8ClampedArray, w: number, h: number, tol: number): Uint8Array {
  const n = w * h, m = new Uint8Array(n).fill(1)
  const edge: number[] = []
  for (let x = 0; x < w; x++) edge.push(x, (h - 1) * w + x)
  for (let y = 0; y < h; y++) edge.push(y * w, y * w + w - 1)
  if (edge.filter(i => px[i * 4 + 3] < 40).length > edge.length * 0.3) { // schon freigestellt
    for (let i = 0; i < n; i++) if (px[i * 4 + 3] < 40) m[i] = 0
    return m
  }
  const mid = (c: number) => edge.map(i => px[i * 4 + c]).sort((a, b) => a - b)[edge.length >> 1]
  const bg = [mid(0), mid(1), mid(2)]
  const far = (i: number, r: number, g: number, b: number) => Math.hypot((px[i * 4] - r) * 0.9, (px[i * 4 + 1] - g) * 1.2, (px[i * 4 + 2] - b) * 0.8)
  const stack = edge.filter(i => far(i, bg[0], bg[1], bg[2]) < tol * 1.4)
  stack.forEach(i => { m[i] = 0 })
  while (stack.length) {
    const i = stack.pop()!, x = i % w
    for (const j of [x > 0 ? i - 1 : -1, x < w - 1 ? i + 1 : -1, i - w, i + w]) {
      if (j < 0 || j >= n || !m[j]) continue
      // Schatten und Verläufe ändern sich langsam, Kanten des Motivs plötzlich.
      if (far(j, bg[0], bg[1], bg[2]) < tol || (far(j, bg[0], bg[1], bg[2]) < tol * 2.2 && far(j, px[i * 4], px[i * 4 + 1], px[i * 4 + 2]) < tol * 0.18)) { m[j] = 0; stack.push(j) }
    }
  }
  return keepBig(m, w, h)
}
/** Gezeichnete Icons stehen auf Magenta: genau diese Farbe überall entfernen, auch in Löchern. null, wenn der Hintergrund anders ist. */
export function key(px: Uint8ClampedArray, w: number, h: number): Uint8Array | null {
  const n = w * h, pink = (i: number) => Math.min(px[i * 4], px[i * 4 + 2]) - px[i * 4 + 1], edge: number[] = []
  for (let x = 0; x < w; x++) edge.push(pink(x), pink((h - 1) * w + x))
  const bg = edge.sort((a, b) => a - b)[edge.length >> 1]
  if (bg < 120) return null
  const m = new Uint8Array(n)
  for (let i = 0; i < n; i++) m[i] = pink(i) > bg * 0.6 || (pink(i) > 24 && pink(i) > Math.max(px[i * 4], px[i * 4 + 2]) * 0.56) ? 0 : 1 // zweiter Teil: Schatten auf dem Magenta
  return keepBig(m, w, h)
}
/** Krümel neben dem Motiv entfernen. */
function keepBig(m: Uint8Array, w: number, h: number) {
  const seen = new Uint8Array(m.length), parts: number[][] = []
  for (let s = 0; s < m.length; s++) {
    if (!m[s] || seen[s]) continue
    const part = [s]; seen[s] = 1
    for (let k = 0; k < part.length; k++) {
      const i = part[k], x = i % w
      for (const j of [x > 0 ? i - 1 : -1, x < w - 1 ? i + 1 : -1, i - w, i + w]) if (j >= 0 && j < w * h && m[j] && !seen[j]) { seen[j] = 1; part.push(j) }
    }
    parts.push(part)
  }
  const max = Math.max(0, ...parts.map(p => p.length))
  for (const p of parts) if (p.length < max * 0.06) p.forEach(i => { m[i] = 0 })
  return m
}
/** Einen Pixel schmaler, damit kein farbiger Saum vom Hintergrund bleibt. */
const thin = (m: Uint8Array, w: number, h: number) => m.map((v, i) => (v && (i % w === 0 || m[i - 1]) && (i % w === w - 1 || m[i + 1]) && (i < w || m[i - w]) && (i >= w * (h - 1) || m[i + w]) ? 1 : 0))
/** Magenta-Schimmer herausrechnen: am Rand ganz, innen nur bei fast weißen und grauen Flächen. */
function unpink(px: Uint8ClampedArray, m: Uint8Array, w: number, h: number) {
  let inner = m
  for (let k = 0; k < 4; k++) inner = thin(inner, w, h)
  for (let i = 0; i < m.length; i++) {
    const o = i * 4, extra = Math.min(px[o], px[o + 2]) - px[o + 1]
    if (extra <= 0 || (inner[i] && extra > 34)) continue
    px[o] -= extra; px[o + 2] -= extra
  }
}
const canvas = (w: number, h = w) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d', { willReadFrequently: true })!] as const }

/** level 0 bis 100: wie viel vom Hintergrund weg soll. ok = false, wenn kein klares Motiv übrig bleibt. */
export async function sticker(src: string, kind: Cut, level: number): Promise<{ image: string; ok: boolean }> {
  const img = new Image(); img.src = src; await img.decode()
  const w = img.naturalWidth, h = img.naturalHeight, k = S / Math.max(w, h), W = Math.round(w * k), H = Math.round(h * k)
  const [c, g] = canvas(W, H)
  g.drawImage(img, 0, 0, W, H)
  let box = [0, 0, W, H], ok = true
  if (kind === 'round') {
    const d = Math.min(W, H)
    box = [(W - d) / 2, (H - d) / 2, d, d]
    g.globalCompositeOperation = 'destination-in'; g.beginPath(); g.arc(W / 2, H / 2, d / 2, 0, 7); g.fill()
  } else {
    const data = g.getImageData(0, 0, W, H), keyed = kind === 'drawn' ? key(data.data, W, H) : null, m = kind === 'drawn' ? thin(thin(keyed ?? mask(data.data, W, H, 14 + level * 0.9), W, H), W, H) : mask(data.data, W, H, 14 + level * 0.9)
    if (keyed) { unpink(data.data, m, W, H); g.putImageData(data, 0, 0) }
    let x0 = W, y0 = H, x1 = 0, y1 = 0, count = 0
    m.forEach((v, i) => { if (v) { count++; const x = i % W, y = (i / W) | 0; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y) } })
    ok = count > W * H * 0.03 && count < W * H * 0.93
    if (!count) return { image: src, ok: false }
    // Weiche Kante: Maske leicht verwischen und über die Transparenz legen
    const [mc, mg] = canvas(W, H), md = mg.createImageData(W, H)
    m.forEach((v, i) => { md.data[i * 4 + 3] = v * 255 })
    mg.putImageData(md, 0, 0)
    g.globalCompositeOperation = 'destination-in'; g.filter = 'blur(0.8px)'; g.drawImage(mc, 0, 0); g.filter = 'none'
    box = [x0, y0, x1 - x0 + 1, y1 - y0 + 1]
  }
  // Einpassen, Farben etwas kräftiger, weißer Rand, Schatten
  const drawn = kind === 'drawn', rim = drawn ? 0 : 7, room = OUT - 2 * rim - 12, f = room / Math.max(box[2], box[3]), dw = box[2] * f, dh = box[3] * f, dx = (OUT - dw) / 2, dy = (OUT - dh) / 2 - 2
  const [a, ag] = canvas(OUT)
  if (!drawn) ag.filter = 'saturate(1.18) contrast(1.05) brightness(1.03)'; ag.drawImage(c, box[0], box[1], box[2], box[3], dx, dy, dw, dh)
  const [s, sg] = canvas(OUT)
  sg.drawImage(a, 0, 0); sg.globalCompositeOperation = 'source-in'; sg.fillStyle = '#fff'; sg.fillRect(0, 0, OUT, OUT)
  const [r, rg] = canvas(OUT)
  if (!drawn) for (let i = 0; i < 28; i++) rg.drawImage(s, Math.cos(i * Math.PI / 14) * rim, Math.sin(i * Math.PI / 14) * rim)
  rg.drawImage(a, 0, 0)
  // Glanz von links oben, damit es zu den anderen Icons passt
  const [l, lg] = canvas(OUT), gl = lg.createLinearGradient(0, 0, OUT * 0.8, OUT)
  gl.addColorStop(0, 'rgba(255,255,255,.28)'); gl.addColorStop(0.45, 'rgba(255,255,255,0)'); gl.addColorStop(1, 'rgba(40,20,60,.16)')
  lg.drawImage(a, 0, 0); lg.globalCompositeOperation = 'source-in'; lg.fillStyle = gl; lg.fillRect(0, 0, OUT, OUT)
  if (!drawn) rg.drawImage(l, 0, 0)
  const [o, og] = canvas(OUT)
  og.shadowColor = 'rgba(15,40,36,.32)'; og.shadowBlur = 6; og.shadowOffsetY = 3; og.drawImage(r, 0, 0)
  const webp = o.toDataURL('image/webp', 0.88)
  return { image: webp.startsWith('data:image/webp') ? webp : o.toDataURL('image/png'), ok }
}
