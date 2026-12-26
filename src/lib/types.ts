// Alle Geldbeträge sind ganze Cent, alle Zeitpunkte Millisekunden.
export interface Look { icon?: string; image?: string; cut?: boolean /* Bild wurde zum Icon gemacht */ }
export interface Settings { name: string; currency: 'EUR' | 'CHF'; goal: number; horizon: number; limit: number /* ab so viel Schulden wird eine Person markiert */; from?: string; until?: string /* offen von/bis, JJJJ-MM-TT */; hidden?: string[] /* ausgeblendete Icons */; change?: boolean /* Rückgeld berechnen, fehlt = ja */; orders?: boolean /* Kunden dürfen bestellen */ }
export interface Category extends Look { name: string; color: string; sort: number }
/** Feste Kategorie für alles, was verbraucht und nicht verkauft wird. Kunden und Kasse sehen sie nie (siehe kasse_shop in setup.sql). */
export const ZUTATEN = 'zutaten'
export interface Item extends Look { name: string; categoryId: string; price: number; cost: number; track: boolean; hidden?: boolean /* Kunden sehen ihn nicht, die Kasse schon */; unit?: string /* nur Zutaten: kg, Liter … */ }
export interface Move { itemId: string; qty: number; ts: number; reason: 'buy' | 'count' | 'use' /* verbraucht */ | 'start' /* war beim Anlegen schon da */ }
export interface Line { itemId: string; name: string; qty: number; price: number; cost: number; off?: number /* Rabatt auf die ganze Zeile */; offer?: string /* Name der Aktion */ }
export type Pay = 'cash' | 'card' | 'tab'
export interface Sale { ts: number; lines: Line[]; total: number; pay: Pay; personId?: string; seller?: string; void?: boolean }
export interface Person { name: string; note?: string; web?: number /* hat sich selbst angemeldet */; also?: string[] /* nur berechnet: doppelt angelegte Konten mit demselben Namen */ }
export interface Debt { personId: string; amount: number; ts: number; note?: string; seller?: string /* wer es eingetragen hat */ }
export interface Expense { amount: number; note: string; ts: number }
/** Geplante Aktion: gilt an jedem Tag von from bis until, zwischen start und end (fehlen sie, den ganzen Tag). */
export interface Offer { name: string; scope: 'all' | 'cat' | 'item'; ids: string[]; kind: 'percent' | 'price'; value: number; from: string; until: string; start?: string; end?: string; off?: boolean }
/** Selbst auf die Einkaufsliste geschrieben, z. B. Ketchup oder Mehl. */
export interface Want { name: string; qty?: string; price?: number; ts: number; done?: number /* wann gekauft */ }
/** Bestellung eines Kunden. Der Verkauf „auf Konto“ dazu ist schon gebucht (saleId), beim Ablehnen wird er storniert. */
export type OrderStatus = 'new' | 'making' | 'ready' | 'done' | 'no' /* abgelehnt */ | 'cancel' /* vom Kunden abgesagt */
export interface Order { ts: number; no: number; personId: string; name: string; saleId: string; lines: Line[]; total: number; note?: string; status: OrderStatus; paid?: boolean; at?: Partial<Record<OrderStatus, number>> /* wann umgestellt */; seller?: string /* wer sie angenommen hat */ }
export interface Kinds { settings: Settings; category: Category; item: Item; move: Move; sale: Sale; person: Person; debt: Debt; expense: Expense; offer: Offer; want: Want; order: Order }
export type Kind = keyof Kinds
export interface Row { id: string; kind: Kind; data: any; deleted: boolean }
export type With<T> = T & { id: string }
