import { Download, Plus, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { date, money, parseMoney, time } from '../lib/format'
import { forecasts } from '../lib/stats'
import { add, patch, remove, useKasse } from '../lib/store'
import { Empty, Field, Modal, Pic, toast } from '../ui/base'
import { Heatmap, Hero, Paid, PAY, Sellers, TopList, UsageBlock, useRange, Verlauf, Why } from '../ui/StatBlocks'
import { lasts } from './Artikel'


export function Statistik() {
  const { model: m } = useKasse()
  const [r, rangeBar] = useRange(), { span, day, from, to, isToday, word } = r
  const [exp, setExp] = useState(false), [more, setMore] = useState(10)
  const urgent = forecasts(m).filter(f => ['leer', 'knapp', 'bald'].includes(f.level)).slice(0, 5)
  const sales = m.sales.filter(s => s.ts >= from && s.ts < to), costs = m.expenses.filter(e => e.ts >= from && e.ts < to)
  const csv = () => {
    const q = (s: string) => `"${(/^[=+\-@\t]/.test(s) ? "'" + s : s).replace(/"/g, '""')}"`, n = (c: number) => (c / 100).toFixed(2).replace('.', ',')
    const lines = ['Datum;Uhrzeit;Artikel;Menge;Einzelpreis;Rabatt;Summe;Einkaufspreis;Bezahlt mit;Person;Verkauft von;Storno',
      ...sales.flatMap(s => s.lines.map(l => [date(s.ts, { day: '2-digit', month: '2-digit', year: 'numeric' }), time(s.ts), q(l.name), l.qty, n(l.price), n(l.off ?? 0), n(l.price * l.qty - (l.off ?? 0)), n(l.cost), PAY[s.pay], q(m.people.find(p => p.id === s.personId)?.name ?? ''), q(s.seller ?? ''), s.void ? 'ja' : ''].join(';')))]
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['\ufeff' + lines.join('\r\n')], { type: 'text/csv' })); a.download = 'verkaeufe.csv'; a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 1000)
  }
  return (
    <div className="page">
      <div className="bar"><h1>Statistik</h1>
        {rangeBar}
      </div>
      {!m.sales.length && !m.expenses.length && !m.ingredients.length ? <Empty icon="party-popper" title="Hier wächst deine Statistik"><p>Nach dem ersten Verkauf siehst du dein Plus, deine Renner und was bald ausgeht.</p><a className="btn main" href="#kasse">Zur Kasse</a></Empty> : <div className="stats">
        <Hero m={m} r={r} />
        <Verlauf m={m} r={r} />
        <section className="card"><div className="card-head"><h2>Bald leer</h2><a className="link" href="#einkauf">Einkaufsliste</a></div>
          {urgent.length ? <ul className="rows">{urgent.map(f => <li key={f.item.id}><Pic look={f.item} name={f.item.name} size={40} /><div className="grow"><b>{f.item.name}</b><small className={'lvl ' + f.level}>{lasts(f)}</small></div>{f.buy > 0 && <strong className="need">{f.buy}<small>kaufen</small></strong>}</li>)}</ul> : <p className="muted">Alles reicht noch für die nächsten Verkaufstage.</p>}
        </section>
        <Why m={m} r={r} />
        <Paid m={m} r={r} />
        <TopList m={m} r={r} />
        <UsageBlock m={m} r={r} />
        <Sellers m={m} r={r} />
        <Heatmap m={m} />
        <section className="card"><div className="card-head"><h2>Ausgaben</h2><button className="btn" onClick={() => setExp(true)}><Plus size={18} />Neu</button></div>
          {costs.length ? <ul className="rows">{costs.map(e => <li key={e.id}><div className="grow"><b>{e.note}</b><small>{date(e.ts)}</small></div><strong>{money(e.amount)}</strong><button className="round" aria-label={`${e.note} löschen`} onClick={() => { remove(e.id); toast('Ausgabe gelöscht', { undo: () => patch('expense', e.id, {}) }) }}><Trash2 size={16} /></button></li>)}</ul> : <p className="muted">Standgebühr, Strom, Servietten: trag es ein, dann stimmt dein Plus. Ware nicht, die zählt schon über den Einkaufspreis.</p>}
        </section>
        <section className="card full"><div className="card-head"><h2>Verkäufe</h2><button className="btn" onClick={csv} disabled={!sales.length}><Download size={18} />Für Excel</button></div>
          {sales.length ? <ul className="rows log">{sales.slice(0, more).map(s => <li key={s.id} className={s.void ? 'void' : ''}><div className="grow"><b>{s.lines.map(l => `${l.qty}× ${l.name}`).join(', ')}</b><small>{span > 1 && date(s.ts) + ', '}{time(s.ts)}, {PAY[s.pay]}{s.personId ? ` bei ${m.people.find(p => p.id === s.personId)?.name ?? 'gelöschter Person'}` : ''}{s.seller ? `, von ${s.seller}` : ''}{(o => (o ? `, ${money(o)} Rabatt` : ''))(s.lines.reduce((a, l) => a + (l.off ?? 0), 0))}{s.void ? ', storniert' : ''}</small></div><strong>{money(s.total)}</strong>
            <button className="link" onClick={() => { patch('sale', s.id, { void: !s.void }); toast(s.void ? 'Verkauf zählt wieder' : 'Verkauf storniert, Bestand ist zurück', { undo: () => patch('sale', s.id, { void: !!s.void }) }) }}>{s.void ? 'Zurückholen' : 'Storno'}</button></li>)}</ul> : <p className="muted">Keine Verkäufe {word}.</p>}
          {sales.length > more && <button className="link" onClick={() => setMore(more + 30)}>Mehr anzeigen ({sales.length - more})</button>}
        </section>
      </div>}
      <Modal open={exp} onClose={() => setExp(false)} title="Neue Ausgabe"><ExpenseForm ts={isToday || span > 1 ? Date.now() : day + 43200000} onDone={() => setExp(false)} /></Modal>
    </div>
  )
}
function ExpenseForm({ ts, onDone }: { ts: number; onDone: () => void }) {
  const [v, setV] = useState(''), [note, setNote] = useState('')
  const c = parseMoney(v)
  return <form onSubmit={e => { e.preventDefault(); if (c && c > 0) { add('expense', { amount: c, note: note.trim() || 'Ausgabe', ts }); toast('Ausgabe eingetragen'); onDone() } }}>
    <Field label="Betrag"><input autoFocus inputMode="decimal" value={v} onChange={e => setV(e.target.value)} placeholder="25,00" /></Field>
    <Field label="Wofür?" hint={`Zählt zum ${date(ts)}`}><input value={note} onChange={e => setNote(e.target.value)} placeholder="z. B. Standgebühr" maxLength={60} /></Field>
    <button className="btn main" disabled={!c || c <= 0}>Eintragen</button></form>
}
