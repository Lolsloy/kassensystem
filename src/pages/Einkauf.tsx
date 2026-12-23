import { motion } from 'motion/react'
import { ClipboardCopy, PackagePlus, Star } from 'lucide-react'
import { useState } from 'react'
import { date, money, num } from '../lib/format'
import type { Model } from '../lib/model'
import { keyDay, openDays, planDays, shopping, type Buy } from '../lib/stats'
import { useKasse } from '../lib/store'
import type { Item, With } from '../lib/types'
import { Empty, Modal, Pic, toast } from '../ui/base'
import { lasts, StockForm } from './Artikel'

const days = (n: number) => (n === 1 ? '1 Verkaufstag' : `${n} Verkaufstage`)
export function shoppingText(m: Model, h = planDays(m)) {
  const s = shopping(m, h), line = (b: Buy) => `- ${b.f.buy ? b.f.buy + ' x ' : ''}${b.f.item.name}`
  return [`Einkaufen für ${m.settings.name} (${days(h)}):`, ...(s.out.length ? ['Fertig:', ...s.out.map(line)] : []), ...(s.soon.length ? ['Bald fertig:', ...s.soon.map(line)] : [])].join('\n')
}
export const copyText = (t: string, ok: string) => navigator.clipboard.writeText(t).then(() => toast(ok), () => toast('Kopieren ist in diesem Browser gesperrt', { bad: true }))

export function Einkauf() {
  const { model: m } = useKasse()
  const plan = planDays(m), left = openDays(m.settings), [pick, setPick] = useState<number | null>(null), [stock, setStock] = useState<With<Item> | null>(null)
  const h = pick ?? plan, s = shopping(m, h)
  const options = [...new Set([1, 2, 3, 4, 5, 7, 14, plan, ...(left ? [left] : [])])].filter(n => n > 0 && (left === null || n <= left)).sort((a, b) => a - b)
  const list = (title: string, items: Buy[]) => items.length > 0 && <section className="card"><h2>{title}</h2><ul className="rows">{items.map((b, n) => <Line key={b.f.item.id} b={b} n={n} onStock={() => setStock(b.f.item)} />)}</ul></section>
  return <div className="page narrow">
    <div className="bar"><h1>Einkaufsliste</h1>{(s.out.length > 0 || s.soon.length > 0) && <button className="btn" onClick={() => copyText(shoppingText(m, h), 'Einkaufsliste kopiert')}><ClipboardCopy size={18} />Kopieren</button>}</div>
    {left === 0 ? <Empty icon="party-popper" title="Der Stand ist zu Ende"><p>Der letzte Tag ({date(keyDay(m.settings.until!))}) ist vorbei. Kaufen lohnt sich nicht mehr. Geht es doch weiter, ändere die Tage unter „Stand“.</p><a className="btn" href="#stand">Tage ändern</a></Empty>
    : !m.items.some(i => i.track) ? <Empty icon="shopping-bags" title="Noch nichts zu zählen"><p>Lege Artikel mit Bestand an, dann schreibt sich diese Liste von selbst.</p><a className="btn main" href="#artikel/neu">Artikel anlegen</a></Empty> : <>
      <section className="debt-hero shop"><div><span>Kostet ungefähr</span><strong>{money(s.cost, true)}</strong></div><div className="credit"><span>Bringt dir an Plus</span><strong>{money(s.gain, true)}</strong></div>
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
function Line({ b: { f, gain, top }, n, onStock }: { b: Buy; n: number; onStock: () => void }) {
  return <motion.li initial={{ opacity: 0, x: -12 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: n * 0.03 }}>
    <Pic look={f.item} name={f.item.name} size={46} /><div className="grow"><b>{f.item.name}{top && <em className="star"><Star size={13} fill="currentColor" />Bringt viel Plus</em>}</b><small className={'lvl ' + f.level}>{lasts(f)}</small>
      <small>{f.learned ? `Ø ${num(f.perDay, 1)} pro Tag${gain > 0 ? `, bringt ca. ${money(gain, true)} Plus` : ''}` : 'Menge kann ich erst nach dem ersten Verkaufstag schätzen'}</small></div>
    {f.buy > 0 && <strong className="need">{f.buy}<small>Stück</small></strong>}
    <button className="btn" aria-label={`${f.item.name} eingekauft`} onClick={onStock}><PackagePlus size={18} /><span className="wide-only">Eingekauft</span></button>
  </motion.li>
}
