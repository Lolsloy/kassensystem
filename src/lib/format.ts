import { getSnapshot } from './store'
let override: string | null = null
/** Die Zentrale zeigt Beträge in der Währung ihrer Stände. */
export const setCurrency = (c: string | null) => { override = c }
const cache = new Map<string, Intl.NumberFormat>()
export function money(c: number, whole = false) {
  const cur = override ?? getSnapshot().model.settings.currency
  const k = cur + whole
  let f = cache.get(k)
  if (!f) cache.set(k, f = new Intl.NumberFormat('de-DE', { style: 'currency', currency: cur, maximumFractionDigits: whole ? 0 : 2, minimumFractionDigits: whole ? 0 : 2 }))
  return f.format(c / 100)
}
/** "1.234,50", "3,5" und "3.5" → Cent. null, wenn es keine Zahl ist. */
export function parseMoney(s: string): number | null {
  let t = s.replace(/[^\d.,-]/g, '')
  if (!t) return null
  if (t.includes(',')) t = t.replace(/\./g, '').replace(',', '.')
  else if (/^\d{1,3}(\.\d{3})+$/.test(t)) t = t.replace(/\./g, '')
  const n = Number(t)
  return Number.isFinite(n) ? Math.round(n * 100) : null
}
export const centsToInput = (c: number) => (c / 100).toFixed(2).replace('.', ',')
export const num = (n: number, d = 0) => n.toLocaleString('de-DE', { maximumFractionDigits: d })
export const date = (t: number, o: Intl.DateTimeFormatOptions = { weekday: 'short', day: 'numeric', month: 'short' }) => new Date(t).toLocaleDateString('de-DE', o)
export const time = (t: number) => new Date(t).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' })
const fold = (s: string) => s.toLowerCase().replace(/ß/g, 'ss').normalize('NFD').replace(/[\u0300-\u036f]/g, '')
/** Suche ohne Rücksicht auf Groß/klein, Umlaute und Reihenfolge der Wörter. */
export const matches = (text: string, q: string) => { const t = fold(text); return fold(q).split(/\s+/).every(w => t.includes(w)) }
export const same = (a: string, b: string) => fold(a.trim()) === fold(b.trim())
