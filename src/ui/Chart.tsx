import { motion } from 'motion/react'
import { useState } from 'react'
import { money, num } from '../lib/format'
import type { Bucket } from '../lib/stats'
import { useWidth } from './base'

const nice = (v: number) => { const p = 10 ** Math.floor(Math.log10(v)); return [1, 2, 2.5, 5, 10].map(k => k * p).find(k => k >= v)! }
/** Säulen für Umsatz und Plus nebeneinander, gleiche Achse. */
export function Columns({ data, label, title }: { data: Bucket[]; label: (b: Bucket, long?: boolean) => string; title: string }) {
  const [ref, w] = useWidth<HTMLDivElement>()
  const [on, setOn] = useState<number | null>(null)
  const [table, setTable] = useState(false)
  const H = w > 480 ? 280 : 220, L = 54, B = 24, T = 10
  const hi = Math.max(100, ...data.map(d => Math.max(d.revenue, d.plus))), lo = Math.min(0, ...data.map(d => d.plus))
  const step = nice((hi - lo) / 4)
  const max = Math.ceil(hi / step) * step, min = Math.floor(lo / step) * step
  const y = (v: number) => T + (max - v) / (max - min) * (H - T - B)
  const slot = Math.max(1, (w - L) / data.length)
  const bw = Math.max(2, Math.min(22, slot * 0.36))
  const every = Math.ceil(54 / slot)
  const ticks = Array.from({ length: Math.round((max - min) / step) + 1 }, (_, i) => min + i * step)
  const bar = (x: number, v: number) => {
    const a = y(0), b = y(v), r = Math.min(4, bw / 2, Math.abs(a - b)), s = v >= 0 ? 1 : -1
    return `M${x},${a}V${b + s * r}Q${x},${b} ${x + r},${b}H${x + bw - r}Q${x + bw},${b} ${x + bw},${b + s * r}V${a}Z`
  }
  const cur = on === null ? null : data[on]
  return (
    <div className="chart">
      <div className="legend"><span><i style={{ background: 'var(--rev)' }} />Umsatz</span><span><i style={{ background: 'var(--plus)' }} />Plus</span>
        <button className="link" onClick={() => setTable(!table)}>{table ? 'Als Diagramm' : 'Als Tabelle'}</button></div>
      <div ref={ref} className="plot" onPointerLeave={() => setOn(null)}>
        {table ? <div className="tablewrap"><table><thead><tr><th>Zeit</th><th>Umsatz</th><th>Plus</th></tr></thead><tbody>
          {data.map(d => <tr key={d.from}><td>{label(d, true)}</td><td>{money(d.revenue)}</td><td>{money(d.plus)}</td></tr>)}</tbody></table></div>
        : w > 0 && <svg width={w} height={H} role="img" aria-label={title}>
          {ticks.map(t => <g key={t}><line x1={L} x2={w} y1={y(t)} y2={y(t)} className={t === 0 ? 'axis' : 'grid'} /><text x={L - 8} y={y(t) + 4} textAnchor="end">{money(t, true)}</text></g>)}
          {data.map((d, i) => {
            const c = L + slot * (i + 0.5)
            return <g key={d.from} opacity={on === null || on === i ? 1 : 0.45}>
              {[[c - bw - 1, d.revenue, '--rev'], [c + 1, d.plus, '--plus']].map(([x, v, col], k) => v !== 0 &&
                <motion.path key={k} d={bar(x as number, v as number)} fill={`var(${col})`} initial={{ scaleY: 0 }} animate={{ scaleY: 1 }} style={{ transformBox: 'view-box' as any, transformOrigin: `0px ${y(0)}px` }}
                  transition={{ delay: Math.min(i * 0.025, 0.5), type: 'spring', stiffness: 200, damping: 24 }} />)}
              {(data.length - 1 - i) % every === 0 && <text x={Math.min(c, w - 20)} y={H - 6} textAnchor="middle">{label(d)}</text>}
              <rect x={L + slot * i} y={0} width={slot} height={H} fill="transparent" onPointerEnter={() => setOn(i)} onPointerDown={() => setOn(i)} />
            </g>
          })}
        </svg>}
        {cur && !table && <div className="tip" style={{ left: Math.min(Math.max(L + slot * (on! + 0.5), 84), w - 84) }}>
          <b>{label(cur, true)}</b><span><i style={{ background: 'var(--rev)' }} />Umsatz<em>{money(cur.revenue)}</em></span><span><i style={{ background: 'var(--plus)' }} />Plus<em>{money(cur.plus)}</em></span></div>}
      </div>
    </div>
  )
}

/** Linie über die Uhrzeiten: wann ist viel los, wann wenig. */
export function HourLine({ data }: { data: { hour: number; revenue: number; count: number }[] }) {
  const [ref, w] = useWidth<HTMLDivElement>()
  const [on, setOn] = useState<number | null>(null), [table, setTable] = useState(false)
  const H = 250, L = 54, R = 16, B = 24, T = 26
  const step = nice(Math.max(100, ...data.map(d => d.revenue)) / 4), max = Math.ceil(Math.max(100, ...data.map(d => d.revenue)) / step) * step
  const y = (v: number) => T + (max - v) / max * (H - T - B), gap = data.length > 1 ? (w - L - R) / (data.length - 1) : 0
  const x = (i: number) => (data.length > 1 ? L + gap * i : (L + w) / 2)
  const vals = data.map(d => d.revenue), hi = vals.indexOf(Math.max(...vals)), lo = vals.indexOf(Math.min(...vals))
  const path = data.map((d, i) => `${i ? 'L' : 'M'}${x(i)},${y(d.revenue)}`).join('')
  const every = Math.max(1, Math.ceil(46 / (gap || 99))), name = (h: number) => `${h % 24} bis ${h % 24 + 1} Uhr`, cur = on === null ? null : data[on]
  const mark = (i: number, t: string, up: boolean) => <text className="mark" x={Math.min(Math.max(x(i), L + 20), w - 24)} y={y(vals[i]) + (up ? -12 : vals[i] > max * 0.15 ? 22 : -12)} textAnchor="middle">{t}</text>
  return <div className="chart">
    <div className="legend"><span className="muted">Umsatz pro Stunde</span><button className="link" onClick={() => setTable(!table)}>{table ? 'Als Diagramm' : 'Als Tabelle'}</button></div>
    <div ref={ref} className="plot" onPointerLeave={() => setOn(null)}>
      {table ? <div className="tablewrap"><table><thead><tr><th>Uhrzeit</th><th>Umsatz</th><th>Verkäufe</th></tr></thead><tbody>{data.map(d => <tr key={d.hour}><td>{name(d.hour)}</td><td>{money(d.revenue)}</td><td>{num(d.count, 1)}</td></tr>)}</tbody></table></div>
      : w > 0 && <svg width={w} height={H} role="img" aria-label="Umsatz nach Uhrzeit"
          onPointerMove={e => { const px = e.clientX - e.currentTarget.getBoundingClientRect().left; setOn(gap ? Math.min(data.length - 1, Math.max(0, Math.round((px - L) / gap))) : 0) }}>
        {Array.from({ length: Math.round(max / step) + 1 }, (_, i) => i * step).map(t => <g key={t}><line x1={L} x2={w} y1={y(t)} y2={y(t)} className={t === 0 ? 'axis' : 'grid'} /><text x={L - 8} y={y(t) + 4} textAnchor="end">{money(t, true)}</text></g>)}
        {on !== null && <line x1={x(on)} x2={x(on)} y1={T} y2={H - B} className="axis" />}
        <path d={`${path}V${y(0)}H${x(0)}Z`} fill="var(--plus)" opacity={0.12} />
        <motion.path key={path} d={path} fill="none" stroke="var(--plus)" strokeWidth={2.5} strokeLinejoin="round" strokeLinecap="round" initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 0.9, ease: 'easeOut' }} />
        {data.map((d, i) => <g key={d.hour}>{(i === hi || i === lo || i === on) && <circle cx={x(i)} cy={y(d.revenue)} r={5} fill="var(--plus)" stroke="var(--card)" strokeWidth={2} />}{i % every === 0 && <text x={x(i)} y={H - 6} textAnchor="middle">{d.hour % 24}</text>}</g>)}
        {mark(hi, 'viel los', true)}{vals[lo] < vals[hi] && mark(lo, 'wenig los', false)}
      </svg>}
      {cur && !table && <div className="tip" style={{ left: Math.min(Math.max(x(on!), 84), w - 84) }}><b>{name(cur.hour)}</b><span>Umsatz<em>{money(cur.revenue)}</em></span><span>Verkäufe<em>{num(cur.count, 1)}</em></span></div>}
    </div>
  </div>
}
