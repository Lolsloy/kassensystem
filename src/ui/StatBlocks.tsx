import { motion } from 'motion/react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { useState } from 'react'
import { date, money, num } from '../lib/format'
import type { Model } from '../lib/model'
import { addDays, dayStart, habits, heat, paidIn, perDay, perHour, sellers, topItems, totals } from '../lib/stats'
import { Columns } from './Chart'
import { Count, Pic, Seg } from './base'

export const WD = ['Sonntag', 'Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag']
export const PAY = { cash: 'Bar', card: 'Karte', tab: 'Auf Konto' }
export interface Range { span: 1 | 7 | 30; day: number; from: number; to: number; isToday: boolean; word: string }

export function useRange() {
  const today = dayStart(Date.now())
  const [span, setSpan] = useState<1 | 7 | 30>(1), [day, setDay] = useState(today)
  const to = addDays(span === 1 ? day : today, 1), isToday = span === 1 && day === today
  const range: Range = { span, day, to, from: addDays(to, -span), isToday, word: span === 1 ? (isToday ? 'heute' : 'an diesem Tag') : `in ${span} Tagen` }
  const bar = <>
    <Seg label="Zeitraum" value={span} onChange={s => { setSpan(s); setDay(today) }} options={[[1, 'Tag'], [7, '7 Tage'], [30, '30 Tage']]} />
    {span === 1 && <div className="daynav"><button className="round" aria-label="Tag zurück" onClick={() => setDay(addDays(day, -1))}><ChevronLeft size={20} /></button><b>{isToday ? 'Heute' : date(day)}</b><button className="round" aria-label="Tag vor" disabled={isToday} onClick={() => setDay(addDays(day, 1))}><ChevronRight size={20} /></button></div>}
  </>
  return [range, bar] as const
}
interface P { m: Model; r: Range }

export function Hero({ m, r }: P) {
  const { span, day, from, to, isToday } = r, t = totals(m, from, to), goal = m.settings.goal
  // Vergleich: bei einem Tag der Schnitt der letzten 7 Verkaufstage davor, sonst der gleich lange Zeitraum davor
  const before = span === 1 ? [...new Set(m.valid.filter(s => s.ts < day).map(s => dayStart(s.ts)))].slice(0, 7).map(d => totals(m, d, addDays(d, 1)).plus) : [totals(m, addDays(from, -span), from).plus]
  const base = before.length ? before.reduce((a, b) => a + b, 0) / before.length : 0
  const diff = base > 0 && !isToday ? Math.round((t.plus - base) / base * 100) : null
  return (
    <section className="hero">
      <div><span>{span === 1 ? (isToday ? 'Plus heute' : 'Plus an diesem Tag') : `Plus in ${span} Tagen`}</span><strong className={t.plus < 0 ? 'neg' : ''}><Count value={t.plus} format={money} /></strong>
        <p>{diff !== null ? `${diff >= 0 ? '▲' : '▼'} ${Math.abs(diff)} % ${span === 1 ? 'gegenüber deinem Schnitt' : `gegenüber den ${span} Tagen davor`}` : isToday && base > 0 ? `Dein Schnitt liegt bei ${money(base)} pro Verkaufstag` : 'Umsatz minus Einkauf und Ausgaben'}</p></div>
      {goal > 0 && span === 1 && <div className="ring" role="img" aria-label={`${Math.round(t.revenue / goal * 100)} Prozent vom Tagesziel`}><svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="42" /><motion.circle className="fg" cx="50" cy="50" r="42" initial={{ pathLength: 0 }} animate={{ pathLength: Math.min(1, t.revenue / goal) }} transition={{ duration: 1, ease: 'easeOut' }} /></svg><b>{Math.round(t.revenue / goal * 100)} %</b><small>Tagesziel</small></div>}
      <dl>
        <div><dt>Umsatz</dt><dd><Count value={t.revenue} format={money} /></dd></div>
        <div><dt>Wareneinsatz</dt><dd>{t.goods > 0 && '−'}{money(t.goods)}</dd></div>
        <div><dt>Ausgaben</dt><dd>{t.expenses > 0 && '−'}{money(t.expenses)}</dd></div>
        <div><dt>Marge</dt><dd>{t.revenue ? num((t.revenue - t.goods) / t.revenue * 100) + ' %' : '–'}</dd></div>
        <div><dt>Verkäufe</dt><dd>{num(t.count)}</dd></div>
        <div><dt>Pro Verkauf</dt><dd>{money(t.count ? t.revenue / t.count : 0)}</dd></div>
        <div><dt>Artikel pro Verkauf</dt><dd>{t.count ? num(t.pieces / t.count, 1) : '–'}</dd></div>
      </dl>
    </section>
  )
}
export function Verlauf({ m, r }: P) {
  const { span, day, from, to, word } = r, chart = span === 1 ? perHour(m, day) : perDay(m, from, to)
  return <section className="card span2"><h2>{span === 1 ? 'Verlauf nach Stunden' : 'Verlauf nach Tagen'}</h2>
    {chart.some(b => b.revenue || b.plus) ? <Columns key={from + '-' + span} data={chart} title={`Umsatz und Plus ${word}`} label={(b, long) => (span === 1 ? `${new Date(b.from).getHours()}${long ? ' bis ' + (new Date(b.from).getHours() + 1) : ''} Uhr` : date(b.from, long ? undefined : { day: 'numeric', month: 'numeric' }))} /> : <p className="muted">Keine Verkäufe {word}.</p>}
  </section>
}
export const Bar = ({ v, max, i = 0, title }: { v: number; max: number; i?: number; title?: string }) => (
  <i className="hbar" title={title}><motion.u initial={{ width: 0 }} animate={{ width: Math.max(0, v / max * 100) + '%' }} transition={{ delay: i * 0.05, type: 'spring', stiffness: 120, damping: 20 }} /></i>
)
export function TopList({ m, r }: P) {
  const [sort, setSort] = useState<'qty' | 'plus'>('qty')
  const top = topItems(m, r.from, r.to).sort((a, b) => b[sort] - a[sort]), best = Math.max(1, ...top.map(x => x[sort]))
  return <section className="card span2"><div className="card-head"><h2>Am meisten verkauft</h2><Seg label="Sortierung" value={sort} onChange={setSort} options={[['qty', 'Stück'], ['plus', 'Plus']]} /></div>
    {top.length ? <ol className="top">{top.slice(0, 8).map((x, i) => <motion.li key={x.itemId || 'frei'} layout><Pic look={m.itemById.get(x.itemId)} name={x.name} size={38} /><div className="grow"><div className="top-text"><b>{x.name}</b><span>{sort === 'qty' ? `${num(x.qty)} Stück` : money(x.plus)}</span></div><Bar v={x[sort]} max={best} i={i} title={`${num(x.qty)} Stück, ${money(x.revenue)} Umsatz, ${money(x.plus)} Plus`} /></div></motion.li>)}</ol> : <p className="muted">Keine Verkäufe {r.word}.</p>}
  </section>
}
export function Paid({ m, r }: P) {
  const t = totals(m, r.from, r.to), hab = habits(m), into = paidIn(m, r.from, r.to)
  return <section className="card"><h2>So wurde bezahlt</h2><dl className="list">{(['cash', 'card', 'tab'] as const).map(k => <div key={k}><dt>{PAY[k]}</dt><dd>{money(t[k])}</dd></div>)}
    {into > 0 && <div><dt>Auf Konten eingezahlt</dt><dd>{money(into)}</dd></div>}</dl>
    {into > 0 && <p className="muted small">Einzahlungen zählen nicht zum Umsatz. Der entsteht erst beim Einkauf.</p>}
    <h2>Gelernt</h2>{hab ? <dl className="list"><div><dt>Bester Wochentag</dt><dd>{WD[hab.weekday]}, Ø {money(hab.weekdayAvg, true)}</dd></div><div><dt>Stärkste Stunde</dt><dd>{hab.hour} bis {hab.hour + 1} Uhr</dd></div><div><dt>Rekordtag</dt><dd>{date(hab.record.day)}, {money(hab.record.revenue, true)}</dd></div></dl> : <p className="muted">Ab 3 Verkaufstagen steht hier dein bester Wochentag und deine stärkste Stunde.</p>}
  </section>
}
/** Wann ist am meisten los? Durchschnittlicher Umsatz je Wochentag und Stunde über alle Verkaufstage. */
export function Heatmap({ m }: { m: Model }) {
  const h = heat(m)
  return <section className="card span2"><h2>Wann ist am meisten los?</h2>
    {!h ? <p className="muted">Ab 3 Verkaufstagen siehst du hier deine Stoßzeiten.</p> : <>
      <div className="heat" style={{ gridTemplateColumns: `34px repeat(${h.hours.length}, minmax(0, 1fr))` }} role="table" aria-label="Durchschnittlicher Umsatz je Wochentag und Stunde">
        {[1, 2, 3, 4, 5, 6, 0].filter(d => h.days[d]).map(d => <div role="row" key={d}><b role="rowheader">{WD[d].slice(0, 2)}</b>{h.hours.map(x => { const v = h.avg[d][x]; const t = `${WD[d]}, ${x} bis ${x + 1} Uhr: Ø ${money(v)}`; return <i role="cell" key={x} title={t} aria-label={t} style={{ background: v ? `color-mix(in oklab, var(--plus) ${Math.round(14 + v / h.max * 86)}%, var(--card))` : 'var(--soft)' }} /> })}</div>)}
        <div aria-hidden><b />{h.hours.map((x, i) => <small key={x}>{h.hours.length < 9 || i % 2 === 0 ? x : ''}</small>)}</div>
      </div>
      <p className="scale"><small>wenig</small><i /><small>bis Ø {money(h.max)} pro Stunde</small></p></>}
  </section>
}
export function Sellers({ m, r }: P) {
  const list = sellers(m, r.from, r.to), max = Math.max(1, ...list.map(x => x.revenue))
  return <section className="card"><h2>Wer hat verkauft?</h2>
    {list.length ? <ol className="top">{list.map((x, i) => <li key={x.name}><div className="grow"><div className="top-text"><b>{x.name || 'Ohne Namen'}</b><span>{money(x.revenue)}</span></div><Bar v={x.revenue} max={max} i={i} title={`${x.count} Verkäufe`} /></div></li>)}</ol> : <p className="muted">Keine Verkäufe {r.word}.</p>}
  </section>
}
