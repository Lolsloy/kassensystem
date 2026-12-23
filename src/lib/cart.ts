import { useSyncExternalStore } from 'react'
/** Rabatt von Hand: Prozent oder ein neuer Preis (bei einer Zeile pro Stück, beim Bon für alles zusammen). */
export interface Cut { kind: 'percent' | 'price'; value: number; base?: number /* Bonsumme, für die der feste Preis gilt */ }
export interface CartLine { key: string; itemId: string; qty: number; name?: string; price?: number; cut?: Cut }
export interface Cart { lines: CartLine[]; cut: Cut | null }
const KEY = 'kasse-cart', CUT = 'kasse-cart-rabatt'
let cart: Cart = { lines: [], cut: null }
try { cart = { lines: JSON.parse(localStorage.getItem(KEY) ?? '[]'), cut: JSON.parse(localStorage.getItem(CUT) ?? 'null') } } catch { /* leer starten */ }
const subs = new Set<() => void>()
/** Ohne zweite Angabe bleibt der Rabatt auf den Bon stehen. Ein leerer Bon hat keinen. */
export function setCart(lines: CartLine[], cut: Cut | null = cart.cut) {
  cart = { lines, cut: lines.length ? cut : null }
  localStorage.setItem(KEY, JSON.stringify(lines)); localStorage.setItem(CUT, JSON.stringify(cart.cut))
  subs.forEach(f => f())
}
export const useCart = () => useSyncExternalStore(f => { subs.add(f); return () => { subs.delete(f) } }, () => cart)
export function change(itemId: string, by: number) {
  const c = cart.lines, l = c.find(x => x.key === itemId)
  setCart(l ? c.map(x => (x === l ? { ...x, qty: x.qty + by } : x)).filter(x => x.qty > 0) : by > 0 ? [...c, { key: itemId, itemId, qty: by }] : c)
}
export const addFree = (name: string, price: number) => setCart([...cart.lines, { key: crypto.randomUUID(), itemId: '', qty: 1, name, price }])
