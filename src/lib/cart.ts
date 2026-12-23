import { useSyncExternalStore } from 'react'
export interface CartLine { key: string; itemId: string; qty: number; name?: string; price?: number }
const KEY = 'kasse-cart'
let cart: CartLine[] = []
try { cart = JSON.parse(localStorage.getItem(KEY) ?? '[]') } catch { /* leer starten */ }
const subs = new Set<() => void>()
export function setCart(c: CartLine[]) { cart = c; localStorage.setItem(KEY, JSON.stringify(c)); subs.forEach(f => f()) }
export const useCart = () => useSyncExternalStore(f => { subs.add(f); return () => { subs.delete(f) } }, () => cart)
export function change(itemId: string, by: number) {
  const l = cart.find(x => x.key === itemId)
  setCart(l ? cart.map(x => (x === l ? { ...x, qty: x.qty + by } : x)).filter(x => x.qty > 0) : by > 0 ? [...cart, { key: itemId, itemId, qty: by }] : cart)
}
export const addFree = (name: string, price: number) => setCart([...cart, { key: crypto.randomUUID(), itemId: '', qty: 1, name, price }])
