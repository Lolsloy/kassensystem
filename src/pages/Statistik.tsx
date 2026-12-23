import { motion } from 'motion/react'
import { ChevronLeft, ChevronRight, Download, Plus, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { date, money, num, parseMoney, time } from '../lib/format'
import { addDays, dayStart, forecasts, habits, perDay, perHour, topItems, totals } from '../lib/stats'
import { add, patch, remove, useKasse } from '../lib/store'
import { Columns } from '../ui/Chart'
import { Count, Empty, Field, Modal, Pic, Seg, toast } from '../ui/base'
import { lasts } from './Artikel'

const WD = ['Sonntag', 'Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag']
const PAY = { cash: 'Bar', card: 'Karte', tab: 'Angeschrieben' }
const pct = (a: number, b: number) => Math.round((a - b) / Math.abs(b) * 100)

export function Statistik() {
  const { model: m } = useKasse()
  const today = dayStart(Date.now())
  const [span, setSpan] = useState<1 | 7 | 30>(1), [day, setDay] = useState(today), [exp, setExp] = useState(false), [more, setMore] = useState(10)
  const to = addDays(span === 1 ? day : today, 1), from = addDays(to, -span)
  const t = totals(m, from, to)
  const [sort, setSort] = useState<'qty' | 'plus'>('qty')
  const top = topItems(m, from, to).sort((a, b) => b[sort] - a[sort])
  // Vergleich: bei einem Tag der Schnitt der letzten 7 Verkaufstage davor, sonst der gleich lange Zeitraum davor
  const before = span === 1 ? [...new Set(m.valid.filter(s => s.ts < day).map(s => dayStart(s.ts)))].slice(0, 7).map(d => totals(m, d, addDays(d, 1)).plus) : [totals(m, addDays(from, -span), from).plus]
  const base = before.length ? before.reduce((a, b) => a + b, 0) / before.length : 0
  const diff = base > 0 && (span > 1 || day < today) ? pct(t.plus, base) : null
  const chart = span === 1 ? perHour(m, day) : perDay(m, from, to)
  const urgent = forecasts(m).filter(f => ['leer', 'knapp', 'bald'].includes(f.level)).slice(0, 5)
  const hab = habits(m), goal = m.settings.goal, best = Math.max(1, ...top.map(x => x[sort]))
  const sales = m.sales.filter(s => s.ts >= from && s.ts < to), costs = m.expenses.filter(e => e.ts >= from && e.ts < to)
  const isToday = span === 1 && day === today
  const word = span === 1 ? (isToday ? 'heute' : 'an diesem Tag') : `in ${span} Tagen`
  const csv = () => {
    const q = (s: string) => `"${(/^[=+\-@\t]/.test(s) ? "'" + s : s).replace(/"/g, '""')}"`, n = (c: number) => (c / 100).toFixed(2).replace('.', ',')
    const lines = ['Datum;Uhrzeit;Artikel;Menge;Einzelpreis;Summe;Einkaufspreis;Bezahlt mit;Person;Verkauft von;Storno',
      ...sales.flatMap(s => s.lines.map(l => [date(s.ts, { day: '2-digit', month: '2-digit', year: 'numeric' }), time(s.ts), q(l.name), l.qty, n(l.price), n(l.price * l.qty), n(l.cost), PAY[s.pay], q(m.people.find(p => p.id === s.personId)?.name ?? ''), q(s.seller ?? ''), s.void ? 'ja' : ''].join(';')))]
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['\ufeff' + lines.join('\r\n')], { type: 'text/csv' })); a.download = 'verkaeufe.csv'; a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 1000)
  }
  return (
    <div className="page">
      <div className="bar"><h1>Statistik</h1>
        <Seg label="Zeitraum" value={span} onChange={s => { setSpan(s); setDay(today) }} options={[[1, 'Tag'], [7, '7 Tage'], [30, '30 Tage']]} />
        {span === 1 && <div className="daynav"><button className="round" aria-label="Tag zurück" onClick={() => setDay(addDays(day, -1))}><ChevronLeft size={20} /></button><b>{isToday ? 'Heute' : date(day)}</b><button className="round" aria-label="Tag vor" disabled={isToday} onClick={() => setDay(addDays(day, 1))}><ChevronRight size={20} /></button></div>}
      </div>
      {!m.sales.length && !m.expenses.length ? <Empty icon="party-popper" title="Hier wächst deine Statistik"><p>Nach dem ersten Verkauf siehst du dein Plus, deine Renner und was bald ausgeht.</p><a className="btn main" href="#kasse">Zur Kasse</a></Empty> : <div className="stats">
        <section className="hero">
          <div><span>{span === 1 ? (isToday ? 'Plus heute' : 'Plus an diesem Tag') : `Plus in ${span} Tagen`}</span><strong className={t.plus < 0 ? 'neg' : ''}><Count value={t.plus} format={money} /></strong>
            <p>{diff !== null ? `${diff >= 0 ? '▲' : '▼'} ${Math.abs(diff)} % ${span === 1 ? 'gegenüber deinem Schnitt' : `gegenüber den ${span} Tagen davor`}` : isToday && base > 0 ? `Dein Schnitt liegt bei ${money(base)} pro Verkaufstag` : 'Umsatz minus Einkauf und Ausgaben'}</p></div>
          {goal > 0 && span === 1 && <div className="ring" role="img" aria-label={`${Math.round(t.revenue / goal * 100)} Prozent vom Tagesziel`}><svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="42" /><motion.circle className="fg" cx="50" cy="50" r="42" initial={{ pathLength: 0 }} animate={{ pathLength: Math.min(1, t.revenue / goal) }} transition={{ duration: 1, ease: 'easeOut' }} /></svg><b>{Math.round(t.revenue / goal * 100)} %</b><small>Tagesziel</small></div>}
          <dl><div><dt>Umsatz</dt><dd><Count value={t.revenue} format={money} /></dd></div><div><dt>Wareneinsatz</dt><dd>{t.goods > 0 && "−"}{money(t.goods)}</dd></div><div><dt>Ausgaben</dt><dd>{t.expenses > 0 && "−"}{money(t.expenses)}</dd></div><div><dt>Verkäufe</dt><dd>{num(t.count)}</dd></div><div><dt>Pro Verkauf</dt><dd>{money(t.count ? t.revenue / t.count : 0)}</dd></div></dl>
        </section>
        <section className="card span2"><h2>{span === 1 ? 'Verlauf nach Stunden' : 'Verlauf nach Tagen'}</h2>
          {chart.length && t.count + costs.length ? <Columns key={from + '-' + span} data={chart} title={`Umsatz und Plus ${word}`} label={(b, long) => (span === 1 ? `${new Date(b.from).getHours()}${long ? ' bis ' + (new Date(b.from).getHours() + 1) : ''} Uhr` : date(b.from, long ? undefined : { day: 'numeric', month: 'numeric' }))} /> : <p className="muted">Keine Verkäufe {word}.</p>}
        </section>
        <section className="card"><div className="card-head"><h2>Bald leer</h2><a className="link" href="#artikel/einkaufen">Einkaufszettel</a></div>
          {urgent.length ? <ul className="rows">{urgent.map(f => <li key={f.item.id}><Pic look={f.item} name={f.item.name} size={40} /><div className="grow"><b>{f.item.name}</b><small className={'lvl ' + f.level}>{lasts(f)}</small></div>{f.buy > 0 && <strong className="need">{f.buy}<small>kaufen</small></strong>}</li>)}</ul> : <p className="muted">Alles reicht noch für die nächsten {m.settings.horizon} Verkaufstage.</p>}
        </section>
        <section className="card span2"><div className="card-head"><h2>Am meisten verkauft</h2><Seg label="Sortierung" value={sort} onChange={setSort} options={[['qty', 'Stück'], ['plus', 'Plus']]} /></div>
          {top.length ? <ol className="top">{top.slice(0, 8).map((x, i) => <motion.li key={x.itemId || 'frei'} layout><Pic look={m.itemById.get(x.itemId)} name={x.name} size={38} /><div className="grow"><div className="top-text"><b>{x.name}</b><span>{sort === 'qty' ? `${num(x.qty)} Stück` : money(x.plus)}</span></div><i className="hbar" title={`${num(x.qty)} Stück, ${money(x.revenue)} Umsatz, ${money(x.plus)} Plus`}><motion.u initial={{ width: 0 }} animate={{ width: Math.max(0, x[sort] / best * 100) + '%' }} transition={{ delay: i * 0.05, type: 'spring', stiffness: 120, damping: 20 }} /></i></div></motion.li>)}</ol> : <p className="muted">Keine Verkäufe {word}.</p>}
        </section>
        <section className="card"><h2>So wurde bezahlt</h2><dl className="list">{(['cash', 'card', 'tab'] as const).map(k => <div key={k}><dt>{PAY[k]}</dt><dd>{money(t[k])}</dd></div>)}</dl>
          <h2>Gelernt</h2>{hab ? <dl className="list"><div><dt>Bester Wochentag</dt><dd>{WD[hab.weekday]}, Ø {money(hab.weekdayAvg, true)}</dd></div><div><dt>Stärkste Stunde</dt><dd>{hab.hour} bis {hab.hour + 1} Uhr</dd></div><div><dt>Rekordtag</dt><dd>{date(hab.record.day)}, {money(hab.record.revenue, true)}</dd></div></dl> : <p className="muted">Ab 3 Verkaufstagen steht hier dein bester Wochentag und deine stärkste Stunde.</p>}
        </section>
        <section className="card span2"><div className="card-head"><h2>Verkäufe</h2><button className="btn" onClick={csv} disabled={!sales.length}><Download size={18} />Für Excel</button></div>
          {sales.length ? <ul className="rows log">{sales.slice(0, more).map(s => <li key={s.id} className={s.void ? 'void' : ''}><div className="grow"><b>{s.lines.map(l => `${l.qty}× ${l.name}`).join(', ')}</b><small>{span > 1 && date(s.ts) + ', '}{time(s.ts)}, {PAY[s.pay]}{s.personId ? ` bei ${m.people.find(p => p.id === s.personId)?.name ?? 'gelöschter Person'}` : ''}{s.seller ? `, von ${s.seller}` : ''}{s.void ? ', storniert' : ''}</small></div><strong>{money(s.total)}</strong>
            <button className="link" onClick={() => { patch('sale', s.id, { void: !s.void }); toast(s.void ? 'Verkauf zählt wieder' : 'Verkauf storniert, Bestand ist zurück', { undo: () => patch('sale', s.id, { void: !!s.void }) }) }}>{s.void ? 'Zurückholen' : 'Storno'}</button></li>)}</ul> : <p className="muted">Keine Verkäufe {word}.</p>}
          {sales.length > more && <button className="link" onClick={() => setMore(more + 30)}>Mehr anzeigen ({sales.length - more})</button>}
        </section>
        <section className="card"><div className="card-head"><h2>Ausgaben</h2><button className="btn" onClick={() => setExp(true)}><Plus size={18} />Neu</button></div>
          {costs.length ? <ul className="rows">{costs.map(e => <li key={e.id}><div className="grow"><b>{e.note}</b><small>{date(e.ts)}</small></div><strong>{money(e.amount)}</strong><button className="round" aria-label={`${e.note} löschen`} onClick={() => { remove(e.id); toast('Ausgabe gelöscht', { undo: () => patch('expense', e.id, {}) }) }}><Trash2 size={16} /></button></li>)}</ul> : <p className="muted">Standgebühr, Strom, Servietten: trag es ein, dann stimmt dein Plus. Ware nicht, die zählt schon über den Einkaufspreis.</p>}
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
