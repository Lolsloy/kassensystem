import { AnimatePresence, motion } from 'motion/react'
import { Pause, Pencil, Play, Plus, Search, Trash2 } from 'lucide-react'
import { useEffect, useState, type FormEvent } from 'react'
import { search } from '../lib/search'
import { centsToInput, date, money, num, parseMoney, time } from '../lib/format'
import type { Model } from '../lib/model'
import { covers, offerPrice, when, type When } from '../lib/offers'
import { dayKey, dayStart, keyDay } from '../lib/stats'
import { add, patch, remove, useKasse } from '../lib/store'
import type { Offer, With } from '../lib/types'
import { Empty, Field, Pic, Seg, toast } from './base'

/** Uhrzeit, die mitläuft: so fangen Aktionen pünktlich an und hören pünktlich auf. */
export function useNow(every = 5000) {
  const [now, set] = useState(Date.now)
  useEffect(() => { const t = setInterval(() => set(Date.now()), every); return () => clearInterval(t) }, [every])
  return now
}
export const parsePercent = (s: string) => { const n = Number(s.replace(',', '.').replace(/[^\d.]/g, '')); return s.trim() && n > 0 && n <= 100 ? n : null }
export const deal = (o: Pick<Offer, 'kind' | 'value'>) => (o.kind === 'percent' ? `−${num(o.value, 1)} %` : money(o.value))
export function target(m: Model, o: Pick<Offer, 'scope' | 'ids'>) {
  if (o.scope === 'all') return 'Alles'
  const names = (o.scope === 'cat' ? m.categories : m.items).filter(x => o.ids.includes(x.id)).map(x => x.name)
  return !names.length ? 'Nichts mehr davon da' : names.length > 3 ? `${names.slice(0, 2).join(', ')} und ${names.length - 2} weitere` : names.join(', ')
}
const dayWord = (t: number, now: number) => { const d = Math.round((dayStart(t) - dayStart(now)) / 86400000); return d === 0 ? 'heute' : d === 1 ? 'morgen' : date(t) }
export const until = (w: When, now: number) => (w.to - now > 86400000 ? `bis ${date(w.to - 1)}` : `bis ${time(w.to) === '00:00' ? 'Mitternacht' : time(w.to) + ' Uhr'}`)
const status = (o: Offer, now: number) => { const w = when(o, now); return w.state === 'on' ? `Läuft ${until(w, now)}` : w.state === 'soon' ? `Startet ${dayWord(w.from, now)}${o.start ? ` um ${o.start} Uhr` : ''}` : w.state === 'off' ? 'Angehalten' : `Vorbei seit ${date(w.to - 1)}` }

export function OfferList() {
  const { model: m } = useKasse(), now = useNow()
  const [edit, setEdit] = useState<With<Offer> | 'new' | null>(null)
  if (edit) return <OfferForm offer={edit === 'new' ? null : edit} onDone={() => setEdit(null)} />
  const order = { on: 0, soon: 1, off: 2, over: 3 }
  const list = m.offers.map(o => ({ o, w: when(o, now) })).sort((a, b) => order[a.w.state] - order[b.w.state] || a.w.from - b.w.from)
  return <>
    {!list.length ? <Empty icon="label" title="Noch keine Aktion"><p>Lege fest, was wann günstiger ist. Die Kasse rechnet dann von selbst mit dem neuen Preis.</p></Empty>
      : <ul className="rows"><AnimatePresence initial={false}>{list.map(({ o, w }) => <motion.li key={o.id} layout exit={{ opacity: 0 }} className={w.state === 'over' || w.state === 'off' ? 'dim' : ''}>
        <span className={'deal ' + w.state}>{deal(o)}</span>
        <button className="plain grow" onClick={() => setEdit(o)}><b>{o.name}</b>{o.name !== target(m, o) && <small>{target(m, o)}</small>}<small className={w.state === 'on' ? 'live-txt' : ''}>{status(o, now)}</small></button>
        {w.state !== 'over' && <button className="round" aria-label={o.off ? `${o.name} fortsetzen` : `${o.name} anhalten`} title={o.off ? 'Fortsetzen' : 'Anhalten'} onClick={() => patch('offer', o.id, { off: !o.off })}>{o.off ? <Play size={18} /> : <Pause size={18} />}</button>}
        <button className="round" aria-label={`${o.name} bearbeiten`} onClick={() => setEdit(o)}><Pencil size={18} /></button>
      </motion.li>)}</AnimatePresence></ul>}
    <button className="btn main big" onClick={() => setEdit('new')}><Plus size={20} />Neue Aktion</button>
  </>
}

const clock = (t: number) => { const d = new Date(t); return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}` }
function OfferForm({ offer: o, onDone }: { offer: With<Offer> | null; onDone: () => void }) {
  const { model: m } = useKasse()
  const [scope, setScope] = useState<Offer['scope']>(o?.scope ?? 'cat'), [ids, setIds] = useState<string[]>(o?.ids ?? []), [q, setQ] = useState('')
  const [kind, setKind] = useState<Offer['kind']>(o?.kind ?? 'percent'), [v, setV] = useState(!o ? '' : o.kind === 'percent' ? String(o.value).replace('.', ',') : centsToInput(o.value))
  const today = dayKey(Date.now())
  const [from, setFrom] = useState(o?.from ?? today), [last, setLast] = useState(o?.until ?? today)
  const [all, setAll] = useState(o ? !o.start : false), [start, setStart] = useState(o?.start ?? clock(Date.now())), [end, setEnd] = useState(o?.end ?? clock(Date.now() + 7200000))
  const [name, setName] = useState(o?.name ?? ''), [tried, setTried] = useState(false)
  const value = kind === 'percent' ? parsePercent(v) : parseMoney(v)
  const draft: Offer = { name: '', scope, ids: scope === 'all' ? [] : ids, kind, value: value ?? 0, from, until: last < from ? from : last, start: all ? undefined : start, end: all ? undefined : end, off: false }
  const hit = m.items.filter(i => covers(draft, i)), valid = value !== null && value >= 0
  const cheaper = valid ? hit.filter(i => offerPrice(draft, i.price) < i.price) : [], loss = cheaper.filter(i => offerPrice(draft, i.price) < i.cost)
  const w = when(draft)
  const err = {
    ids: scope !== 'all' && !ids.length ? (scope === 'cat' ? 'Wähle mindestens eine Kategorie.' : 'Wähle mindestens einen Artikel.') : '',
    v: !valid ? (kind === 'percent' ? 'Bitte 1 bis 100 eingeben.' : 'Bitte einen Preis eingeben, z. B. 1,50.') : hit.length && !cheaper.length ? 'Damit wird nichts günstiger.' : '',
    time: !all && (!start || !end) ? 'Bitte beide Uhrzeiten eingeben.' : !all && start === end ? 'Anfang und Ende sind gleich.' : w.state === 'over' ? 'Diese Zeit ist schon vorbei.' : '',
  }
  const toggle = (id: string) => setIds(ids.includes(id) ? ids.filter(x => x !== id) : [...ids, id])
  const save = (e: FormEvent) => {
    e.preventDefault(); setTried(true)
    if (err.ids || err.v || err.time) return
    const data = { ...draft, name: name.trim() || target(m, draft) }
    if (o) patch('offer', o.id, data); else add('offer', data)
    toast(w.state === 'on' ? 'Die Aktion läuft' : 'Die Aktion ist geplant'); onDone()
  }
  const night = !all && start && end && end < start
  return <form onSubmit={save} noValidate>
    <div className="field"><span>Was wird günstiger?</span><Seg label="Was" value={scope} onChange={s => { setScope(s); setIds([]) }} options={[['all', 'Alles'], ['cat', 'Kategorie'], ['item', 'Artikel']]} />
      {scope === 'cat' && (m.categories.length ? <div className="chips pickchips">{m.categories.map(c => <button type="button" key={c.id} aria-pressed={ids.includes(c.id)} onClick={() => toggle(c.id)}><Pic look={c} name={c.name} size={24} color={c.color} />{c.name}</button>)}</div> : <p className="muted">Du hast noch keine Kategorien.</p>)}
      {scope === 'item' && <>{m.items.length > 8 && <div className="search small"><Search size={18} /><input value={q} onChange={e => setQ(e.target.value)} placeholder="Artikel suchen" aria-label="Artikel suchen" /></div>}
        <div className="picklist checks">{search(m.items, q, i => i.name).map(i => <label key={i.id}><input type="checkbox" checked={ids.includes(i.id)} onChange={() => toggle(i.id)} /><Pic look={i} name={i.name} size={34} /><b>{i.name}</b><small>{money(i.price)}</small></label>)}</div></>}
      {tried && err.ids && <small className="err">{err.ids}</small>}</div>
    <div className="field"><span>Wie viel günstiger?</span><Seg label="Rabattart" value={kind} onChange={k => { setKind(k); setV('') }} options={[['percent', 'Prozent'], ['price', 'Neuer Preis']]} />
      <input inputMode="decimal" value={v} onChange={e => setV(e.target.value)} placeholder={kind === 'percent' ? '20' : '1,50'} aria-label={kind === 'percent' ? 'Rabatt in Prozent' : 'Neuer Preis pro Stück'} />
      {kind === 'percent' && <div className="chips">{[10, 20, 30, 50].map(x => <button type="button" key={x} aria-pressed={value === x} onClick={() => setV(String(x))}>{x} %</button>)}</div>}
      {tried && err.v && <small className="err">{err.v}</small>}</div>
    <div className="pair"><Field label="Erster Tag"><input type="date" required value={from} onChange={e => { if (!e.target.value) return; setFrom(e.target.value); if (last < e.target.value) setLast(e.target.value) }} /></Field>
      <Field label="Letzter Tag"><input type="date" required min={from} value={last} onChange={e => e.target.value && setLast(e.target.value < from ? from : e.target.value)} /></Field></div>
    <label className="check"><input type="checkbox" checked={all} onChange={e => setAll(e.target.checked)} /><span>Den ganzen Tag</span></label>
    {!all && <div className="pair"><Field label="Von"><input type="time" value={start} onChange={e => setStart(e.target.value)} /></Field><Field label="Bis" hint={night ? 'Endet am nächsten Tag' : ''}><input type="time" value={end} onChange={e => setEnd(e.target.value)} /></Field></div>}
    {tried && err.time && <p className="err" role="alert">{err.time}</p>}
    <Field label="Name der Aktion" hint="Kann leer bleiben."><input value={name} onChange={e => setName(e.target.value)} maxLength={30} placeholder="z. B. Happy Hour" /></Field>
    {cheaper.length > 0 && !err.time && <div className="balance preview"><p><b>{last === from ? `Am ${date(keyDay(from))}` : `Jeden Tag vom ${date(keyDay(from))} bis ${date(keyDay(last))}`}{all ? ', den ganzen Tag' : `, ${start} bis ${end} Uhr`}</b></p>
      <ul>{cheaper.slice(0, 4).map(i => <li key={i.id}><span>{i.name}</span><span><s>{money(i.price)}</s> <b>{money(offerPrice(draft, i.price))}</b></span></li>)}</ul>{cheaper.length > 4 && <small>und {cheaper.length - 4} weitere Artikel</small>}
      {loss.length > 0 && <p className="err">Achtung, unter dem Einkaufspreis: {loss.slice(0, 3).map(i => i.name).join(', ')}{loss.length > 3 ? ` und ${loss.length - 3} weitere` : ''}. Damit machst du Minus.</p>}</div>}
    <div className="actions">{o && <button type="button" className="btn danger" onClick={() => { remove(o.id); toast('Aktion gelöscht', { undo: () => patch('offer', o.id, {}) }); onDone() }}><Trash2 size={18} />Löschen</button>}<button type="button" className="btn" onClick={onDone}>Zurück</button><button className="btn main">{o ? 'Speichern' : 'Aktion anlegen'}</button></div>
  </form>
}
