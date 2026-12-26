import { AnimatePresence, motion } from 'motion/react'
import { Eye, EyeOff, PackagePlus, Pencil, Plus, Search, Tags, Trash2, X } from 'lucide-react'
import { useEffect, useState, type FormEvent } from 'react'
import { search } from '../lib/search'
import { centsToInput, money, num, parseMoney, same } from '../lib/format'
import { forecasts, type Forecast } from '../lib/stats'
import { add, patch, remove, useKasse } from '../lib/store'
import { ZUTATEN, type Category, type Item, type Look, type With } from '../lib/types'
import { Awning } from '../ui/Awning'
import { Empty, Field, Modal, Pic, Seg, toast } from '../ui/base'
import { LookPicker } from '../ui/LookPicker'

/** Hängt nur bei „Artikel“ an der Markise, nie in der Kasse oder bei Kunden. */
const ING: With<Category> = { id: ZUTATEN, name: 'Zutaten', icon: 'salt', color: '#c98500', sort: 999 }
const UNITS = ['Stück', 'kg', 'g', 'Liter', 'ml', 'Packungen', 'Flaschen', 'Dosen', 'Gläser', 'Beutel']
export const amount = (s: string) => { const n = Number(s.trim().replace(',', '.')); return s.trim() && Number.isFinite(n) && n >= 0 ? Math.round(n * 1000) / 1000 : null }
const COLORS = ['#2f8fd8', '#e2572b', '#d6478f', '#8a5a3c', '#3f9b4f', '#7b61c9', '#c98500', '#4f6b75']
export const lasts = (f: Forecast) =>
  f.level === 'leer' ? 'Ausverkauft' : f.hoursLeft !== null ? `Beim Tempo von heute leer in ca. ${f.hoursLeft < 1 ? Math.max(5, Math.round(f.hoursLeft * 12) * 5) + ' Min.' : num(f.hoursLeft, 1) + ' Std.'}`
  : f.level === 'neu' ? 'Noch keine Verkäufe zum Lernen' : f.daysLeft === Infinity ? 'Wurde zuletzt nicht verkauft' : f.daysLeft < 1 ? 'Reicht keinen ganzen Verkaufstag' : f.daysLeft > 30 ? 'Reicht über 30 Verkaufstage' : `Reicht für ca. ${num(f.daysLeft, 1)} Verkaufstage`

export function Artikel() {
  const { model: m } = useKasse()
  const [cat, setCat] = useState(''), [q, setQ] = useState('')
  const [edit, setEdit] = useState<With<Item> | 'new' | null>(null), [stock, setStock] = useState<With<Item> | null>(null)
  const [cats, setCats] = useState(false), [catEdit, setCatEdit] = useState<With<Category> | 'new' | null>(null)
  useEffect(() => {
    if (location.hash.endsWith('/neu')) setEdit('new')
    if (location.hash.includes('/')) history.replaceState(null, '', '#artikel')
  }, [])
  const fc = forecasts(m), byId = new Map(fc.map(f => [f.item.id, f]))
  const ing = cat === ZUTATEN && !q, list = q ? search([...m.items, ...m.ingredients], q, i => i.name) : ing ? m.ingredients : m.items.filter(i => !cat || i.categoryId === cat)
  return (
    <>
      <Awning categories={[ING, ...m.categories]} value={q ? '#' : cat} onChange={c => { setCat(c); setQ('') }} onAdd={() => setCatEdit('new')} />
      <div className="page">
        <div className="bar">
          <div className="search"><Search size={18} /><input value={q} onChange={e => setQ(e.target.value)} placeholder="Artikel suchen" aria-label="Artikel suchen" />{q && <button aria-label="Suche löschen" onClick={() => setQ('')}><X size={18} /></button>}</div>
          <button className="btn" onClick={() => setCats(true)}><Tags size={18} />Kategorien</button>
          <button className="btn main" onClick={() => setEdit('new')}><Plus size={18} />{ing ? 'Zutat' : 'Artikel'}</button>
        </div>
        {ing && <p className="muted">Nur für euch: Kunden und Kasse sehen keine Zutaten. Trag ein, was du nachkaufst, und zähl am Ende. Der Verbrauch steht dann in der Statistik.</p>}
        {ing && !list.length ? <Empty icon="salt" title="Noch keine Zutaten"><p>Zum Beispiel Mehl, Fleisch, Soße oder Becher.</p><button className="btn main" onClick={() => setEdit('new')}><Plus size={18} />Erste Zutat anlegen</button></Empty>
        : m.items.length === 0 && !list.length ? <Empty icon="shopping-bags" title="Was verkaufst du?"><p>Name, Preis und ein Bild, mehr braucht es nicht.</p><button className="btn main" onClick={() => setEdit('new')}><Plus size={18} />Ersten Artikel anlegen</button></Empty>
        : list.length === 0 ? <Empty icon="label" title="Nichts gefunden"><p>{q ? `Kein Artikel passt zu „${q}“.` : 'In dieser Kategorie ist noch nichts.'}</p></Empty>
        : <ul className="rows card"><AnimatePresence initial={false}>{list.map(i => {
          const f = byId.get(i.id), z = i.categoryId === ZUTATEN, c = z ? ING : m.categories.find(x => x.id === i.categoryId), have = m.stock.get(i.id) ?? 0
          return <motion.li key={i.id} layout="position" className={!z && i.hidden ? 'unseen' : ''} exit={{ opacity: 0, x: -30 }}>
            <Pic look={i} name={i.name} size={46} color={c?.color} />
            <button className="grow plain" onClick={() => setEdit(i)}><b>{i.name}</b>{!z && i.hidden && <small className="unseen-tag">Für Kunden unsichtbar</small>}<small>{z ? `Zutat${i.cost ? `, ${money(i.cost)} pro ${i.unit}` : ''}` : <>{c?.name ?? 'Ohne Kategorie'}, {money(i.price)}</>}{!z && i.cost ? `, ${money(i.price - i.cost)} Plus pro Stück` : ''}</small></button>
            {f && <span className="stockcell"><b className={'lvl ' + f.level}>{num(f.stock)}</b><small className="wide-only">{lasts(f)}</small></span>}
            {z && <span className="stockcell"><b className={'lvl ' + (have > 0 ? 'gut' : 'leer')}>{num(have, 2)} {i.unit}</b></span>}
            {!z && <button className="round" aria-pressed={!i.hidden} aria-label={`${i.name} für Kunden ${i.hidden ? 'sichtbar' : 'unsichtbar'} machen`} title={i.hidden ? 'Für Kunden unsichtbar. Tippen zum Zeigen.' : 'Für Kunden sichtbar. Tippen zum Verstecken.'} onClick={() => show(i, !!i.hidden)}>{i.hidden ? <EyeOff size={20} /> : <Eye size={20} />}</button>}
            {i.track && <button className="round" aria-label={`Bestand von ${i.name} ändern`} title="Bestand" onClick={() => setStock(i)}><PackagePlus size={20} /></button>}
            <button className="round wide-only" aria-label={`${i.name} bearbeiten`} onClick={() => setEdit(i)}><Pencil size={18} /></button>
          </motion.li>
        })}</AnimatePresence></ul>}
      </div>
      <Modal open={!!edit} onClose={() => setEdit(null)} title={edit === 'new' ? (cat === ZUTATEN ? 'Neue Zutat' : 'Neuer Artikel') : edit?.categoryId === ZUTATEN ? 'Zutat bearbeiten' : 'Artikel bearbeiten'} wide>{edit && <ItemForm item={edit === 'new' ? null : edit} cat={cat} onNewCat={() => setCatEdit('new')} onDone={() => setEdit(null)} />}</Modal>
      <Modal open={!!stock} onClose={() => setStock(null)} title={stock ? `Bestand: ${stock.name}` : ''}>{stock && <StockForm item={stock} suggest={byId.get(stock.id)?.buy ?? 0} onDone={() => setStock(null)} />}</Modal>
      <Modal open={cats} onClose={() => setCats(false)} title="Kategorien">
        <ul className="rows">{m.categories.map(c => <li key={c.id}><Pic look={c} name={c.name} size={42} color={c.color} /><b className="grow">{c.name}</b><small>{m.items.filter(i => i.categoryId === c.id).length} Artikel</small><button className="round" aria-label={`${c.name} bearbeiten`} onClick={() => setCatEdit(c)}><Pencil size={18} /></button></li>)}</ul>
        <button className="btn main" onClick={() => setCatEdit('new')}><Plus size={18} />Eigene Kategorie</button>
      </Modal>
      <Modal open={!!catEdit} onClose={() => setCatEdit(null)} title={catEdit === 'new' ? 'Neue Kategorie' : 'Kategorie bearbeiten'} wide>{catEdit && <CatForm cat={catEdit === 'new' ? null : catEdit} onDone={() => setCatEdit(null)} />}</Modal>
    </>
  )
}

/** Nur für Kunden auf der Bestellseite. In der Kasse bleibt der Artikel immer da. */
function show(i: With<Item>, on: boolean) {
  patch('item', i.id, { hidden: !on })
  toast(on ? `${i.name} ist für Kunden wieder sichtbar` : `${i.name} ist für Kunden unsichtbar`, { undo: () => patch('item', i.id, { hidden: on }) })
}

function ItemForm({ item, cat, onNewCat, onDone }: { item: With<Item> | null; cat: string; onNewCat: () => void; onDone: () => void }) {
  const { model: m } = useKasse()
  const [name, setName] = useState(item?.name ?? ''), [categoryId, setCat] = useState(item?.categoryId ?? (cat || m.categories[0]?.id || ''))
  const [price, setPrice] = useState(item && item.categoryId !== ZUTATEN ? centsToInput(item.price) : ''), [cost, setCost] = useState(item?.cost ? centsToInput(item.cost) : '')
  const [track, setTrack] = useState(item?.track ?? true), [qty, setQty] = useState(''), [seen, setSeen] = useState(!item?.hidden)
  const [look, setLook] = useState<Look>({ icon: item ? item.icon : 'label', image: item?.image, cut: item?.cut }), [tried, setTried] = useState(false)
  const ing = categoryId === ZUTATEN, [unit, setUnit] = useState(item?.unit ?? 'Stück')
  const p = ing ? 0 : parseMoney(price), c = cost ? parseMoney(cost) : 0
  const dup = (ing ? m.ingredients : m.items).some(i => i.id !== item?.id && same(i.name, name))
  const bad = { name: !name.trim() ? 'Bitte einen Namen eingeben.' : dup ? ing ? 'Diese Zutat gibt es schon.' : 'Diesen Artikel gibt es schon.' : '', price: p === null || p < 0 ? 'Bitte einen Preis eingeben, z. B. 2,50.' : '', cost: c === null || c < 0 ? 'Das ist kein Betrag.' : '' }
  const save = (e: FormEvent) => {
    e.preventDefault(); setTried(true)
    if (bad.name || bad.price || bad.cost) return
    const data = { name: name.trim(), categoryId, price: p!, cost: c!, track: ing || track, unit: ing ? unit : undefined, hidden: !ing && !seen, icon: look.icon, image: look.image, cut: look.cut }
    if (item) patch('item', item.id, data)
    else { const id = add('item', data); const n = (ing ? amount(qty) : parseInt(qty)) || 0; if (data.track && n > 0) add('move', { itemId: id, qty: n, ts: Date.now(), reason: 'start' }) }
    toast(item ? 'Gespeichert' : ing ? `${data.name} ist angelegt` : `${data.name} ist im Regal`); onDone()
  }
  return <form onSubmit={save} noValidate>
    <div className="two">
      <div>
        <Field label="Name" error={tried ? bad.name : ''}><input autoFocus={!item} value={name} onChange={e => setName(e.target.value)} maxLength={40} placeholder={ing ? 'z. B. Mehl' : 'z. B. Cola'} /></Field>
        <Field label="Kategorie"><span className="inline"><select value={categoryId} onChange={e => setCat(e.target.value)}>{m.categories.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}<option value={ZUTATEN}>Zutaten (nur für euch)</option><option value="">Ohne Kategorie</option></select><button type="button" className="btn" onClick={onNewCat} aria-label="Neue Kategorie"><Plus size={18} /></button></span></Field>
        <div className="pair">
          {ing ? <Field label="Gezählt in"><select value={unit} onChange={e => setUnit(e.target.value)}>{[...new Set([...UNITS, unit])].map(u => <option key={u}>{u}</option>)}</select></Field> : <Field label="Verkaufspreis" error={tried ? bad.price : ''}><input inputMode="decimal" value={price} onChange={e => setPrice(e.target.value)} placeholder="2,50" /></Field>}
          <Field label="Einkaufspreis" error={tried ? bad.cost : ''} hint={ing ? `Pro ${unit}, kann leer bleiben` : p && c !== null ? `Plus pro Stück: ${money(p - c)}` : 'Für die Plus-Rechnung'}><input inputMode="decimal" value={cost} onChange={e => setCost(e.target.value)} placeholder="0,80" /></Field>
        </div>
        {!ing && <label className="check"><input type="checkbox" checked={track} onChange={e => setTrack(e.target.checked)} /><span>Bestand mitzählen und vorhersagen</span></label>}
        {!ing && <label className="check"><input type="checkbox" checked={seen} onChange={e => setSeen(e.target.checked)} /><span>Kunden können ihn sehen und bestellen</span></label>}
        {!item && (ing || track) && <Field label={ing ? `Wie viel hast du schon da? (${unit})` : 'Wie viele hast du da?'}><input inputMode={ing ? 'decimal' : 'numeric'} value={qty} onChange={e => setQty(e.target.value.replace(ing ? /[^\d.,]/g : /\D/g, ''))} placeholder={ing ? '5' : '24'} /></Field>}
      </div>
      <LookPicker value={look} onChange={setLook} name={name} color={m.categories.find(c => c.id === categoryId)?.color} />
    </div>
    <div className="actions">{item && <button type="button" className="btn danger" onClick={() => { remove(item.id); toast(`${item.name} gelöscht`, { undo: () => patch('item', item.id, {}) }); onDone() }}><Trash2 size={18} />Löschen</button>}<button className="btn main">{item ? 'Speichern' : ing ? 'Zutat anlegen' : 'Artikel anlegen'}</button></div>
  </form>
}

export function StockForm({ item, suggest, onDone }: { item: With<Item>; suggest: number; onDone: () => void }) {
  const { model: m } = useKasse(), ing = item.categoryId === ZUTATEN
  const [mode, setMode] = useState<'buy' | 'count' | 'use'>('buy'), [v, setV] = useState(''), [paid, setPaid] = useState('')
  const have = Math.round((m.stock.get(item.id) ?? 0) * 1000) / 1000, n = (ing ? amount(v) : v ? parseInt(v) : null) ?? NaN, ok = Number.isFinite(n) && (mode === 'count' || n > 0)
  const c = paid ? parseMoney(paid) : 0, bad = c === null || c < 0, u = ing ? ` ${item.unit}` : '', next = Math.round((mode === 'buy' ? have + n : mode === 'use' ? have - n : n) * 1000) / 1000
  const save = () => {
    const x = add('move', { itemId: item.id, qty: next - have, ts: Date.now(), reason: mode }), e = mode === 'buy' && c ? add('expense', { amount: c, note: `${item.name} nachgekauft`, ts: Date.now() }) : ''
    toast(`${item.name}: jetzt ${num(next, 2)}${u} da`, { undo: () => remove(x, ...(e ? [e] : [])) }); onDone()
  }
  return <form onSubmit={e => { e.preventDefault(); if (ok && !bad) save() }}>
    <Seg label="Bestand" value={mode} onChange={setMode} options={ing ? [['buy', 'Nachgekauft'], ['use', 'Verbraucht'], ['count', 'Gezählt']] : [['buy', 'Nachgekauft'], ['count', 'Neu gezählt']]} />
    <p>Laut Kasse sind <b>{num(have, 2)}{u}</b> da.</p>
    <Field label={mode === 'buy' ? `Wie viel kommt dazu?${ing ? ` (${item.unit})` : ''}` : mode === 'use' ? `Wie viel hast du verbraucht? (${item.unit})` : `Wie viel ist wirklich da?${ing ? ` (${item.unit})` : ''}`}
      hint={mode === 'count' ? (ing ? (ok && next < have ? `Verbraucht: ${num(have - next, 2)}${u}` : 'Am Ende des Tages zählen, der Verbrauch rechnet sich von selbst.') : 'Für Schwund, Bruch oder Eigenverbrauch.') : ok ? `Danach: ${num(next, 2)}${u}` : ''}><input autoFocus inputMode={ing ? 'decimal' : 'numeric'} value={v} onChange={e => setV(e.target.value.replace(ing ? /[^\d.,]/g : /\D/g, ''))} /></Field>
    {mode === 'buy' && <div className="chips">{[...new Set([suggest, ...(ing ? [1, 2, 5, 10] : [6, 12, 24, 48])])].filter(Boolean).map((x, i) => <button type="button" key={x} onClick={() => setV(String(x))}>{x}{i === 0 && suggest ? ' empfohlen' : ''}</button>)}</div>}
    {mode === 'buy' && ing && <Field label="Was hat es gekostet?" error={bad ? 'Das ist kein Betrag.' : ''} hint="Kommt zu den Ausgaben. Leer lassen, wenn es schon im Einkaufspreis deiner Artikel steckt."><input inputMode="decimal" value={paid} onChange={e => setPaid(e.target.value)} placeholder="0,00" /></Field>}
    <button className="btn main" disabled={!ok || bad}>Eintragen</button>
  </form>
}

function CatForm({ cat, onDone }: { cat: With<Category> | null; onDone: () => void }) {
  const { model: m } = useKasse()
  const [name, setName] = useState(cat?.name ?? ''), [color, setColor] = useState(cat?.color ?? COLORS[m.categories.length % COLORS.length])
  const [look, setLook] = useState<Look>({ icon: cat ? cat.icon : 'fork-and-knife', image: cat?.image, cut: cat?.cut }), [tried, setTried] = useState(false)
  const err = !name.trim() ? 'Bitte einen Namen eingeben.' : [...m.categories, ING].some(c => c.id !== cat?.id && same(c.name, name)) ? 'Diese Kategorie gibt es schon.' : ''
  return <form onSubmit={e => {
    e.preventDefault(); e.stopPropagation(); setTried(true)
    if (err) return
    const data = { name: name.trim(), color, icon: look.icon, image: look.image, cut: look.cut }
    if (cat) patch('category', cat.id, data); else add('category', { ...data, sort: Math.max(-1, ...m.categories.map(c => c.sort)) + 1 })
    toast(cat ? 'Gespeichert' : `${data.name} hängt an der Markise`); onDone()
  }}>
    <Field label="Name" error={tried ? err : ''}><input autoFocus={!cat} value={name} onChange={e => setName(e.target.value)} maxLength={20} placeholder="z. B. Heiße Getränke" /></Field>
    <fieldset className="colors"><legend>Farbe</legend>{COLORS.map((c, i) => <button type="button" key={c} aria-label={`Farbe ${i + 1}`} aria-pressed={c === color} style={{ background: c }} onClick={() => setColor(c)} />)}</fieldset>
    <LookPicker value={look} onChange={setLook} name={name} color={color} />
    <div className="actions">{cat && <button type="button" className="btn danger" onClick={() => { remove(cat.id); toast(`${cat.name} gelöscht. Die Artikel bleiben ohne Kategorie erhalten.`, { undo: () => patch('category', cat.id, {}) }); onDone() }}><Trash2 size={18} />Löschen</button>}<button className="btn main">{cat ? 'Speichern' : 'Kategorie anlegen'}</button></div>
  </form>
}
