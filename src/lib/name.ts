import type { Model } from './model'
/** Vergleicht Namen ohne Rücksicht auf Groß/klein, Umlaute und doppelte Leerzeichen. */
export const fold = (s: string) => s.trim().replace(/\s+/g, ' ').toLowerCase().replace(/ß/g, 'ss').normalize('NFD').replace(/[\u0300-\u036f]/g, '')
export const same = (a: string, b: string) => fold(a) === fold(b)
/** Alle, die an diesem Stand schon verkauft haben, der letzte zuerst. */
export function knownSellers(m: Model) {
  const map = new Map<string, string>()
  for (const s of m.sales) if (s.seller?.trim() && !map.has(fold(s.seller))) map.set(fold(s.seller), s.seller.trim())
  return [...map.values()]
}
/** Meldet sich jemand wieder an, behält er seinen alten Namen: „ahmed“ wird zu „Ahmed“. */
export const sellerName = (m: Model, input: string) => { const n = input.trim().replace(/\s+/g, ' '); return knownSellers(m).find(x => same(x, n)) ?? n }
