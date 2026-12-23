import { AnimatePresence, motion } from 'motion/react'
import { Check, ClipboardCopy, PackagePlus, Plus, Star, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { date, money, num, parseMoney, same } from '../lib/format'
import type { Model } from '../lib/model'
import { keyDay, openDays, planDays, shopping, type Buy } from '../lib/stats'
import { add, patch, remove, useKasse } from '../lib/store'
import type { Item, Want, With } from '../lib/types'
import { Empty, Field, Modal, Pic, toast } from '../ui/base'
import { amount, lasts, StockForm } from './Artikel'

const days = (n: number) => (n === 1 ? '1 Verkaufstag' : `${n} Verkaufstage`)
export function shoppingText(m: Model, h = planDays(m)) {
  const s = shopping(m, h), own = m.wants.filter(w => !w.done), line = (b: Buy) => `- ${b.f.buy ? b.f.buy + ' x ' : ''}${b.f.item.name}`
  return [`Einkaufen für ${m.settings.name} (${days(h)}):`, ...(s.out.length ? ['Fertig:', ...s.out.map(line)] : []), ...(s.soon.length ? ['Bald fertig:', ...s.soon.map(line)] : []), ...(own.length ? ['Außerdem:', ...own.map(w => `- ${w.qty ? w.qty + ' ' : ''}${w.name}`)] : [])].join('\n')
}
export const copyText = (t: string, ok: string) => navigator.clipboard.writeText(t).then(() => toast(ok), () => toast('Kopieren ist in diesem Browser gesperrt', { bad: true }))

export function Einkauf() {
  const { model: m } = useKasse()
  const plan = planDays(m), left = openDays(m.settings), [pick, setPick] = useState<number | null>(null), [stock, setStock] = useState<With<Item> | null>(null)
  const h = pick ?? plan, s = shopping(m, h)
  const own = m.wants.filter(w => !w.done), ownCost = own.reduce((a, w) => a + (w.price ?? 0), 0)
  const options = [...new Set([1, 2, 3, 4, 5])].filter(n => n > 0 && (left === null || n <= left)).sort((a, b) => a - b)
  const list = (title: string, items: Buy[]) => items.length > 0 && <section className="card"><h2>{title}</h2><ul className="rows">{items.map((b, n) => <Line key={b.f.item.id} b={b} n={n} onStock={() => setStock(b.f.item)} />)}</ul></section>
  return <div className="page narrow">
    <div className="bar"><h1>Einkaufsliste</h1>{(s.out.length > 0 || s.soon.length > 0 || own.length > 0) && <button className="btn" onClick={() => copyText(shoppingText(m, h), 'Einkaufsliste kopiert')}><ClipboardCopy size={18} />Kopieren</button>}</div>
    <Wants />
    {left === 0 ? <Empty icon="party-popper" title="Der Stand ist zu Ende"><p>Der letzte Tag ({date(keyDay(m.settings.until!))}) ist vorbei. Kaufen lohnt sich nicht mehr. Geht es doch weiter, ändere die Tage unter „Stand“.</p><a className="btn" href="#stand">Tage ändern</a></Empty>
    : !m.items.some(i => i.track) ? <Empty icon="shopping-bags" title="Noch nichts zu zählen"><p>Lege Artikel mit Bestand an, dann schreibt sich diese Liste von selbst.</p><a className="btn main" href="#artikel/neu">Artikel anlegen</a></Empty> : <>
      <section className="debt-hero shop"><div><span>Kostet ungefähr</span><strong>{money(s.cost + ownCost, true)}</strong></div><div className="credit"><span>Bringt dir an Plus</span><strong>{money(s.gain, true)}</strong></div>
        <label className="field"><span>Einkaufen für</span><select value={h} onChange={e => setPick(+e.target.value)}>{options.map(n => <option key={n} value={n}>{days(n)}{n === left ? ' (bis Schluss)' : ''}</option>)}</select></label></section>
      {left !== null && <p className="muted">{left === 1 ? 'Letzter Tag' : `Noch ${left} Tage offen`} (bis {date(keyDay(m.settings.until!))}). {h >= left ? 'Ich plane ohne Reserve, damit am Ende nichts übrig bleibt.' : ''}</p>}
      {s.noCost > 0 && <p className="muted">Bei {s.noCost === 1 ? 'einem Artikel' : `${s.noCost} Artikeln`} fehlt der Einkaufspreis. Das Plus ist dort zu hoch gerechnet.</p>}
      {!s.out.length && !s.soon.length && <Empty icon="shopping-bags" title="Du hast genug da"><p>Sobald etwas knapp wird, steht es hier mit der passenden Menge.</p></Empty>}
      {list('Schon fertig', s.out)}{list('Bald fertig', s.soon)}
      {s.skip.length > 0 && <section className="card"><h2>Lohnt sich gerade nicht</h2><ul className="rows">{s.skip.map(b => <li key={b.f.item.id}><Pic look={b.f.item} name={b.f.item.name} size={40} /><div className="grow"><b>{b.f.item.name}</b><small>{b.no}</small></div></li>)}</ul></section>}
    </>}
    <Modal open={!!stock} onClose={() => setStock(null)} title={stock ? `Bestand: ${stock.name}` : ''}>{stock && <StockForm item={stock} suggest={[...s.out, ...s.soon].find(b => b.f.item.id === stock.id)?.f.buy ?? 0} onDone={() => setStock(null)} />}</Modal>
  </div>
}
const IDEAS = ['Ketchup', 'Mayo', 'Mehl', 'Öl', 'Servietten', 'Becher', 'Müllbeutel']
/** Was die Kasse nicht wissen kann, weil es nicht verkauft wird: Ketchup, Mehl, Servietten. */
function Wants() {
  const { model: m } = useKasse()
  const [name, setName] = useState(''), [qty, setQty] = useState(''), [price, setPrice] = useState(''), [got, setGot] = useState<With<Want> | null>(null)
  const open = m.wants.filter(w => !w.done), c = price ? parseMoney(price) : 0, bad = c === null || c < 0
  const put = (n: string, q = '', p = 0) => {
    if (open.some(w => same(w.name, n))) return toast(`${n} steht schon auf der Liste`)
    add('want', { name: n, ts: Date.now(), ...(q ? { qty: q } : {}), ...(p ? { price: p } : {}) })
  }
  // Früher Gekauftes zuerst, das geht meistens wieder aus
  const before = [...new Map(m.wants.filter(w => w.done).sort((a, b) => a.done! - b.done!).map(w => [w.name.toLowerCase(), w])).values()].reverse()
  const empty = m.ingredients.filter(i => (m.stock.get(i.id) ?? 0) <= 0).map(i => ({ name: i.name, qty: undefined, price: undefined }))
  const again = [...empty, ...before.filter(w => !empty.some(i => same(i.name, w.name))).map(w => ({ name: w.name, qty: w.qty, price: w.price })), ...IDEAS.filter(n => ![...empty, ...before].some(w => same(w.name, n))).map(n => ({ name: n, qty: undefined, price: undefined }))].filter(x => !open.some(w => same(w.name, x.name))).slice(0, 7)
  return <section className="card wants"><h2>Selbst eingetragen</h2>
    <form onSubmit={e => { e.preventDefault(); if (!name.trim() || bad) return; put(name.trim(), qty.trim(), c!); setName(''); setQty(''); setPrice('') }}>
      <Field label="Was fehlt noch?"><input value={name} onChange={e => setName(e.target.value)} maxLength={40} placeholder="z. B. Ketchup" /></Field>
      {name.trim() && <div className="pair"><Field label="Wie viel?"><input value={qty} onChange={e => setQty(e.target.value)} maxLength={20} placeholder="z. B. 3 Flaschen" /></Field><Field label="Kostet ungefähr" error={bad ? 'Das ist kein Betrag.' : ''}><input inputMode="decimal" value={price} onChange={e => setPrice(e.target.value)} placeholder="0,00" /></Field></div>}
      <button className="btn main" disabled={!name.trim() || bad}><Plus size={18} />Auf die Liste</button>
    </form>
    <div className="chips">{again.map(x => <button type="button" key={x.name} onClick={() => put(x.name, x.qty, x.price)}><Plus size={14} /> {x.name}</button>)}</div>
    {open.length > 0 && <ul className="rows"><AnimatePresence initial={false}>{open.map(w => <motion.li key={w.id} layout initial={{ opacity: 0, x: -12 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: 30 }}>
      <button className="tickbox" aria-label={`${w.name} ist gekauft`} onClick={() => setGot(w)}><Check size={18} /></button><div className="grow"><b>{w.name}</b>{(w.qty || w.price) && <small>{[w.qty, w.price && `ca. ${money(w.price)}`].filter(Boolean).join(', ')}</small>}</div>
      <button className="round" aria-label={`${w.name} löschen`} onClick={() => { remove(w.id); toast(`${w.name} gelöscht`, { undo: () => patch('want', w.id, {}) }) }}><Trash2 size={18} /></button></motion.li>)}</AnimatePresence></ul>}
    <Modal open={!!got} onClose={() => setGot(null)} title={got ? `${got.name} gekauft` : ''}>{got && <GotForm w={got} onDone={() => setGot(null)} />}</Modal>
  </section>
}
function GotForm({ w, onDone }: { w: With<Want>; onDone: () => void }) {
  const [v, setV] = useState(w.price ? (w.price / 100).toFixed(2).replace('.', ',') : ''), c = parseMoney(v)
  const { model: m } = useKasse(), ing = m.ingredients.find(i => same(i.name, w.name)), [qty, setQty] = useState(''), n = amount(qty) ?? 0
  const done = (cost: number) => {
    patch('want', w.id, { done: Date.now(), ...(cost ? { price: cost } : {}) })
    const x = cost ? add('expense', { amount: cost, note: w.name, ts: Date.now() }) : ''
    const y = ing && n > 0 ? add('move', { itemId: ing.id, qty: n, ts: Date.now(), reason: 'buy' }) : ''
    toast(`${w.name} abgehakt`, { undo: () => { patch('want', w.id, { done: undefined, price: w.price }); if (x) remove(x); if (y) remove(y) } }); onDone()
  }
  return <form onSubmit={e => { e.preventDefault(); if (c && c > 0) done(c) }}>
    {ing && <Field label={`Wie viel hast du gekauft? (${ing.unit})`} hint="Zählt in der Statistik als nachgekauft."><input inputMode="decimal" value={qty} onChange={e => setQty(e.target.value.replace(/[^\d.,]/g, ''))} placeholder="5" /></Field>}
    <Field label="Was hat es gekostet?" hint="Kommt zu den Ausgaben, damit dein Plus stimmt."><input autoFocus inputMode="decimal" value={v} onChange={e => setV(e.target.value)} placeholder="0,00" /></Field>
    <div className="actions"><button type="button" className="btn" onClick={() => done(0)}>Ohne Betrag abhaken</button><button className="btn main" disabled={!c || c <= 0}>Als Ausgabe eintragen</button></div>
  </form>
}
function Line({ b: { f, gain, top }, n, onStock }: { b: Buy; n: number; onStock: () => void }) {
  return <motion.li initial={{ opacity: 0, x: -12 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: n * 0.03 }}>
    <Pic look={f.item} name={f.item.name} size={46} /><div className="grow"><b>{f.item.name}{top && <em className="star"><Star size={13} fill="currentColor" />Bringt viel Plus</em>}</b><small className={'lvl ' + f.level}>{lasts(f)}</small>
      <small>{f.learned ? `Ø ${num(f.perDay, 1)} pro Tag${gain > 0 ? `, bringt ca. ${money(gain, true)} Plus` : ''}` : 'Menge kann ich erst nach dem ersten Verkaufstag schätzen'}</small></div>
    {f.buy > 0 && <strong className="need">{f.buy}<small>Stück</small></strong>}
    <button className="btn" aria-label={`${f.item.name} eingekauft`} onClick={onStock}><PackagePlus size={18} /><span className="wide-only">Eingekauft</span></button>
  </motion.li>
}
