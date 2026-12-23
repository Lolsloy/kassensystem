import { ImagePlus, Search, Trash2 } from 'lucide-react'
import { useRef, useState } from 'react'
import { matches } from '../lib/format'
import icons from '../lib/icons.json'
import { shrink } from '../lib/image'
import type { Look } from '../lib/types'
import { Pic, Seg, toast } from './base'

const ALL = Object.entries(icons)
/** Bild, Icon oder nur Text: für Artikel und Kategorien gleich. */
export function LookPicker({ value, onChange, name, color }: { value: Look; onChange: (l: Look) => void; name: string; color?: string }) {
  const [mode, setMode] = useState<'icon' | 'image' | 'text'>(value.image ? 'image' : value.icon ? 'icon' : 'text')
  const [q, setQ] = useState('')
  const [busy, setBusy] = useState(false)
  const file = useRef<HTMLInputElement>(null)
  const list = ALL.filter(([k, t]) => matches(t + ' ' + k, q))
  const take = async (f?: File | null) => {
    if (!f) return
    setBusy(true)
    try { onChange({ image: await shrink(f) }) } catch (e) { toast((e as Error).message, { bad: true }) } finally { setBusy(false) }
  }
  return (
    <div className="look">
      <div className="look-top">
        <Pic look={value} name={name || '?'} size={72} color={color} />
        <Seg label="Darstellung" value={mode} options={[['icon', 'Icon'], ['image', 'Bild'], ['text', 'Nur Text']]}
          onChange={m => { setMode(m); if (m === 'text') onChange({}) }} />
      </div>
      {mode === 'icon' && <>
        <div className="search small"><Search size={16} /><input value={q} onChange={e => setQ(e.target.value)} placeholder="Icon suchen, z. B. Waffel" aria-label="Icon suchen" /></div>
        <div className="icon-grid">{list.map(([k, t]) => (
          <button type="button" key={k} title={t} aria-label={t} aria-pressed={value.icon === k} onClick={() => onChange({ icon: k })}><img src={`icons/${k}.svg`} alt="" loading="lazy" /></button>
        ))}{!list.length && <p className="muted">Kein Icon gefunden. Nimm ein eigenes Bild.</p>}</div>
      </>}
      {mode === 'image' && <div className="drop" onDragOver={e => e.preventDefault()} onDrop={e => { e.preventDefault(); take(e.dataTransfer.files[0]) }}>
        <input ref={file} type="file" accept="image/*" hidden onChange={e => { take(e.target.files?.[0]); e.target.value = '' }} />
        <button type="button" className="btn" disabled={busy} onClick={() => file.current!.click()}><ImagePlus size={18} />{busy ? 'Moment …' : value.image ? 'Anderes Bild' : 'Foto machen oder auswählen'}</button>
        {value.image && <button type="button" className="btn quiet" onClick={() => onChange({})}><Trash2 size={18} />Entfernen</button>}
      </div>}
    </div>
  )
}
