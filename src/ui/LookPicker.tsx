import { ImagePlus, Search, Sparkles, Trash2, X } from 'lucide-react'
import { useRef, useState } from 'react'
import { matches } from '../lib/format'
import icons from '../lib/icons.json'
import { shrink } from '../lib/image'
import { sticker, type Cut } from '../lib/sticker'
import { patch, useKasse } from '../lib/store'
import type { Look } from '../lib/types'
import { Pic, Seg, toast } from './base'

const ALL = Object.entries(icons)
/** Bild, Icon oder nur Text: für Artikel und Kategorien gleich. */
export function LookPicker({ value, onChange, name, color }: { value: Look; onChange: (l: Look) => void; name: string; color?: string }) {
  const [mode, setMode] = useState<'icon' | 'image' | 'text'>(value.image && !value.cut ? 'image' : value.icon || value.cut ? 'icon' : 'text')
  const [q, setQ] = useState('')
  const [busy, setBusy] = useState(false)
  // Ausgangsfoto, damit man zwischen Foto und Icon hin und her wechseln kann
  const [photo, setPhoto] = useState(value.image && !value.cut ? value.image : ''), [look, setLook] = useState<'photo' | Cut>('photo'), [level, setLevel] = useState(35), [warn, setWarn] = useState(false)
  const run = useRef(0)
  const { model, meta } = useKasse(), hidden = model.settings.hidden ?? []
  const [del, setDel] = useState(false), [ask, setAsk] = useState('')
  const users = (src: string) => [...model.items, ...model.categories].filter(x => x.image === src)
  const hide = (list: string[]) => patch('settings', meta!.standId, { hidden: list })
  const drop = (src: string) => {
    model.items.filter(x => x.image === src).forEach(x => patch('item', x.id, { image: undefined, cut: undefined }))
    model.categories.filter(x => x.image === src).forEach(x => patch('category', x.id, { image: undefined, cut: undefined }))
    if (value.image === src) onChange({})
    setAsk(''); toast('Icon gelöscht')
  }
  const mine = [...new Set([...model.items, ...model.categories].flatMap(x => (x.cut && x.image ? [x.image] : [])))].filter(() => !q)
  const make = async (src: string, kind: 'photo' | Cut, lv = level) => {
    setLook(kind); setLevel(lv)
    const id = ++run.current
    if (kind === 'photo') { setWarn(false); return onChange({ image: src }) }
    try { const r = await sticker(src, kind, lv); if (id === run.current) { setWarn(!r.ok); onChange({ image: r.image, cut: true }) } } catch { toast('Aus diesem Bild kann ich kein Icon machen', { bad: true }) }
  }
  const file = useRef<HTMLInputElement>(null)
  const list = ALL.filter(([k, t]) => !hidden.includes(k) && matches(t + ' ' + k, q))
  const take = async (f?: File | null) => {
    if (!f) return
    setBusy(true)
    try { const src = await shrink(f, 360, true); setPhoto(src); await make(src, 'photo') } catch (e) { toast((e as Error).message, { bad: true }) } finally { setBusy(false) }
  }
  return (
    <div className="look">
      <div className="look-top">
        <Pic look={value} name={name || '?'} size={72} color={color} />
        <Seg label="Darstellung" value={mode} options={[['icon', 'Icon'], ['image', 'Bild'], ['text', 'Nur Text']]}
          onChange={m => { setMode(m); if (m === 'text') { setPhoto(''); onChange({}) } }} />
      </div>
      {mode === 'icon' && <>
        <div className="search small"><Search size={16} /><input value={q} onChange={e => setQ(e.target.value)} placeholder="Icon suchen, z. B. Waffel" aria-label="Icon suchen" /></div>
        <div className="icon-grid">{mine.map((src, i) => <button type="button" key={src.slice(-80)} aria-label={`Eigenes Icon ${i + 1}`} title="Eigenes Icon" aria-pressed={value.image === src} className={del ? 'del' : ''} onClick={() => (del ? setAsk(src) : onChange({ image: src, cut: true }))}><img src={src} alt="" />{del && <X size={14} />}</button>)}{list.map(([k, t]) => (
          <button type="button" key={k} title={t} aria-label={t} aria-pressed={value.icon === k} className={del ? 'del' : ''} onClick={() => { if (!del) return onChange({ icon: k }); hide([...hidden, k]); toast('Icon entfernt', { undo: () => hide(hidden) }) }}><img src={`icons/${k}.svg`} alt="" loading="lazy" />{del && <X size={14} />}</button>
        ))}{!list.length && <p className="muted">Kein Icon gefunden. Nimm ein eigenes Bild.</p>}</div>
        {ask && <div className="balance"><div className="inline"><img src={ask} alt="" width={44} height={44} /><p>{users(ask).length ? `Wird benutzt bei: ${users(ask).map(x => x.name).join(', ')}. Dort steht dann nur noch der Name.` : 'Dieses Icon löschen?'}</p></div><div className="actions"><button type="button" className="btn" onClick={() => setAsk('')}>Abbrechen</button><button type="button" className="btn danger" onClick={() => drop(ask)}>Löschen</button></div></div>}
        <div className="actions"><button type="button" className="btn quiet" aria-pressed={del} onClick={() => { setDel(!del); setAsk('') }}><Trash2 size={16} />{del ? 'Fertig' : 'Icons löschen'}</button>{hidden.length > 0 && del && <button type="button" className="link" onClick={() => hide([])}>Entfernte zurückholen ({hidden.length})</button>}</div>
        {del && <p className="muted small">Tippe die Icons an, die weg sollen. Artikel, die ein mitgeliefertes Icon schon haben, behalten es.</p>}
      </>}
      {mode === 'image' && <div className="drop" onDragOver={e => e.preventDefault()} onDrop={e => { e.preventDefault(); take(e.dataTransfer.files[0]) }}>
        <input ref={file} type="file" accept="image/*" hidden onChange={e => { take(e.target.files?.[0]); e.target.value = '' }} />
        <button type="button" className="btn" disabled={busy} onClick={() => file.current!.click()}><ImagePlus size={18} />{busy ? 'Moment …' : photo ? 'Anderes Bild' : 'Foto machen oder auswählen'}</button>
        {photo && <button type="button" className="btn quiet" onClick={() => { setPhoto(''); onChange({}) }}><Trash2 size={18} />Entfernen</button>}
        {photo && <div className="to-icon"><b><Sparkles size={16} />Soll das Bild ein Icon werden?</b>
          <Seg label="Bildart" value={look} onChange={k => make(photo, k)} options={[['photo', 'Nein, Foto'], ['cut', 'Ausschneiden'], ['round', 'Rund']]} />
          {look === 'cut' && <label className="field"><span>Hintergrund entfernen: weniger oder mehr</span><input type="range" min={0} max={100} value={level} onChange={e => make(photo, 'cut', +e.target.value)} /></label>}
          {look === 'cut' && <p className={warn ? 'err' : 'muted small'}>{warn ? 'Ich erkenne kein klares Motiv. Schieb den Regler oder nimm „Rund“.' : 'Am schönsten wird es mit einfarbigem Untergrund.'}</p>}
          {look !== 'photo' && <p className="muted small">Nach dem Speichern steht es ganz vorne bei deinen Icons und lässt sich wiederverwenden.</p>}</div>}
      </div>}
    </div>
  )
}
