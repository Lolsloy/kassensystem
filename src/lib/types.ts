// Alle Geldbeträge sind ganze Cent, alle Zeitpunkte Millisekunden.
export interface Look { icon?: string; image?: string; cut?: boolean /* Bild wurde zum Icon gemacht */ }
export interface Settings { name: string; currency: 'EUR' | 'CHF'; goal: number; horizon: number; limit: number /* höchste Schulden pro Person */; from?: string; until?: string /* offen von/bis, JJJJ-MM-TT */; hidden?: string[] /* ausgeblendete Icons */; change?: boolean /* Rückgeld berechnen, fehlt = ja */ }
export interface Category extends Look { name: string; color: string; sort: number }
export interface Item extends Look { name: string; categoryId: string; price: number; cost: number; track: boolean }
export interface Move { itemId: string; qty: number; ts: number; reason: 'buy' | 'count' }
export interface Line { itemId: string; name: string; qty: number; price: number; cost: number }
export type Pay = 'cash' | 'card' | 'tab'
export interface Sale { ts: number; lines: Line[]; total: number; pay: Pay; personId?: string; seller?: string; void?: boolean }
export interface Person { name: string; note?: string }
export interface Debt { personId: string; amount: number; ts: number; note?: string }
export interface Expense { amount: number; note: string; ts: number }
export interface Kinds { settings: Settings; category: Category; item: Item; move: Move; sale: Sale; person: Person; debt: Debt; expense: Expense }
export type Kind = keyof Kinds
export interface Row { id: string; kind: Kind; data: any; deleted: boolean }
export type With<T> = T & { id: string }
