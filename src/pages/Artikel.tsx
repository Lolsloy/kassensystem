import { AnimatePresence, motion } from 'motion/react'
import { ClipboardCopy, PackagePlus, Pencil, Plus, Search, Tags, Trash2, X } from 'lucide-react'
import { useEffect, useState, type FormEvent } from 'react'
import { centsToInput, matches, money, num, parseMoney, same } from '../lib/format'
import { forecasts, type Forecast } from '../lib/stats'
import { add, patch, remove, useKasse } from '../lib/store'
import type { Category, Item, Look, With } from '../lib/types'
import { Awning } from '../ui/Awning'
import { Empty, Field, Modal, Pic, Seg, toast } from '../ui/base'
import { LookPicker } from '../ui/LookPicker'

const COLORS = ['#2f8fd8', '#e2572b', '#d6478f', '#8a5a3c', '#3f9b4f', '#7b61c9', '#c98500', '#4f6b75']
export const lasts = (f: Forecast) =>
  f.level === 'leer' ? 'Ausverkauft' : f.hoursLeft !== null ? `Beim Tempo von heute leer in ca. ${f.hoursLeft < 1 ? Math.max(5, Math.round(f.hoursLeft * 12) * 5) + ' Min.' : num(f.hoursLeft, 1) + ' Std.'}`
  : f.level === 'neu' ? 'Noch keine Verkäufe zum Lernen' : f.daysLeft === Infinity ? 'Wurde zuletzt nicht verkauft' : f.daysLeft < 1 ? 'Reicht keinen ganzen Verkaufstag' : f.daysLeft > 30 ? 'Reicht über 30 Verkaufstage' : `Reicht für ca. ${num(f.daysLeft, 1)} Verkaufstage`

export function Artikel() {
  const { model: m } = useKasse()
  const [cat, setCat] = useState(''), [q, setQ] = useState(''), [view, setView] = useState<'all' | 'buy'>('all')
  const [edit, setEdit] = useState<With<Item> | 'new' | null>(null), [stock, setStock] = useState<With<Item> | null>(null)
  const [cats, setCats] = useState(false), [catEdit, setCatEdit] = useState<With<Category> | 'new' | null>(null)
  useEffect(() => {
    if (location.hash.endsWith('/neu')) setEdit('new')
    if (location.hash.endsWith('/einkaufen')) setView('buy')
    if (location.hash.includes('/')) history.replaceState(null, '', '#artikel')
  }, [])
  const fc = forecasts(m), byId = new Map(fc.map(f => [f.item.id, f])), buy = fc.filter(f => f.buy > 0 || f.level === 'leer')
  const list = m.items.filter(i => (q ? matches(i.name, q) : !cat || i.categoryId === cat))
  const h = m.settings.horizon
  const copy = async () => {
    const text = `Einkaufen für ${m.settings.name}:\n` + buy.map(f => `- ${f.buy ? f.buy + ' x ' : ''}${f.item.name}`).join('\n')
    try { await navigator.clipboard.writeText(text); toast('Einkaufszettel kopiert') } catch { toast('Kopieren ist in diesem Browser gesperrt', { bad: true }) }
  }
  return (
    <>
      <Awning categories={m.categories} value={q || view === 'buy' ? '#' : cat} onChange={c => { setCat(c); setQ(''); setView('all') }} onAdd={() => setCatEdit('new')} />
      <div className="page">
        <div className="bar">
          <Seg label="Ansicht" value={view} onChange={setView} options={[['all', 'Alle Artikel'], ['buy', `Einkaufen${buy.length ? ` (${buy.length})` : ''}`]]} />
          {view === 'all' && <div className="search"><Search size={18} /><input value={q} onChange={e => setQ(e.target.value)} placeholder="Artikel suchen" aria-label="Artikel suchen" />{q && <button aria-label="Suche löschen" onClick={() => setQ('')}><X size={18} /></button>}</div>}
          <button className="btn" onClick={() => setCats(true)}><Tags size={18} />Kategorien</button>
          <button className="btn main" onClick={() => setEdit('new')}><Plus size={18} />Artikel</button>
        </div>
        {view === 'buy' ? (buy.length ? <section className="card">
          <div className="card-head"><div><h2>Einkaufszettel</h2><p className="muted">So viel brauchst du wahrscheinlich für die nächsten {h} Verkaufstage, mit etwas Reserve.</p></div><button className="btn" onClick={copy}><ClipboardCopy size={18} />Kopieren</button></div>
          <ul className="rows">{buy.map((f, n) => <motion.li key={f.item.id} initial={{ opacity: 0, x: -12 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: n * 0.03 }}>
            <Pic look={f.item} name={f.item.name} size={46} /><div className="grow"><b>{f.item.name}</b><small className={'lvl ' + f.level}>{lasts(f)}</small>
              <small>{f.learned ? `Ø ${num(f.perDay, 1)} pro Tag, gelernt aus ${f.learned} ${f.learned === 1 ? 'Verkaufstag' : 'Verkaufstagen'}` : 'Menge kann ich erst nach dem ersten Verkaufstag schätzen'}</small></div>
            {f.buy > 0 && <strong className="need">{f.buy}<small>Stück</small></strong>}
            <button className="btn" onClick={() => setStock(f.item)}><PackagePlus size={18} /><span className="wide-only">Eingekauft</span></button>
          </motion.li>)}</ul></section>
          : <Empty icon="shopping-bags" title="Du hast genug da"><p>Sobald etwas knapp wird, steht es hier mit der passenden Menge.</p></Empty>)
        : m.items.length === 0 ? <Empty icon="shopping-bags" title="Was verkaufst du?"><p>Name, Preis und ein Bild, mehr braucht es nicht.</p><button className="btn main" onClick={() => setEdit('new')}><Plus size={18} />Ersten Artikel anlegen</button></Empty>
        : list.length === 0 ? <Empty icon="label" title="Nichts gefunden"><p>{q ? `Kein Artikel passt zu „${q}“.` : 'In dieser Kategorie ist noch nichts.'}</p></Empty>
        : <ul className="rows card"><AnimatePresence initial={false}>{list.map(i => {
          const f = byId.get(i.id), c = m.categories.find(x => x.id === i.categoryId)
          return <motion.li key={i.id} layout="position" exit={{ opacity: 0, x: -30 }}>
            <Pic look={i} name={i.name} size={46} color={c?.color} />
            <button className="grow plain" onClick={() => setEdit(i)}><b>{i.name}</b><small>{c?.name ?? 'Ohne Kategorie'}, {money(i.price)}{i.cost ? `, ${money(i.price - i.cost)} Plus pro Stück` : ''}</small></button>
            {f && <span className="stockcell"><b className={'lvl ' + f.level}>{num(f.stock)}</b><small className="wide-only">{lasts(f)}</small></span>}
            {i.track && <button className="round" aria-label={`Bestand von ${i.name} ändern`} title="Bestand" onClick={() => setStock(i)}><PackagePlus size={20} /></button>}
            <button className="round wide-only" aria-label={`${i.name} bearbeiten`} onClick={() => setEdit(i)}><Pencil size={18} /></button>
          </motion.li>
        })}</AnimatePresence></ul>}
      </div>
      <Modal open={!!edit} onClose={() => setEdit(null)} title={edit === 'new' ? 'Neuer Artikel' : 'Artikel bearbeiten'} wide>{edit && <ItemForm item={edit === 'new' ? null : edit} cat={cat} onNewCat={() => setCatEdit('new')} onDone={() => setEdit(null)} />}</Modal>
      <Modal open={!!stock} onClose={() => setStock(null)} title={stock ? `Bestand: ${stock.name}` : ''}>{stock && <StockForm item={stock} suggest={byId.get(stock.id)?.buy ?? 0} onDone={() => setStock(null)} />}</Modal>
      <Modal open={cats} onClose={() => setCats(false)} title="Kategorien">
        <ul className="rows">{m.categories.map(c => <li key={c.id}><Pic look={c} name={c.name} size={42} color={c.color} /><b className="grow">{c.name}</b><small>{m.items.filter(i => i.categoryId === c.id).length} Artikel</small><button className="round" aria-label={`${c.name} bearbeiten`} onClick={() => setCatEdit(c)}><Pencil size={18} /></button></li>)}</ul>
        <button className="btn main" onClick={() => setCatEdit('new')}><Plus size={18} />Eigene Kategorie</button>
      </Modal>
      <Modal open={!!catEdit} onClose={() => setCatEdit(null)} title={catEdit === 'new' ? 'Neue Kategorie' : 'Kategorie bearbeiten'} wide>{catEdit && <CatForm cat={catEdit === 'new' ? null : catEdit} onDone={() => setCatEdit(null)} />}</Modal>
    </>
  )
}

function ItemForm({ item, cat, onNewCat, onDone }: { item: With<Item> | null; cat: string; onNewCat: () => void; onDone: () => void }) {
  const { model: m } = useKasse()
  const [name, setName] = useState(item?.name ?? ''), [categoryId, setCat] = useState(item?.categoryId ?? (cat || m.categories[0]?.id || ''))
  const [price, setPrice] = useState(item ? centsToInput(item.price) : ''), [cost, setCost] = useState(item?.cost ? centsToInput(item.cost) : '')
  const [track, setTrack] = useState(item?.track ?? true), [qty, setQty] = useState('')
  const [look, setLook] = useState<Look>({ icon: item ? item.icon : 'label', image: item?.image }), [tried, setTried] = useState(false)
  const p = parseMoney(price), c = cost ? parseMoney(cost) : 0
  const dup = m.items.some(i => i.id !== item?.id && same(i.name, name))
  const bad = { name: !name.trim() ? 'Bitte einen Namen eingeben.' : dup ? 'Diesen Artikel gibt es schon.' : '', price: p === null || p < 0 ? 'Bitte einen Preis eingeben, z. B. 2,50.' : '', cost: c === null || c < 0 ? 'Das ist kein Betrag.' : '' }
  const save = (e: FormEvent) => {
    e.preventDefault(); setTried(true)
    if (bad.name || bad.price || bad.cost) return
    const data = { name: name.trim(), categoryId, price: p!, cost: c!, track, icon: look.icon, image: look.image }
    if (item) patch('item', item.id, data)
    else { const id = add('item', data); const n = parseInt(qty); if (track && n > 0) add('move', { itemId: id, qty: n, ts: Date.now(), reason: 'buy' }) }
    toast(item ? 'Gespeichert' : `${data.name} ist im Regal`); onDone()
  }
  return <form onSubmit={save} noValidate>
    <div className="two">
      <div>
        <Field label="Name" error={tried ? bad.name : ''}><input autoFocus={!item} value={name} onChange={e => setName(e.target.value)} maxLength={40} placeholder="z. B. Cola" /></Field>
        <Field label="Kategorie"><span className="inline"><select value={categoryId} onChange={e => setCat(e.target.value)}>{m.categories.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}<option value="">Ohne Kategorie</option></select><button type="button" className="btn" onClick={onNewCat} aria-label="Neue Kategorie"><Plus size={18} /></button></span></Field>
        <div className="pair">
          <Field label="Verkaufspreis" error={tried ? bad.price : ''}><input inputMode="decimal" value={price} onChange={e => setPrice(e.target.value)} placeholder="2,50" /></Field>
          <Field label="Einkaufspreis" error={tried ? bad.cost : ''} hint={p && c !== null ? `Plus pro Stück: ${money(p - c)}` : 'Für die Plus-Rechnung'}><input inputMode="decimal" value={cost} onChange={e => setCost(e.target.value)} placeholder="0,80" /></Field>
        </div>
        <label className="check"><input type="checkbox" checked={track} onChange={e => setTrack(e.target.checked)} /><span>Bestand mitzählen und vorhersagen</span></label>
        {!item && track && <Field label="Wie viele hast du da?"><input inputMode="numeric" value={qty} onChange={e => setQty(e.target.value.replace(/\D/g, ''))} placeholder="24" /></Field>}
      </div>
      <LookPicker value={look} onChange={setLook} name={name} color={m.categories.find(c => c.id === categoryId)?.color} />
    </div>
    <div className="actions">{item && <button type="button" className="btn danger" onClick={() => { remove(item.id); toast(`${item.name} gelöscht`, { undo: () => patch('item', item.id, {}) }); onDone() }}><Trash2 size={18} />Löschen</button>}<button className="btn main">{item ? 'Speichern' : 'Artikel anlegen'}</button></div>
  </form>
}

function StockForm({ item, suggest, onDone }: { item: With<Item>; suggest: number; onDone: () => void }) {
  const { model: m } = useKasse()
  const [mode, setMode] = useState<'buy' | 'count'>('buy'), [v, setV] = useState('')
  const have = m.stock.get(item.id) ?? 0, n = parseInt(v), ok = Number.isFinite(n) && (mode === 'count' || n > 0)
  return <form onSubmit={e => { e.preventDefault(); if (!ok) return; add('move', { itemId: item.id, qty: mode === 'buy' ? n : n - have, ts: Date.now(), reason: mode }); toast(`${item.name}: jetzt ${mode === 'buy' ? have + n : n} da`); onDone() }}>
    <Seg label="Bestand" value={mode} onChange={setMode} options={[['buy', 'Dazugekommen'], ['count', 'Neu gezählt']]} />
    <p>Laut Kasse sind <b>{num(have)}</b> da.</p>
    <Field label={mode === 'buy' ? 'Wie viele kommen dazu?' : 'Wie viele sind wirklich da?'} hint={mode === 'buy' ? (ok ? `Danach: ${have + n}` : '') : 'Für Schwund, Bruch oder Eigenverbrauch.'}><input autoFocus inputMode="numeric" value={v} onChange={e => setV(e.target.value.replace(/\D/g, ''))} /></Field>
    {mode === 'buy' && <div className="chips">{[...new Set([suggest, 6, 12, 24, 48])].filter(Boolean).map((x, i) => <button type="button" key={x} onClick={() => setV(String(x))}>{x}{i === 0 && suggest ? ' empfohlen' : ''}</button>)}</div>}
    <button className="btn main" disabled={!ok}>Eintragen</button>
  </form>
}

function CatForm({ cat, onDone }: { cat: With<Category> | null; onDone: () => void }) {
  const { model: m } = useKasse()
  const [name, setName] = useState(cat?.name ?? ''), [color, setColor] = useState(cat?.color ?? COLORS[m.categories.length % COLORS.length])
  const [look, setLook] = useState<Look>({ icon: cat ? cat.icon : 'fork-and-knife', image: cat?.image }), [tried, setTried] = useState(false)
  const err = !name.trim() ? 'Bitte einen Namen eingeben.' : m.categories.some(c => c.id !== cat?.id && same(c.name, name)) ? 'Diese Kategorie gibt es schon.' : ''
  return <form onSubmit={e => {
    e.preventDefault(); e.stopPropagation(); setTried(true)
    if (err) return
    const data = { name: name.trim(), color, icon: look.icon, image: look.image }
    if (cat) patch('category', cat.id, data); else add('category', { ...data, sort: Math.max(-1, ...m.categories.map(c => c.sort)) + 1 })
    toast(cat ? 'Gespeichert' : `${data.name} hängt an der Markise`); onDone()
  }}>
    <Field label="Name" error={tried ? err : ''}><input autoFocus={!cat} value={name} onChange={e => setName(e.target.value)} maxLength={20} placeholder="z. B. Heiße Getränke" /></Field>
    <fieldset className="colors"><legend>Farbe</legend>{COLORS.map((c, i) => <button type="button" key={c} aria-label={`Farbe ${i + 1}`} aria-pressed={c === color} style={{ background: c }} onClick={() => setColor(c)} />)}</fieldset>
    <LookPicker value={look} onChange={setLook} name={name} color={color} />
    <div className="actions">{cat && <button type="button" className="btn danger" onClick={() => { remove(cat.id); toast(`${cat.name} gelöscht. Die Artikel bleiben ohne Kategorie erhalten.`, { undo: () => patch('category', cat.id, {}) }); onDone() }}><Trash2 size={18} />Löschen</button>}<button className="btn main">{cat ? 'Speichern' : 'Kategorie anlegen'}</button></div>
  </form>
}
