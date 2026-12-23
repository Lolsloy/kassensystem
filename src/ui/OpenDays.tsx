import { date } from '../lib/format'
import { addDays, dayKey, keyDay, MAX_DAYS, openDays } from '../lib/stats'

export interface Open { from?: string; until?: string }
/** Nur für bestimmte Tage offen? Danach richtet sich, was sich noch zu kaufen lohnt. */
export function OpenDays({ value: v, onChange }: { value: Open; onChange: (o: Open) => void }) {
  const last = (from: string) => dayKey(addDays(keyDay(from), MAX_DAYS - 1))
  const set = (o: Open) => onChange(o.from && o.until ? { ...o, until: o.until < o.from ? o.from : o.until > last(o.from) ? last(o.from) : o.until } : o)
  const n = v.from && v.until ? openDays({ from: v.from, until: v.until }, keyDay(v.from)) : 0
  return <div className="opendays">
    <label className="check"><input type="checkbox" checked={!!v.until} onChange={e => { const t = dayKey(Date.now()); onChange(e.target.checked ? { from: t, until: t } : { from: undefined, until: undefined }) }} /><span>Der Stand hat nur bestimmte Tage offen</span></label>
    {v.until && <><div className="pair">
      <label className="field"><span>Erster Tag</span><input type="date" required value={v.from ?? ''} onChange={e => e.target.value && set({ ...v, from: e.target.value })} /></label>
      <label className="field"><span>Letzter Tag</span><input type="date" required min={v.from} max={v.from && last(v.from)} value={v.until} onChange={e => e.target.value && set({ ...v, until: e.target.value })} /></label>
    </div><p className="muted small">Höchstens {MAX_DAYS} Tage. {n === 1 ? 'Ein Tag' : `${n} Tage`} (bis {date(keyDay(v.until))}). Die Einkaufsliste plant dann nur bis zum Schluss.</p></>}
  </div>
}
