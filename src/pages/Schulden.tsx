import { AnimatePresence, motion } from 'motion/react'
import { ArrowDownLeft, ArrowUpRight, Pencil, Plus, Search, Trash2, UserPlus, X } from 'lucide-react'
import { useState } from 'react'
import { search } from '../lib/search'
import { money, parseMoney, same } from '../lib/format'
import { historyOf } from '../lib/history'
import { heavy } from '../lib/model'
import { add, patch, remove, useKasse } from '../lib/store'
import { PinReset } from '../ui/PinReset'
import { Facts, History } from '../ui/History'
import { Count, Empty, Field, Modal, Pic, Seg, toast } from '../ui/base'

export function Schulden() {
  const { model: m } = useKasse()
  const [only, setOnly] = useState<'all' | 'owe' | 'credit'>('all')
  const [q, setQ] = useState(''), [open, setOpen] = useState<string | null>(null), [give, setGive] = useState(false)
  const bal = (id: string) => m.balance.get(id) ?? 0
  const list = search(m.people, q, p => p.name + ' ' + (p.note ?? '')).filter(p => only === 'all' || (only === 'owe' ? bal(p.id) > 0 : bal(p.id) < 0)).sort((a, b) => bal(b.id) - bal(a.id))
  const total = m.people.reduce((a, p) => a + Math.max(0, bal(p.id)), 0), credit = m.people.reduce((a, p) => a + Math.max(0, -bal(p.id)), 0)
  const owing = m.people.filter(p => bal(p.id) > 0).length, having = m.people.filter(p => bal(p.id) < 0).length
  const max = Math.max(1, ...m.people.map(p => Math.abs(bal(p.id))))
  const isNew = q.trim() && !m.people.some(p => same(p.name, q))
  const create = () => { setOpen(add('person', { name: q.trim() })); setQ('') }
  const person = m.people.find(p => p.id === open)
  return (
    <div className="page narrow">
      <div className="bar"><h1>Konten</h1><button className="btn main plus" onClick={() => setGive(true)}><Plus size={20} />Guthaben</button></div>
      <section className="debt-hero"><div><span>Schulden bei dir</span><strong><Count value={total} format={money} /></strong><p>{owing === 1 ? 'von 1 Person' : `von ${owing} Personen`}</p></div><div className="credit"><span>Guthaben</span><strong><Count value={credit} format={money} /></strong><p>{having === 1 ? 'von 1 Person' : `von ${having} Personen`}</p></div></section>
      <form className="search tall" onSubmit={e => { e.preventDefault(); if (isNew && !list.length) create(); else if (list.length === 1) setOpen(list[0].id) }}>
        <Search size={20} /><input value={q} onChange={e => setQ(e.target.value)} placeholder="Name suchen oder neu eintippen" aria-label="Person suchen" />{q && <button type="button" aria-label="Suche löschen" onClick={() => setQ('')}><X size={18} /></button>}
      </form>
      {m.people.length > 0 && <Seg label="Filter" value={only} onChange={setOnly} options={[['all', 'Alle'], ['owe', 'Schulden'], ['credit', 'Guthaben']]} />}
      {isNew && <button className="btn main" onClick={create}><UserPlus size={18} />„{q.trim()}“ neu anlegen</button>}
      {!m.people.length && !q ? <Empty icon="money-with-wings" title="Noch keine Konten"><p>Tippe oben einen Namen ein. Wer vorher zahlt, hat Guthaben. Wer später zahlt, hat Schulden.</p></Empty>
        : !list.length ? <p className="muted">Hier ist niemand.</p> : <ul className="rows card"><AnimatePresence initial={false}>{list.map(p => <motion.li key={p.id} layout exit={{ opacity: 0 }}>
          <button className="plain person" onClick={() => setOpen(p.id)}>
            <Pic name={p.name} size={46} color={bal(p.id) > 0 ? 'var(--berry)' : 'var(--good)'} />
            <span className="grow"><b>{p.name}</b><small>{bal(p.id) > 0 ? (heavy(bal(p.id), m.settings.limit) ? <span className="mark">Viel Schulden</span> : 'Schulden') : bal(p.id) < 0 ? 'Guthaben' : 'ausgeglichen'}</small>{bal(p.id) !== 0 && <i className={'meter' + (bal(p.id) < 0 ? ' credit' : '')}><motion.u initial={{ width: 0 }} animate={{ width: Math.abs(bal(p.id)) / max * 100 + '%' }} /></i>}</span>
            <strong className={bal(p.id) > 0 ? 'owe' : bal(p.id) < 0 ? 'paid' : ''}>{money(Math.abs(bal(p.id)))}</strong>
          </button></motion.li>)}</AnimatePresence></ul>}
      <Modal open={!!person} onClose={() => setOpen(null)} title={person?.name ?? ''}>{person && <PersonView id={person.id} onDone={() => setOpen(null)} />}</Modal>
      <Modal open={give} onClose={() => setGive(false)} title="Guthaben eintragen"><GiveForm onDone={() => setGive(false)} /></Modal>
    </div>
  )
}

const stateOf = (n: number) => (n > 0 ? `${money(n)} Schulden` : n < 0 ? `${money(-n)} Guthaben` : 'ausgeglichen')
/** Name hat diesen Betrag gegeben. Gibt es die Person schon, kommt es auf ihr Konto. */
function GiveForm({ onDone }: { onDone: () => void }) {
  const { model: m, meta } = useKasse()
  const [name, setName] = useState(''), [v, setV] = useState(''), [note, setNote] = useState('')
  const c = parseMoney(v), who = m.people.find(p => same(p.name, name)), bal = who ? m.balance.get(who.id) ?? 0 : 0
  const hints = who ? [] : search(m.people, name, p => p.name).slice(0, 6), ok = !!name.trim() && c !== null && c > 0
  return <form onSubmit={e => {
    e.preventDefault(); if (!ok) return
    const personId = who?.id ?? add('person', { name: name.trim() })
    const d = add('debt', { personId, amount: -c, ts: Date.now(), ...(note.trim() ? { note: note.trim() } : {}), ...(meta?.seller ? { seller: meta.seller } : {}) })
    toast(`${who?.name ?? name.trim()} hat ${money(c)} gegeben`, { undo: () => remove(d, ...(who ? [] : [personId])) }); onDone()
  }}>
    <Field label="Wer hat bezahlt?"><input autoFocus value={name} onChange={e => setName(e.target.value)} maxLength={40} placeholder="Name" autoComplete="off" /></Field>
    {hints.length > 0 && <div className="chips">{hints.map(p => <button type="button" key={p.id} onClick={() => setName(p.name)}>{p.name}</button>)}</div>}
    <Field label="Wie viel?"><input inputMode="decimal" value={v} onChange={e => setV(e.target.value)} placeholder="0,00" /></Field>
    <div className="chips">{[500, 1000, 2000, 5000].map(x => <button type="button" key={x} aria-pressed={c === x} onClick={() => setV(String(x / 100))}>{money(x, true)}</button>)}</div>
    <Field label="Notiz" hint="Kann leer bleiben."><input value={note} onChange={e => setNote(e.target.value)} maxLength={60} placeholder="z. B. bar" /></Field>
    {ok && <p className="muted">{who ? `${who.name}: jetzt ${stateOf(bal)}, danach ${stateOf(bal - c)}` : `${name.trim()} ist neu und bekommt ${money(c)} Guthaben.`}</p>}
    <button className="btn main big" disabled={!ok}>Eintragen</button>
  </form>
}

export function PersonView({ id, onDone }: { id: string; onDone: () => void }) {
  const { model: m, meta } = useKasse()
  const p = m.people.find(x => x.id === id)!, bal = m.balance.get(id) ?? 0
  const [mode, setMode] = useState<'pay' | 'owe'>('pay'), [v, setV] = useState(''), [note, setNote] = useState('')
  const [edit, setEdit] = useState(false), [name, setName] = useState(p.name)
  const ids = [id, ...(p.also ?? [])], taken = m.people.some(x => x.id !== id && same(x.name, name))
  const c = parseMoney(v), ok = c !== null && c > 0
  const book = (amount: number) => {
    const d = add('debt', { personId: id, amount, ts: Date.now(), ...(note.trim() ? { note: note.trim() } : {}), ...(meta?.seller ? { seller: meta.seller } : {}) })
    setV(''); setNote(''); toast(amount < 0 ? `${money(-amount)} eingezahlt` : `${money(amount)} abgezogen`, { undo: () => remove(d) })
  }
  const log = historyOf(m, id)
  return <>
    <div className={'balance' + (bal > 0 ? ' owe' : bal < 0 ? ' paid' : '')}><span>{bal > 0 ? 'Schuldet dir' : bal < 0 ? 'Hat Guthaben' : 'Ausgeglichen'}</span><strong><Count value={Math.abs(bal)} format={money} /></strong>
      {bal > 0 && <button className="btn main" onClick={() => book(-bal)}>Hat alles bezahlt</button>}</div>
    <form onSubmit={e => { e.preventDefault(); if (ok) book(mode === 'pay' ? -c : c) }}>
      <Seg label="Buchung" value={mode} onChange={setMode} options={[['pay', <><ArrowDownLeft size={16} /> Zahlt ein</>], ['owe', <><ArrowUpRight size={16} /> Abziehen</>]]} />
      <div className="pair"><Field label="Betrag"><input inputMode="decimal" value={v} onChange={e => setV(e.target.value)} placeholder="0,00" /></Field><Field label="Notiz"><input value={note} onChange={e => setNote(e.target.value)} maxLength={60} placeholder={mode === 'owe' ? 'z. B. 2 Cola' : 'z. B. bar'} /></Field></div>
      {mode === 'pay' && <div className="chips">{[500, 1000, 2000, 5000].map(x => <button type="button" key={x} onClick={() => setV(String(x / 100))}>{money(x, true)}</button>)}</div>}
      {ok && <p className="muted">Danach: {(n => (n > 0 ? `${money(n)} Schulden` : n < 0 ? `${money(-n)} Guthaben` : 'ausgeglichen'))(bal + (mode === 'pay' ? -c : c))}</p>}
      <button className="btn main" disabled={!ok}>{mode === 'owe' ? 'Vom Konto abziehen' : 'Einzahlung eintragen'}</button>
    </form>
    {log.length > 0 && <Facts list={log} />}
    <h3>Verlauf</h3>
    <History list={log} balance={bal} onDelete={x => { remove(x); toast('Eintrag gelöscht', { undo: () => patch('debt', x, {}) }) }} />
    {meta && <PinReset code={meta.code} person={id} name={p.name} />}
    {edit ? <form className="inline" onSubmit={e => { e.preventDefault(); if (taken) toast(`„${name.trim()}“ gibt es schon`, { bad: true }); else if (name.trim()) { ids.forEach(i => patch('person', i, { name: name.trim() })); setEdit(false) } }}><input autoFocus value={name} onChange={e => setName(e.target.value)} maxLength={40} aria-label="Name" /><button className="btn main">Speichern</button></form>
      : <div className="actions"><button className="btn quiet" onClick={() => setEdit(true)}><Pencil size={16} />Umbenennen</button>
        <button className="btn danger" disabled={bal !== 0} title={bal ? 'Geht erst, wenn alles ausgeglichen ist' : ''} onClick={() => { remove(...ids); toast(`${p.name} gelöscht`, { undo: () => ids.forEach(i => patch('person', i, {})) }); onDone() }}><Trash2 size={16} />Löschen</button></div>}
  </>
}
