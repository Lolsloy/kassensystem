import { AnimatePresence, motion } from 'motion/react'
import { ArrowDownLeft, ArrowUpRight, Pencil, Search, Trash2, UserPlus, X } from 'lucide-react'
import { useState } from 'react'
import { date, matches, money, parseMoney, same } from '../lib/format'
import { add, patch, remove, useKasse } from '../lib/store'
import { Count, Empty, Field, Modal, Pic, Seg, toast } from '../ui/base'

export function Schulden() {
  const { model: m } = useKasse()
  const [q, setQ] = useState(''), [open, setOpen] = useState<string | null>(null)
  const bal = (id: string) => m.balance.get(id) ?? 0
  const list = m.people.filter(p => matches(p.name + ' ' + (p.note ?? ''), q)).sort((a, b) => bal(b.id) - bal(a.id))
  const total = m.people.reduce((a, p) => a + Math.max(0, bal(p.id)), 0), owing = m.people.filter(p => bal(p.id) > 0).length
  const max = Math.max(1, ...m.people.map(p => bal(p.id)))
  const isNew = q.trim() && !m.people.some(p => same(p.name, q))
  const create = () => { setOpen(add('person', { name: q.trim() })); setQ('') }
  const person = m.people.find(p => p.id === open)
  return (
    <div className="page narrow">
      <h1>Schulden</h1>
      <section className="debt-hero"><div><span>Insgesamt offen</span><strong><Count value={total} format={money} /></strong></div><p>{owing === 0 ? 'Niemand schuldet dir etwas.' : owing === 1 ? 'bei 1 Person' : `bei ${owing} Personen`}</p></section>
      <form className="search tall" onSubmit={e => { e.preventDefault(); if (isNew && !list.length) create(); else if (list.length === 1) setOpen(list[0].id) }}>
        <Search size={20} /><input value={q} onChange={e => setQ(e.target.value)} placeholder="Name suchen oder neu eintippen" aria-label="Person suchen" />{q && <button type="button" aria-label="Suche löschen" onClick={() => setQ('')}><X size={18} /></button>}
      </form>
      {isNew && <button className="btn main" onClick={create}><UserPlus size={18} />„{q.trim()}“ neu anlegen</button>}
      {!m.people.length && !q ? <Empty icon="money-with-wings" title="Noch niemand aufgeschrieben"><p>Tippe oben einen Namen ein oder wähle beim Kassieren „Aufschreiben“.</p></Empty>
        : <ul className="rows card"><AnimatePresence initial={false}>{list.map(p => <motion.li key={p.id} layout exit={{ opacity: 0 }}>
          <button className="plain person" onClick={() => setOpen(p.id)}>
            <Pic name={p.name} size={46} color={bal(p.id) > 0 ? 'var(--berry)' : 'var(--good)'} />
            <span className="grow"><b>{p.name}</b>{bal(p.id) > 0 ? <i className="meter"><motion.u initial={{ width: 0 }} animate={{ width: bal(p.id) / max * 100 + '%' }} /></i> : <small>{bal(p.id) < 0 ? 'hat Guthaben' : 'alles bezahlt'}</small>}</span>
            <strong className={bal(p.id) > 0 ? 'owe' : ''}>{money(Math.abs(bal(p.id)))}</strong>
          </button></motion.li>)}</AnimatePresence></ul>}
      <Modal open={!!person} onClose={() => setOpen(null)} title={person?.name ?? ''}>{person && <PersonView id={person.id} onDone={() => setOpen(null)} />}</Modal>
    </div>
  )
}

function PersonView({ id, onDone }: { id: string; onDone: () => void }) {
  const { model: m } = useKasse()
  const p = m.people.find(x => x.id === id)!, bal = m.balance.get(id) ?? 0
  const [mode, setMode] = useState<'pay' | 'owe'>(bal > 0 ? 'pay' : 'owe'), [v, setV] = useState(''), [note, setNote] = useState('')
  const [edit, setEdit] = useState(false), [name, setName] = useState(p.name)
  const c = parseMoney(v), ok = c !== null && c > 0
  const book = (amount: number) => {
    const d = add('debt', { personId: id, amount, ts: Date.now(), ...(note.trim() ? { note: note.trim() } : {}) })
    setV(''); setNote(''); toast(amount < 0 ? `${money(-amount)} bezahlt` : `${money(amount)} aufgeschrieben`, { undo: () => remove(d) })
  }
  const log = [
    ...m.debts.filter(d => d.personId === id).map(d => ({ id: d.id, ts: d.ts, amount: d.amount, text: d.note || (d.amount < 0 ? 'Bezahlt' : 'Aufgeschrieben'), debt: true })),
    ...m.valid.filter(s => s.personId === id).map(s => ({ id: s.id, ts: s.ts, amount: s.total, text: s.lines.map(l => `${l.qty}× ${l.name}`).join(', '), debt: false })),
  ].sort((a, b) => b.ts - a.ts)
  return <>
    <div className={'balance' + (bal > 0 ? ' owe' : '')}><span>{bal > 0 ? 'Schuldet dir' : bal < 0 ? 'Hat Guthaben' : 'Alles bezahlt'}</span><strong><Count value={Math.abs(bal)} format={money} /></strong>
      {bal > 0 && <button className="btn main" onClick={() => book(-bal)}>Alles bezahlt</button>}</div>
    <form onSubmit={e => { e.preventDefault(); if (ok) book(mode === 'pay' ? -c : c) }}>
      <Seg label="Buchung" value={mode} onChange={setMode} options={[['owe', <><ArrowUpRight size={16} /> Mehr Schulden</>], ['pay', <><ArrowDownLeft size={16} /> Hat bezahlt</>]]} />
      <div className="pair"><Field label="Betrag"><input inputMode="decimal" value={v} onChange={e => setV(e.target.value)} placeholder="0,00" /></Field><Field label="Notiz"><input value={note} onChange={e => setNote(e.target.value)} maxLength={60} placeholder={mode === 'owe' ? 'z. B. 2 Bier' : 'z. B. bar'} /></Field></div>
      <button className="btn main" disabled={!ok}>{mode === 'owe' ? 'Aufschreiben' : 'Zahlung eintragen'}</button>
    </form>
    <h3>Verlauf</h3>
    {log.length ? <ul className="rows log">{log.map(l => <li key={l.id}><div className="grow"><b>{l.text}</b><small>{date(l.ts)}</small></div><strong className={l.amount > 0 ? 'owe' : 'paid'}>{l.amount > 0 ? '+' : '−'}{money(Math.abs(l.amount))}</strong>{l.debt && <button className="round" aria-label="Eintrag löschen" onClick={() => { remove(l.id); toast('Eintrag gelöscht', { undo: () => patch('debt', l.id, {}) }) }}><Trash2 size={16} /></button>}</li>)}</ul> : <p className="muted">Noch keine Einträge.</p>}
    {edit ? <form className="inline" onSubmit={e => { e.preventDefault(); if (name.trim()) { patch('person', id, { name: name.trim() }); setEdit(false) } }}><input autoFocus value={name} onChange={e => setName(e.target.value)} maxLength={40} aria-label="Name" /><button className="btn main">Speichern</button></form>
      : <div className="actions"><button className="btn quiet" onClick={() => setEdit(true)}><Pencil size={16} />Umbenennen</button>
        <button className="btn danger" disabled={bal !== 0} title={bal ? 'Geht erst, wenn alles ausgeglichen ist' : ''} onClick={() => { remove(id); toast(`${p.name} gelöscht`, { undo: () => patch('person', id, {}) }); onDone() }}><Trash2 size={16} />Löschen</button></div>}
  </>
}
