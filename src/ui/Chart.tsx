import { motion } from 'motion/react'
import { useState } from 'react'
import { money } from '../lib/format'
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
