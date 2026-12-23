import type { Model } from './model'
import type { OrderStatus } from './types'

/** Ein Eintrag im Verlauf einer Person. amount ist die Wirkung aufs Konto: plus sind Schulden, minus ist eingezahlt. */
export interface Entry { id: string; ts: number; type: 'order' | 'sale' | 'debt'; amount: number; total?: number; lines?: { name: string; qty: number }[]; no?: number; note?: string | null; status?: OrderStatus; at?: Partial<Record<OrderStatus, number>> | null }

/** Alles, was eine Person bestellt, gekauft und bezahlt hat, das Neueste zuerst. */
export function historyOf(m: Model, person: string): Entry[] {
  const mine = m.orders.filter(o => o.personId === person), linked = new Set(mine.map(o => o.saleId)), slim = (l: { name: string; qty: number }[]) => l.map(({ name, qty }) => ({ name, qty }))
  return [
    ...mine.map((o): Entry => ({ id: o.id, ts: o.ts, type: 'order', amount: o.status === 'no' || o.status === 'cancel' ? 0 : o.total, total: o.total, lines: slim(o.lines), no: o.no, note: o.note, status: o.status, at: o.at })),
    ...m.valid.filter(s => s.pay === 'tab' && s.personId === person && !linked.has(s.id)).map((s): Entry => ({ id: s.id, ts: s.ts, type: 'sale', amount: s.total, total: s.total, lines: slim(s.lines) })),
    ...m.debts.filter(d => d.personId === person).map((d): Entry => ({ id: d.id, ts: d.ts, type: 'debt', amount: d.amount, note: d.note })),
  ].sort((a, b) => b.ts - a.ts)
}
/** Kontostand nach jedem Eintrag, vom jetzigen Stand rückwärts gerechnet. */
export function after(list: Entry[], balance: number) { let b = balance; return new Map(list.map(e => { const x: [string, number] = [e.id, b]; b -= e.amount; return x })) }
export function summary(list: Entry[]) {
  const bought = list.filter(e => e.type !== 'debt' && e.status !== 'no' && e.status !== 'cancel'), items = new Map<string, number>()
  for (const e of bought) for (const l of e.lines ?? []) items.set(l.name, (items.get(l.name) ?? 0) + l.qty)
  return { count: bought.length, spent: bought.reduce((a, e) => a + e.amount, 0), paid: list.reduce((a, e) => a + (e.type === 'debt' && e.amount < 0 ? -e.amount : 0), 0), top: [...items].sort((a, b) => b[1] - a[1]) }
}
/** Benachrichtigungen für den Kunden: was der Stand gemacht hat, das Neueste zuerst. */
export function notices(list: Entry[], money: (c: number) => string) {
  const out: { id: string; ts: number; icon: string; title: string; text: string }[] = []
  for (const e of list) {
    const what = (e.lines ?? []).map(l => `${l.qty}× ${l.name}`).join(', ')
    if (e.type === 'debt') out.push({ id: e.id, ts: e.ts, icon: 'money-with-wings', title: e.amount < 0 ? `${money(-e.amount)} eingezahlt` : `${money(e.amount)} aufgeschrieben`, text: e.amount < 0 ? 'Der Stand hat deine Zahlung eingetragen.' : 'Der Stand hat den Betrag auf dein Konto geschrieben.' })
    else if (e.type === 'sale') out.push({ id: e.id, ts: e.ts, icon: 'shopping-bags', title: `${money(e.amount)} aufgeschrieben`, text: what })
    else for (const [s, icon, title] of [['making', 'convenience-store', 'wird gerade gemacht'], ['ready', 'party-popper', 'ist fertig'], ['done', 'shopping-bags', 'ist abgeholt'], ['no', 'label', 'wurde abgelehnt']] as const)
      if (e.at?.[s] && (s !== 'no' || e.status === 'no')) out.push({ id: e.id + s, ts: e.at[s]!, icon, title: `Bestellung ${e.no} ${title}`, text: s === 'no' ? 'Du musst nichts bezahlen.' : what })
  }
  return out.sort((a, b) => b.ts - a.ts)
}
