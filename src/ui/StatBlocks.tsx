import { motion } from 'motion/react'
import { ChevronLeft, ChevronRight, Clock3, Download, Plus, Trash2, X } from 'lucide-react'
import { useState } from 'react'
import { date, money, num, time } from '../lib/format'
import type { Model } from '../lib/model'
import type { Expense, With } from '../lib/types'
import { addDays, costs, DAY, dayKey, dayStart, keyDay, usage, habits, heat, hours, paidIn, perDay, perHour, sameTime, sellers, topItems, totals, why } from '../lib/stats'
import { Columns, HourLine } from './Chart'
import { Count, Modal, Pic, Seg } from './base'

export const WD = ['Sonntag', 'Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag']
export const PAY = { cash: 'Bar', card: 'Karte', tab: 'Auf Konto' }
export interface Range { span: number /* Tage */; day: number; from: number; to: number; isToday: boolean; timed: boolean /* Uhrzeit-Filter an */; word: string }

const short = { day: 'numeric', month: 'numeric' } as const
export function useRange() {
  const today = dayStart(Date.now())
  const [mode, setMode] = useState<1 | 5 | 0>(1), [last, setDay] = useState(today), [own, setOwn] = useState<[string, string]>([dayKey(addDays(today, -2)), dayKey(today)])
  // Eigener Zeitraum: beide Tage zählen ganz mit, vertauschte Daten werden umgedreht
  const [a, b] = own.map(keyDay).sort((x, y) => x - y), day = mode ? last : b, span = mode || Math.round((addDays(b, 1) - a) / DAY)
  // Uhrzeit: gilt am ersten Tag ab und am letzten Tag bis. Leer heißt ganzer Tag, 23:59 und 0:00 heißen bis Mitternacht.
  const [clockOn, setClock] = useState(false), [hm, setHm] = useState<[string, string]>(['', '']), timeOk = clockOn && mode !== 5
  const [t0, t1] = timeOk ? hm : ['', ''], till = t1 === '23:59' || t1 === '00:00' ? '' : t1, timed = !!(t0 && t0 !== '00:00' || till)
  const at = (d: number, t: string) => { const [h, min] = t.split(':').map(Number); return new Date(d).setHours(h, min, 0, 0) }
  const isToday = span === 1 && day === today, first = addDays(day, 1 - span), from = t0 ? at(first, t0) : first
  const end = till ? at(day, till) : addDays(day, 1), night = end <= from, to = night ? at(addDays(day, 1), till) : end // 20 bis 2 Uhr geht über Mitternacht
  const h = (t: string) => t.replace(/^0/, ''), hours = !timed ? '' : till ? ` von ${h(t0 || '0:00')} bis ${h(till)} Uhr` : ` ab ${h(t0)} Uhr`
  const range: Range = { span, day, to, from, isToday, timed, word: span === 1 ? (isToday ? 'heute' : 'an diesem Tag') + hours : mode ? `in ${span} Tagen` : `vom ${date(a, short)}${t0 && timed ? `, ${h(t0)} Uhr,` : ''} bis ${date(b, short)}${till ? `, ${h(till)} Uhr` : ''}` }
  const bar = <>
    <Seg label="Zeitraum" value={mode} onChange={setMode} options={[[1, 'Tag'], [5, '5 Tage'], [0, 'Von – bis']]} />
    {!mode ? <div className="fromto">{(['Von', 'Bis'] as const).map((l, i) => <label key={l}><span>{l}</span><input type="date" value={own[i]} max={dayKey(today)} onChange={e => { const v = e.target.value; if (/^20\d\d-/.test(v)) setOwn(o => (i ? [o[0], v] : [v, o[1]])) }} /></label>)}</div> : <div className="daynav"><button className="round" aria-label={span === 1 ? 'Tag zurück' : '5 Tage zurück'} onClick={() => setDay(addDays(day, -span))}><ChevronLeft size={20} /></button><b>{isToday ? 'Heute' : span === 1 ? date(day) : `${date(range.from, short)} bis ${date(day, short)}`}</b><button className="round" aria-label={span === 1 ? 'Tag vor' : '5 Tage vor'} disabled={day === today} onClick={() => setDay(Math.min(today, addDays(day, span)))}><ChevronRight size={20} /></button></div>}
    {mode !== 5 && (clockOn ? <div className="fromto clock" role="group" aria-label="Uhrzeit">{(['Ab', 'Bis'] as const).map((l, i) => <label key={l}><span>{l}</span><input type="time" autoFocus={!i} aria-label={`${l} Uhrzeit`} value={hm[i]} onChange={e => { const v = e.target.value; setHm(o => (i ? [o[0], v] : [v, o[1]])) }} /></label>)}<button className="round" aria-label="Uhrzeit-Filter ausschalten" title="Ganzer Tag" onClick={() => { setClock(false); setHm(['', '']) }}><X size={20} /></button>
      {timed && <small role="status">{span > 1 ? `Zeigt alles ${range.word}` : night ? `Bis ${h(till)} Uhr am nächsten Tag` : ''}</small>}</div> : <button className="btn" onClick={() => setClock(true)}><Clock3 size={18} />Uhrzeit</button>)}
  </>
  return [range, bar] as const
}
interface P { m: Model; r: Range }

export function Hero({ m, r }: P) {
  const { span, from, to, isToday, timed } = r, t = totals(m, from, to), goal = m.settings.goal
  // Vergleich: bei einem Tag der Schnitt der letzten 7 Verkaufstage davor, sonst der gleich lange Zeitraum davor
  const before = span === 1 ? sameTime(m, from, to).map(w => totals(m, ...w).plus) : [totals(m, addDays(from, -span), addDays(Math.min(to, Date.now()), -span)).plus]
  const base = before.length ? before.reduce((a, b) => a + b, 0) / before.length : 0
  const diff = base > 0 && !isToday ? Math.round((t.plus - base) / base * 100) : null
  return (
    <section className="hero">
      <div><span>{`Plus ${r.word}`}</span><strong className={t.plus < 0 ? 'neg' : ''}><Count value={t.plus} format={money} /></strong>
        <p>{diff !== null ? `${diff >= 0 ? '▲' : '▼'} ${Math.abs(diff)} % ${span === 1 ? 'gegenüber deinem Schnitt' : `gegenüber den ${span} Tagen davor`}` : isToday && base > 0 ? `Dein Schnitt liegt bei ${money(base)} ${timed ? 'um diese Uhrzeit' : 'pro Verkaufstag'}` : 'Umsatz minus Ausgaben'}</p></div>
      {goal > 0 && span === 1 && !timed && <div className="ring" role="img" aria-label={`${Math.round(t.revenue / goal * 100)} Prozent vom Tagesziel`}><svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="42" /><motion.circle className="fg" cx="50" cy="50" r="42" initial={{ pathLength: 0 }} animate={{ pathLength: Math.min(1, t.revenue / goal) }} transition={{ duration: 1, ease: 'easeOut' }} /></svg><b>{Math.round(t.revenue / goal * 100)} %</b><small>Tagesziel</small></div>}
      <dl>
        <div><dt>Umsatz</dt><dd><Count value={t.revenue} format={money} /></dd></div>
        <div><dt>Ausgaben</dt><dd>{t.goods + t.expenses > 0 && '−'}{money(t.goods + t.expenses)}</dd>{t.goods + t.expenses > 0 && <small>Verkaufte Ware {money(t.goods)}{t.expenses > 0 && <><br />Neu und Sonstiges {money(t.expenses)}</>}</small>}</div>
        {t.off > 0 && <div><dt>Rabatte gegeben</dt><dd>{money(t.off)}</dd></div>}
        <div><dt>Marge</dt><dd>{t.revenue ? num((t.revenue - t.goods) / t.revenue * 100) + ' %' : '–'}</dd></div>
        <div><dt>Verkäufe</dt><dd>{num(t.count)}</dd></div>
        <div><dt>Pro Verkauf</dt><dd>{money(t.count ? t.revenue / t.count : 0)}</dd></div>
        <div><dt>Artikel pro Verkauf</dt><dd>{t.count ? num(t.pieces / t.count, 1) : '–'}</dd></div>
      </dl>
    </section>
  )
}
/** Alle Ausgaben einzeln, getrennt nach verkaufter Ware und neu Gekauftem. */
export function Costs({ m, r, onNew, onDelete }: P & { onNew?: () => void; onDelete?: (e: With<Expense>) => void }) {
  const { sold, paid, bought } = costs(m, r.from, r.to), t = totals(m, r.from, r.to), [all, setAll] = useState(false)
  const shown = all ? sold : sold.slice(0, 6), missing = sold.filter(x => x.noCost)
  return <section className="card full costs"><div className="card-head"><h2>Ausgaben</h2><strong>{money(t.goods + t.expenses)}</strong>{onNew && <button className="btn" onClick={onNew}><Plus size={18} />Neu</button>}</div>
    <div className="cols">
      <section><div className="card-head"><h3>Verkaufte Ware</h3><strong>{money(t.goods)}</strong></div>
        {sold.length ? <ul className="rows">{shown.map(x => <li key={x.itemId}><Pic look={m.itemById.get(x.itemId)} name={x.name} size={34} /><div className="grow"><b>{x.name}</b><small>{num(x.qty)} verkauft{x.cost > 0 && `, Einkauf je ${money(x.cost / (x.qty - x.noCost))}`}</small></div>{x.cost > 0 ? <strong>{money(x.cost)}</strong> : <small>Preis fehlt</small>}</li>)}</ul> : <p className="muted">Nichts verkauft {r.word}.</p>}
        {sold.length > 6 && <button className="link" onClick={() => setAll(!all)}>{all ? 'Weniger anzeigen' : `Alle ${sold.length} anzeigen`}</button>}
        {missing.length > 0 && <p className="muted small">Bei {missing.length === 1 ? missing[0].name : `${missing.length} Artikeln`} fehlte beim Verkauf der Einkaufspreis, das zählt hier mit 0 €. Trag ihn unter „Artikel“ ein, er gilt dann für neue Verkäufe.</p>}
      </section>
      <section><div className="card-head"><h3>Neu gekauft und Sonstiges</h3><strong>{money(t.expenses)}</strong></div>
        {paid.length ? <ul className="rows">{paid.map(e => <li key={e.id}><div className="grow"><b>{e.note}</b><small>{date(e.ts)}, {time(e.ts)}</small></div><strong>{money(e.amount)}</strong>{onDelete && <button className="round" aria-label={`${e.note} löschen`} onClick={() => onDelete(e)}><Trash2 size={16} /></button>}</li>)}</ul> : <p className="muted">Nichts eingetragen. Hierher gehören Zutaten, Servietten, Strom oder Standgebühr.</p>}
        {bought.length > 0 && <><h3>Ins Lager gekauft</h3><p className="muted small">Nur zur Info. Diese Ware zählt erst beim Verkaufen als Ausgabe, sonst wäre sie doppelt abgezogen.</p>
          <ul className="rows">{bought.map(b => <li key={b.item.id}><Pic look={b.item} name={b.item.name} size={34} /><div className="grow"><b>{b.item.name}</b><small>{num(b.qty)} Stück, {date(b.ts)}</small></div>{b.cost > 0 ? <span>ca. {money(b.cost)}</span> : <small>Preis fehlt</small>}</li>)}</ul></>}
      </section>
    </div>
  </section>
}
export function Verlauf({ m, r }: P) {
  const { span, from, to, word } = r, chart = span === 1 ? perHour(m, from, to) : perDay(m, from, to)
  return <section className="card span2"><h2>{span === 1 ? 'Verlauf nach Stunden' : 'Verlauf nach Tagen'}</h2>
    {chart.some(b => b.revenue || b.plus) ? <Columns key={from + '-' + to} data={chart} title={`Umsatz und Plus ${word}`} label={(b, long) => (span === 1 ? `${new Date(b.from).getHours()}${long ? ' bis ' + (new Date(b.from).getHours() + 1) : ''} Uhr` : date(b.from, long ? undefined : { day: 'numeric', month: 'numeric' }))} /> : <p className="muted">Keine Verkäufe {word}.</p>}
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
  const list = sellers(m, r.from, r.to), max = Math.max(1, ...list.map(x => x.revenue)), [open, setOpen] = useState<string | null>(null), x = list.find(s => s.name === open)
  const who = new Map(m.people.map(p => [p.id, p.name])), sum = (o: [string, number][]) => o.reduce((a, b) => a + b[1], 0)
  return <section className="card"><h2>Wer hat verkauft?</h2>
    {list.length ? <><ol className="top">{list.map((x, i) => <li key={x.name}><button className="plain grow seller" onClick={() => setOpen(x.name)}><span className="top-text"><b>{x.name || 'Ohne Namen'}</b><span>{money(x.revenue)}</span></span><Bar v={x.revenue} max={max} i={i} title={`${x.count} Verkäufe`} /><small>{num(x.count)} {x.count === 1 ? 'Verkauf' : 'Verkäufe'}{x.owed.length > 0 && `, ${money(sum(x.owed))} aufgeschrieben`}</small></button></li>)}</ol><p className="muted small">Tippe auf einen Namen für alle Einzelheiten.</p></> : <p className="muted">Keine Verkäufe {r.word}.</p>}
    <Modal open={!!x} onClose={() => setOpen(null)} title={x ? x.name || 'Ohne Namen' : ''} wide>{x && <div className="sellerview">
      <dl className="facts"><div><dt>Umsatz</dt><dd>{money(x.revenue)}</dd></div><div><dt>Bar</dt><dd>{money(x.cash)}</dd></div><div><dt>Karte</dt><dd>{money(x.card)}</dd></div><div><dt>Aufgeschrieben</dt><dd>{money(sum(x.owed))}</dd></div></dl>
      <section><h3>Wem aufgeschrieben</h3>{x.owed.length ? <ul className="rows">{x.owed.map(([n, v]) => <li key={n}><Pic name={n} size={34} color="var(--berry)" /><b className="grow">{n}</b><strong className="owe">{money(v)}</strong></li>)}</ul> : <p className="muted">Niemandem {r.word}.</p>}{x.paid > 0 && <p className="muted">Dazu {money(x.paid)} Einzahlungen auf Konten angenommen.</p>}</section>
      <section><h3>Diese Artikel</h3>{x.items.length ? <ul className="rows">{x.items.map(([n, q]) => <li key={n}><Pic look={[...m.itemById.values()].find(i => i.name === n)} name={n} size={34} /><b className="grow">{n}</b><strong>{num(q)}×</strong></li>)}</ul> : <p className="muted">Keine.</p>}</section>
      <section><h3>Die letzten Verkäufe</h3>{x.sales.length ? <ul className="rows log">{x.sales.slice(0, 40).map(s => <li key={s.id}><div className="grow"><b>{s.lines.map(l => `${num(l.qty)}× ${l.name}`).join(', ')}</b><small>{date(s.ts)}, {time(s.ts)}, {s.pay === 'cash' ? 'bar' : s.pay === 'card' ? 'Karte' : `aufgeschrieben bei ${who.get(s.personId ?? '') ?? 'gelöschter Person'}`}</small></div><strong>{money(s.total)}</strong></li>)}</ul> : <p className="muted">Keine.</p>}</section>
    </div>}</Modal>
  </section>
}

/** Woran lag das Plus oder Minus? Ein Satz oben, darunter die Gründe in Euro. */
export function verdict(m: Model, r: Range) {
  const w = why(m, r), { cur } = w, gross = cur.revenue - cur.goods
  if (!cur.count && !cur.expenses) return { w, text: `Keine Verkäufe ${r.word}.` }
  if (cur.plus < 0) return { w, text: gross < 0 ? 'Minus, weil Ware unter dem Einkaufspreis verkauft wurde.' : `Minus, weil die sonstigen Ausgaben (${money(cur.expenses)}) höher waren als der Gewinn an der Ware (${money(gross)}).` }
  if (!w.hasBase) return { w, text: `${money(cur.plus)} Plus. Vergleichen kann ich, sobald es einen Zeitraum davor gibt.` }
  if (Math.abs(w.diff) < Math.max(100, Math.abs(w.base.plus) * 0.03)) return { w, text: 'Ungefähr so viel Plus wie sonst.' }
  const main = [...w.parts.map(p => ({ n: p.name, a: p.amount })), { n: 'die sonstigen Ausgaben', a: w.costs }].sort((a, b) => (w.diff > 0 ? b.a - a.a : a.a - b.a))[0]
  return { w, text: `${money(Math.abs(w.diff))} ${w.diff > 0 ? 'mehr' : 'weniger'} Plus als sonst, vor allem durch ${main.n}.` }
}
export function Why({ m, r, stalls }: P & { stalls?: { id: string; name: string; model: Model }[] }) {
  const { w, text } = verdict(m, r), n = (v: number) => num(v, v < 10 ? 1 : 0)
  const list = [...w.parts.map(p => {
    const d = p.qty - p.was, gone = p.id && m.itemById.get(p.id)?.track && (m.stock.get(p.id) ?? 1) <= 0
    return { k: p.id || 'frei', look: m.itemById.get(p.id), name: p.name, amount: p.amount, text: !w.hasBase ? `${num(p.qty)} verkauft` : Math.abs(d) < 0.05 ? 'andere Preise als sonst' : `${n(Math.abs(d))} ${d > 0 ? 'mehr' : 'weniger'} verkauft als sonst${d < 0 && gone ? ', ist ausverkauft' : ''}` }
  }), { k: 'ausgaben', look: { icon: 'money-with-wings' }, name: 'Sonstige Ausgaben', amount: w.costs, text: w.hasBase ? `${money(w.cur.expenses)} statt sonst ${money(w.base.expenses)}` : 'Standgebühr und Ähnliches' }]
    .filter(x => Math.abs(x.amount) >= 50).sort((a, b) => Math.abs(b.amount) - Math.abs(a.amount)).slice(0, 6)
  const per = (rev: number, c: number) => (c ? rev / c : 0)
  return <section className="card span2 why"><h2>Woran lag es?</h2><p className="lead">{text}</p>
    {list.length > 0 && w.cur.count + w.cur.expenses > 0 && <ul className="rows">{list.map(x => <li key={x.k}><Pic look={x.look} name={x.name} size={36} /><div className="grow"><b>{x.name}</b><small>{x.text}</small></div><strong className={x.amount > 0 ? 'paid' : 'owe'}>{x.amount > 0 ? '+' : '−'}{money(Math.abs(x.amount))}</strong></li>)}</ul>}
    {w.hasBase && w.cur.count > 0 && <p className="muted small">{num(w.cur.count)} Verkäufe statt sonst {n(w.base.count)}, pro Verkauf {money(per(w.cur.revenue, w.cur.count))} statt {money(per(w.base.revenue, w.base.count))}. „Sonst“ heißt: {r.span === 1 ? `Schnitt der letzten Verkaufstage${r.timed ? ' zur gleichen Uhrzeit' : r.isToday ? ' bis zur gleichen Uhrzeit' : ''}` : `die ${r.span} Tage davor`}.</p>}
    {stalls && stalls.length > 1 && <dl className="reasons">{stalls.map(s => <div key={s.id}><dt>{s.name}</dt><dd>{verdict(s.model, r).text}</dd></div>)}</dl>}
  </section>
}
const clock = (min: number) => `${Math.floor(min / 60) % 24}:${String(Math.floor(min % 60)).padStart(2, '0')}`
export function Hours({ m, r, stalls }: P & { stalls: { id: string; name: string; model: Model }[] }) {
  const h = hours(m, r.from, r.to)
  return <section className="card full"><h2>Zu welcher Uhrzeit läuft es?</h2>
    {!h ? <p className="muted">Keine Verkäufe {r.word}.</p> : <>
      <HourLine key={r.from + '-' + r.to} data={h.curve} />
      <div className="tablewrap"><table className="work"><thead><tr><th>Stand</th><th>{r.span === 1 ? 'Gearbeitet' : 'Gearbeitet (Ø)'}</th><th>Viel los</th><th>Wenig los</th><th>Verkaufstage</th></tr></thead><tbody>
        {stalls.map(s => { const x = hours(s.model, r.from, r.to); return <tr key={s.id}><td><b>{s.name}</b></td>{x ? <><td>{clock(x.first)} bis {clock(x.last)}</td><td>{x.best.hour % 24} bis {x.best.hour % 24 + 1} Uhr</td><td>{x.curve.length > 1 ? `${x.worst.hour % 24} bis ${x.worst.hour % 24 + 1} Uhr` : '–'}</td><td>{x.days}</td></> : <td colSpan={4}>Keine Verkäufe</td>}</tr> })}
      </tbody></table></div>
      <p className="muted small">Gearbeitet heißt: vom ersten bis zum letzten Verkauf.{h.days > 1 ? ' Die Linie zeigt den Schnitt pro Verkaufstag.' : ''}</p></>}
  </section>
}

/** Was wurde verbraucht, was nachgekauft? Zutaten und Artikel, als Balken oder Tabelle. */
export function UsageBlock({ m, r }: P) {
  const all = usage(m, r.from, r.to), [kind, setKind] = useState<'all' | 'ing' | 'item'>('all'), [table, setTable] = useState(false), [more, setMore] = useState(false)
  const list = all.filter(u => kind === 'all' || u.ingredient === (kind === 'ing')), shown = more || table ? list : list.slice(0, 8)
  const q = (n: number, u: (typeof all)[number]) => num(n, 2) + (u.ingredient && u.item.unit ? ' ' + u.item.unit : ''), gone = (u: (typeof all)[number]) => Math.round((u.sold + u.used) * 1000) / 1000
  const csv = () => {
    const s = (t: string) => `"${(/^[=+\-@\t]/.test(t) ? "'" + t : t).replace(/"/g, '""')}"`, n = (v: number) => String(v).replace('.', ',')
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['\ufeff' + ['Name;Art;Einheit;Am Anfang;Nachgekauft;Verkauft;Verbraucht oder Schwund;Beim Zählen mehr;Am Ende', ...list.map(u => [s(u.item.name), u.ingredient ? 'Zutat' : 'Artikel', s(u.ingredient ? u.item.unit ?? '' : 'Stück'), n(u.start), n(u.bought), n(u.sold), n(u.used), n(u.found), n(u.end)].join(';'))].join('\r\n')], { type: 'text/csv' })); a.download = 'verbrauch.csv'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000)
  }
  return <section className="card full"><div className="card-head"><h2>Verbraucht und nachgekauft</h2><Seg label="Was zeigen" value={kind} onChange={setKind} options={[['all', 'Alles'], ['ing', 'Zutaten'], ['item', 'Artikel']]} /><button className="btn" disabled={!list.length} onClick={csv}><Download size={18} />Für Excel</button></div>
    {!list.length ? <p className="muted">{kind === 'ing' ? 'Noch keine Zutaten mit Bestand. Leg sie unter „Artikel“ in der Kategorie „Zutaten“ an.' : `Nichts verbraucht oder nachgekauft ${r.word}.`}</p> : <div className="chart">
      <div className="legend">{!table && <><span><i style={{ background: 'var(--rev)' }} />Verbraucht</span><span><i style={{ background: 'var(--plus)' }} />Nachgekauft</span></>}<button className="link" onClick={() => setTable(!table)}>{table ? 'Als Diagramm' : 'Als Tabelle'}</button></div>
      {table ? <div className="tablewrap matrix usetable"><table><thead><tr><th>Name</th><th>Verbraucht</th><th>Nachgekauft</th><th>Noch da</th><th>Am Anfang</th></tr></thead><tbody>
        {list.map(u => <tr key={u.item.id}><td>{u.item.name}<small className="muted"> {u.ingredient ? 'Zutat' : 'Artikel'}</small></td><td>{gone(u) ? q(gone(u), u) : '–'}{!u.ingredient && u.used > 0 && <small className="muted"> ({num(u.used, 2)} Schwund)</small>}</td><td>{u.bought ? q(u.bought, u) : '–'}</td><td><b>{q(u.end, u)}</b>{u.found > 0 && <small className="muted"> ({num(u.found, 2)} mehr gezählt)</small>}</td><td>{q(u.start, u)}</td></tr>)}</tbody></table></div>
      : <ol className="top usage">{shown.map((u, i) => { const max = Math.max(gone(u), u.bought) || 1
        return <li key={u.item.id}><Pic look={u.item} name={u.item.name} size={42} /><div className="grow"><div className="top-text"><b>{u.item.name}</b><span>noch {q(u.end, u)}</span></div>
          {([['rev', gone(u), 'Verbraucht'], ['plus', u.bought, 'Nachgekauft']] as const).map(([c, v, l]) => <div className="ubar" key={c} title={`${l}: ${q(v, u)}`}><i><motion.u style={{ background: `var(--${c})` }} initial={{ width: 0 }} animate={{ width: v / max * 100 + '%' }} transition={{ delay: Math.min(i, 8) * 0.04, type: 'spring', stiffness: 120, damping: 20 }} /></i><span aria-label={`${l}: ${q(v, u)}`}>{q(v, u)}</span></div>)}</div></li> })}</ol>}
      {!table && list.length > 8 && <button className="link" onClick={() => setMore(!more)}>{more ? 'Weniger anzeigen' : `Alle ${list.length} anzeigen`}</button>}
      <p className="muted small">{table ? 'Bei Artikeln zählt als verbraucht, was verkauft wurde oder beim Zählen gefehlt hat.' : 'Die Balken vergleichen immer nur innerhalb einer Zeile, weil kg und Stück nicht zusammenpassen.'}</p></div>}
  </section>
}
