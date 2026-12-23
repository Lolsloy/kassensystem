import { AnimatePresence, motion } from 'motion/react'
import { Banknote, Check, CreditCard, Minus, NotebookPen, Percent, Plus, Search, Tag, Trash2, UserPlus, UserRound, WalletCards, X } from 'lucide-react'
import { useEffect, useState } from 'react'
import { addFree, change, setCart, useCart } from '../lib/cart'
import { search } from '../lib/search'
import { money, num, parseMoney, same } from '../lib/format'
import { heavy } from '../lib/model'
import { lineSum, priceCart, priceNow, saleLine, when, type Bon } from '../lib/offers'
import { addDays, dayStart, forecasts, totals } from '../lib/stats'
import { add, patch, remove, sync, useKasse } from '../lib/store'
import type { Pay } from '../lib/types'
import { Awning } from '../ui/Awning'
import { Count, Empty, Field, Modal, Pic, toast } from '../ui/base'
import { CutForm } from '../ui/CutForm'
import { deal, OfferList, target, until, useNow } from '../ui/Offers'
import { SellerForm } from '../ui/Seller'

/** Das Bild fliegt vom Artikel auf den Bon. */
function fly(from: HTMLElement) {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return
  const pic = from.querySelector('.pic')
  const to = [...document.querySelectorAll('[data-cart]')].find(e => (e as HTMLElement).offsetParent !== null)
  if (!pic || !to) return
  const a = pic.getBoundingClientRect(), b = to.getBoundingClientRect()
  const c = pic.cloneNode(true) as HTMLElement
  Object.assign(c.style, { position: 'fixed', left: a.left + 'px', top: a.top + 'px', width: a.width + 'px', height: a.height + 'px', zIndex: 90, pointerEvents: 'none', margin: 0 })
  document.body.append(c)
  const dx = b.left + b.width / 2 - a.left - a.width / 2, dy = b.top + 20 - a.top - a.height / 2
  c.animate([{ transform: 'none' }, { transform: `translate(${dx * 0.5}px,${Math.min(dy, 0) * 0.5 - 70}px) scale(.9) rotate(12deg)`, offset: 0.45 }, { transform: `translate(${dx}px,${dy}px) scale(.25) rotate(30deg)`, opacity: 0.4 }], { duration: 480, easing: 'cubic-bezier(.4,0,.5,1)' }).onfinish = () => c.remove()
}

export function Kasse() {
  const { model: m, meta } = useKasse(), now = useNow()
  const { lines: cart, cut } = useCart()
  const [ask, setAsk] = useState<'cut' | 'offers' | 'seller' | null>(null)
  const [cat, setCat] = useState(''), [q, setQ] = useState('')
  const [sheet, setSheet] = useState(false), [free, setFree] = useState(false), [pay, setPay] = useState(false)
  const level = new Map(forecasts(m).map(f => [f.item.id, f]))
  const known = new Set(m.categories.map(c => c.id))
  // Bei einer Suche alle Kategorien durchsuchen
  const list = q ? search(m.items, q, i => i.name) : m.items.filter(i => !cat || i.categoryId === cat)
  const order = (id: string) => m.categories.findIndex(c => c.id === id)
  if (!q && !cat) list.sort((a, b) => (known.has(a.categoryId) ? order(a.categoryId) : 999) - (known.has(b.categoryId) ? order(b.categoryId) : 999))
  const bill = priceCart(m, { lines: cart, cut }, now), { lines, total } = bill, pieces = lines.reduce((a, l) => a + l.qty, 0)
  const start = dayStart(Date.now()), today = totals(m, start, addDays(start, 1)), goal = m.settings.goal
  const live = m.offers.map(o => ({ o, w: when(o, now) })).filter(x => x.w.state === 'on')

  const bon = (
    <div className="bon">
      <div className="bon-head"><b>{m.settings.name}</b><span>{new Date().toLocaleDateString('de-DE')}</span></div>
      <ul>
        <AnimatePresence initial={false}>
          {lines.map(l => {
            const f = level.get(l.itemId)
            return (
              <motion.li key={l.key} initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0, x: 30 }} transition={{ duration: 0.2 }}>
                <div className="bon-line">
                  <div><b>{l.name}</b><small>{l.unit < l.price && <><s>{money(l.price)}</s> </>}{money(l.unit)}{l.unit < l.price && <span className="offtag"> {l.offer ?? 'Rabatt'}</span>}{f && l.qty > f.stock && <span className="warn"> Lager: nur {Math.max(0, f.stock)}</span>}</small></div>
                  <div className="step">
                    <button aria-label={`${l.name} weniger`} onClick={() => (l.itemId ? change(l.itemId, -1) : setCart(cart.filter(c => c.key !== l.key)))}>{l.qty > 1 ? <Minus size={16} /> : <Trash2 size={16} />}</button>
                    <motion.span key={l.qty} initial={{ scale: 1.5 }} animate={{ scale: 1 }}>{l.qty}</motion.span>
                    <button aria-label={`${l.name} mehr`} onClick={() => setCart(cart.map(c => (c.key === l.key ? { ...c, qty: c.qty + 1 } : c)))}><Plus size={16} /></button>
                  </div>
                  <span className="sum">{money(l.unit * l.qty)}</span>
                </div>
              </motion.li>
            )
          })}
        </AnimatePresence>
      </ul>
      {!lines.length && <p className="bon-empty">Tippe auf einen Artikel, dann steht er hier.</p>}
      <div className="bon-foot">
        <div className="bon-tools"><button className="link" onClick={() => setFree(true)}>Freier Betrag</button>{!!lines.length && <button className="link" onClick={() => setAsk('cut')}>Rabatt</button>}{!!lines.length && <button className="link" onClick={() => { const old = cart, oldCut = cut; setCart([]); toast('Bon geleert', { undo: () => setCart(old, oldCut) }) }}>Leeren</button>}</div>
        {bill.off > 0 && <div className="bon-off"><button className="link" onClick={() => setAsk('cut')}>Rabatt{cut?.kind === 'percent' ? ` ${num(cut.value, 1)} %` : ''}</button><span>−{money(bill.off)}</span><button className="round" aria-label="Rabatt entfernen" onClick={() => setCart(cart, null)}><X size={16} /></button></div>}
        {bill.stale && <p className="bon-stale"><span>Der Bon hat sich geändert, der neue Preis gilt nicht mehr.</span><button className="link" onClick={() => setAsk('cut')}>Neu eingeben</button></p>}
        <div className="bon-total"><span>Summe</span><strong><Count value={total} format={money} /></strong></div>
        <motion.button whileTap={{ scale: 0.97 }} className="btn main big" disabled={!lines.length} onClick={() => { setSheet(false); setPay(true) }}>Kassieren</motion.button>
      </div>
    </div>
  )
  return (
    <div className="till">
      <section>
        <Awning categories={m.categories} value={q ? '#' : cat} onChange={c => { setCat(c); setQ('') }} />
        <div className="till-bar">
          <div className="search"><Search size={18} /><input value={q} onChange={e => setQ(e.target.value)} placeholder="Artikel suchen" aria-label="Artikel suchen" />{q && <button aria-label="Suche löschen" onClick={() => setQ('')}><X size={18} /></button>}</div>
          <a className="today" href="#statistik"><small>Heute</small><b><Count value={today.revenue} format={money} /></b>{goal > 0 && <i title={`Tagesziel ${money(goal)}`}><motion.u animate={{ width: Math.min(100, today.revenue / goal * 100) + '%' }} /></i>}</a>
        </div>
        <div className="till-tools">
          <button className="btn offers-btn" onClick={() => setAsk('offers')}><Percent size={18} />Aktionen{live.length > 0 && <em>{live.length}</em>}</button>
          <button className={'btn' + (meta?.seller ? '' : ' nobody')} onClick={() => setAsk('seller')}><UserRound size={18} /><span className="cutname">{meta?.seller || 'Wer verkauft?'}</span></button>
        </div>
        <AnimatePresence initial={false}>{live.map(({ o, w }) => <motion.button key={o.id} className="offerbar" initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }} onClick={() => setAsk('offers')}><span><Tag size={16} /><b>{o.name}: {deal(o)}</b><small>{o.name !== target(m, o) && target(m, o) + ', '}{until(w, now)}</small></span></motion.button>)}</AnimatePresence>
        {m.items.length === 0 ? <Empty icon="shopping-bags" title="Noch nichts im Regal"><p>Lege zuerst an, was du verkaufst.</p><a className="btn main" href="#artikel/neu"><Plus size={18} />Ersten Artikel anlegen</a></Empty>
          : list.length === 0 ? <Empty icon="label" title={q ? `Nichts zu „${q}“ gefunden` : 'In dieser Kategorie ist noch nichts'}><a className="btn" href="#artikel/neu"><Plus size={18} />Artikel anlegen</a></Empty>
          : <div className="grid">
            {list.map((i, n) => {
              const f = level.get(i.id), inCart = cart.find(c => c.itemId === i.id)?.qty ?? 0, p = priceNow(m, i, now)
              return (
                <motion.button key={i.id} layout="position" className={'item' + (f?.level === 'leer' ? ' out' : '')} initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} transition={{ delay: Math.min(n * 0.015, 0.25), type: 'spring', stiffness: 420, damping: 28 }} whileTap={{ scale: 0.94 }}
                  style={{ '--c': m.categories.find(c => c.id === i.categoryId)?.color ?? '#6b8a84' } as React.CSSProperties} onClick={e => { fly(e.currentTarget); change(i.id, 1) }}>
                  <span className="item-pic"><Pic look={i} name={i.name} size={72} color="var(--c)" />{p.offer && <span className="sale">{p.offer.kind === 'percent' ? deal(p.offer) : 'Aktion'}</span>}</span>
                  <b>{i.name}</b>
                  <span className="item-row"><span className="price">{p.offer && <s>{money(i.price)}</s>}{money(p.price)}</span>{f && <small className={'lvl ' + f.level}>{f.level === 'leer' ? 'leer' : f.level === 'knapp' || f.level === 'bald' ? `noch ${num(f.stock)}` : `${num(f.stock)} da`}</small>}</span>
                  <AnimatePresence>{inCart > 0 && <motion.em key={inCart} initial={{ scale: 0.4 }} animate={{ scale: 1 }} exit={{ scale: 0 }} transition={{ type: 'spring', stiffness: 600, damping: 18 }}>{inCart}</motion.em>}</AnimatePresence>
                </motion.button>
              )
            })}
          </div>}
      </section>
      <aside data-cart>{bon}</aside>
      <AnimatePresence>{pieces > 0 && <motion.button data-cart className="cartbar" initial={{ y: 90 }} animate={{ y: 0 }} exit={{ y: 90 }} onClick={() => setSheet(true)}>
        <motion.em key={pieces} initial={{ scale: 1.5 }} animate={{ scale: 1 }}>{pieces}</motion.em><span>Bon ansehen</span><b>{money(total)}</b></motion.button>}</AnimatePresence>
      <Modal open={sheet} onClose={() => setSheet(false)} title="Bon">{bon}</Modal>
      <Modal open={free} onClose={() => setFree(false)} title="Freier Betrag"><Free onDone={() => setFree(false)} /></Modal>
      <Modal open={pay} onClose={() => setPay(false)} title="Kassieren"><Checkout bon={bill} onDone={() => setPay(false)} /></Modal>
      <Modal open={ask === 'cut' && lines.length > 0} onClose={() => setAsk(null)} title="Rabatt geben"><CutForm bon={bill} onDone={() => setAsk(null)} /></Modal>
      <Modal open={ask === 'offers'} onClose={() => setAsk(null)} title="Aktionen"><OfferList /></Modal>
      <Modal open={ask === 'seller'} onClose={() => setAsk(null)} title="Wer verkauft?"><SellerForm onDone={() => setAsk(null)} /></Modal>
    </div>
  )
}

const state = (b: number) => (b < 0 ? `${money(-b)} Guthaben` : b > 0 ? `${money(b)} Schulden` : money(0))
const after = (b: number) => (b < 0 ? `Noch ${money(-b)} Guthaben` : b > 0 ? `Schuldet jetzt ${money(b)}` : 'Das Konto steht auf null')

function Free({ onDone }: { onDone: () => void }) {
  const [name, setName] = useState(''), [v, setV] = useState('')
  const c = parseMoney(v)
  return <form onSubmit={e => { e.preventDefault(); if (c && c > 0) { addFree(name.trim() || 'Sonstiges', c); onDone() } }}>
    <Field label="Betrag"><input autoFocus inputMode="decimal" value={v} onChange={e => setV(e.target.value)} placeholder="0,00" /></Field>
    <Field label="Wofür?"><input value={name} onChange={e => setName(e.target.value)} placeholder="Sonstiges" maxLength={40} /></Field>
    <button className="btn main" disabled={!c || c <= 0}>Auf den Bon</button>
  </form>
}

function Checkout({ bon, onDone }: { bon: Bon; onDone: () => void }) {
  const { model: m, meta } = useKasse()
  const cart = useCart()
  // bleibt stehen, wenn der Bon geleert wird oder eine Aktion gerade endet
  const [{ lines, total }] = useState(bon), [back] = useState(cart), saved = lines.reduce((a, l) => a + l.price * l.qty - lineSum(l), 0)
  const [pay, setPay] = useState<Pay>('cash'), [given, setGiven] = useState(''), [q, setQ] = useState('')
  const [done, setDone] = useState<{ id: string; back: number; who?: string; after?: number; kept?: Kept } | null>(null), [keep, setKeep] = useState(false)
  useEffect(() => { sync() }, [pay]) // vor dem Buchen die neuesten Kontostände holen
  const got = parseMoney(given)
  const finish = (kind: Pay, change = 0, person?: { id: string; name: string }) => {
    const id = add('sale', { ts: Date.now(), lines: lines.map(saleLine), total, pay: kind, ...(person ? { personId: person.id } : {}), ...(meta?.seller ? { seller: meta.seller } : {}) })
    setCart([])
    setDone({ id, back: change, who: person?.name, after: person && (m.balance.get(person.id) ?? 0) + total })
  }
  if (done && keep) return <KeepChange change={done.back} onBack={() => setKeep(false)} onDone={kept => { setDone({ ...done, kept }); setKeep(false) }} />
  if (done) return (
    <div className="done">
      <motion.div className="tick" initial={{ scale: 0, rotate: -40 }} animate={{ scale: 1, rotate: 0 }} transition={{ type: 'spring', stiffness: 260, damping: 14 }}><Check size={54} strokeWidth={3} /></motion.div>
      {Array.from({ length: 14 }, (_, i) => <motion.i key={i} className="bit" initial={{ x: 0, y: 0, opacity: 1 }} animate={{ x: Math.cos(i * 0.449) * (90 + i % 3 * 35), y: Math.sin(i * 0.449) * (70 + i % 4 * 22), opacity: 0, rotate: i * 60 }} transition={{ duration: 0.9, ease: 'easeOut' }} style={{ background: ['var(--sun)', 'var(--good)', 'var(--berry)'][i % 3] }} />)}
      {done.back > 0 ? <><p>{done.kept ? 'Gib bar zurück' : 'Rückgeld'}</p><strong>{money(done.back - (done.kept?.amount ?? 0))}</strong>{done.kept && <p>{money(done.kept.amount)} für {done.kept.name} gutgeschrieben. Jetzt: {state(done.kept.after)}.</p>}</> : <><p>{done.who ? `Vom Konto von ${done.who}` : 'Bezahlt'}</p><strong>{money(total)}</strong>{done.after !== undefined && <p>{after(done.after)}</p>}</>}
      <button autoFocus className="btn main big" onClick={onDone}>Nächster Kunde</button>
      {done.back > 0 && !done.kept && <button className="btn" onClick={() => setKeep(true)}><WalletCards size={18} />Rest als Guthaben behalten</button>}
      <button className="link" onClick={() => { patch('sale', done.id, { void: true }); if (done.kept) remove(...done.kept.ids); setCart(back.lines, back.cut); toast('Verkauf zurückgenommen, der Bon ist wieder da'); onDone() }}>Rückgängig machen</button>
    </div>
  )
  const notes = [...new Set([500, 1000, 2000, 5000, 10000].flatMap(n => (n > total ? [n] : Math.ceil(total / n) * n > total ? [Math.ceil(total / n) * n] : [])))].sort((a, b) => a - b).slice(0, 5)
  const people = search(m.people, q, p => p.name), limit = m.settings.limit
  return (
    <div className="pay">
      <div className="pay-sum"><span>Zu zahlen{saved > 0 && <small>{money(saved)} gespart</small>}</span><strong>{money(total)}</strong></div>
      <div className="pay-kinds">
        {([['cash', 'Bar', Banknote], ['card', 'Karte', CreditCard], ['tab', 'Auf Konto', NotebookPen]] as const).map(([k, l, Icon]) => <button key={k} aria-pressed={pay === k} onClick={() => setPay(k)}><Icon size={24} />{l}</button>)}
      </div>
      {pay === 'cash' && <>
        <button className="btn main big" onClick={() => finish('cash')}>{m.settings.change === false ? 'Bar bezahlt' : 'Passend bezahlt'}</button>
        {m.settings.change !== false && <><p className="or">oder gegeben</p>
        <div className="notes">{notes.map(n => <button key={n} className="note" onClick={() => finish('cash', n - total)}><b>{money(n, n % 100 === 0)}</b><small>zurück {money(n - total)}</small></button>)}</div>
        <form className="inline" onSubmit={e => { e.preventDefault(); if (got !== null && got >= total) finish('cash', got - total) }}>
          <input inputMode="decimal" value={given} onChange={e => setGiven(e.target.value)} placeholder="Anderer Betrag" aria-label="Gegebener Betrag" />
          <button className="btn" disabled={got === null || got < total}>{got !== null && got >= total ? `Zurück ${money(got - total)}` : got !== null ? `Es fehlen ${money(total - got)}` : 'Rückgeld'}</button>
        </form></>}
      </>}
      {pay === 'card' && <><p className="muted">Kassiere {money(total)} am Kartengerät und bestätige dann hier.</p><button className="btn main big" onClick={() => finish('card')}>Karte hat geklappt</button></>}
      {pay === 'tab' && <>
        <div className="search"><Search size={18} /><input value={q} onChange={e => setQ(e.target.value)} placeholder="Wessen Konto? Name suchen" aria-label="Person suchen" /></div>
        <div className="picklist">
          {people.map(p => { const b = m.balance.get(p.id) ?? 0; return <button key={p.id} onClick={() => finish('tab', 0, p)}><Pic name={p.name} size={38} color="var(--berry)" /><b>{p.name}</b><small className="right">{state(b)}<br />{heavy(b + total, limit) ? <em className="stop">danach: {state(b + total)}</em> : <>danach: {state(b + total)}</>}</small></button> })}
          {q.trim() && !m.people.some(p => same(p.name, q)) && <button onClick={() => { const name = q.trim(); finish('tab', 0, { id: add('person', { name }), name }) }}><span className="pic word" style={{ '--s': '38px', '--c': 'var(--good)' } as React.CSSProperties}><UserPlus size={18} /></span><b>„{q.trim()}“ neu anlegen</b></button>}
          {!m.people.length && !q && <p className="muted">Tippe einen Namen ein, um die erste Person anzulegen.</p>}
        </div>
      </>}
    </div>
  )
}

interface Kept { amount: number; name: string; after: number; ids: string[] /* zum Zurücknehmen */ }
/** Rückgeld ganz oder zum Teil aufs Konto schreiben: 8 € zurück, 4 € bar, 4 € Guthaben. */
function KeepChange({ change, onBack, onDone }: { change: number; onBack: () => void; onDone: (k: Kept) => void }) {
  const { model: m, meta } = useKasse()
  const [cash, setCash] = useState(''), [first, setFirst] = useState(''), [last, setLast] = useState('')
  const bar = cash.trim() ? parseMoney(cash) : 0, ok = bar !== null && bar >= 0 && bar < change, rest = ok ? change - bar : 0
  const name = `${first} ${last}`.trim().replace(/\s+/g, ' '), known = m.people.find(p => same(p.name, name)), b = known ? m.balance.get(known.id) ?? 0 : 0
  const hints = name && !known ? search(m.people, name, p => p.name).slice(0, 5) : [], full = !!known || (!!first.trim() && !!last.trim())
  const pick = (n: string) => { const i = n.indexOf(' '); setFirst(i < 0 ? n : n.slice(0, i)); setLast(i < 0 ? '' : n.slice(i + 1)) }
  const save = () => {
    const id = known?.id ?? add('person', { name })
    const d = add('debt', { personId: id, amount: -rest, ts: Date.now(), note: 'Rückgeld', ...(meta?.seller ? { seller: meta.seller } : {}) })
    onDone({ amount: rest, name: known?.name ?? name, after: b - rest, ids: known ? [d] : [d, id] })
  }
  return <form className="pay" onSubmit={e => { e.preventDefault(); if (ok && full) save() }}>
    <div className="pay-sum"><span>Rückgeld</span><strong>{money(change)}</strong></div>
    <Field label="Wie viel gibst du bar zurück?" error={ok ? '' : bar === null || bar < 0 ? 'Das ist kein Betrag.' : `Es müssen weniger als ${money(change)} sein.`}><input inputMode="decimal" value={cash} onChange={e => setCash(e.target.value)} placeholder="0,00" /></Field>
    <div className="chips"><button type="button" aria-pressed={bar === 0} onClick={() => setCash('')}>Nichts, alles Guthaben</button>{[...new Set([Math.floor(change / 200) * 100, 200, 500, 1000, 2000])].filter(n => n > 0 && n < change).sort((a, b) => a - b).map(n => <button type="button" key={n} aria-pressed={bar === n} onClick={() => setCash(String(n / 100))}>{money(n, true)}</button>)}</div>
    <div className="pair"><Field label="Vorname"><input value={first} onChange={e => setFirst(e.target.value)} maxLength={30} autoComplete="off" /></Field><Field label="Nachname"><input value={last} onChange={e => setLast(e.target.value)} maxLength={30} autoComplete="off" /></Field></div>
    {hints.length > 0 && <div className="chips">{hints.map(p => <button type="button" key={p.id} onClick={() => pick(p.name)}>{p.name}</button>)}</div>}
    {ok && full && <p className="muted">{known ? `${known.name}: jetzt ${state(b)}, danach ${state(b - rest)}` : `${name} ist neu und bekommt ein Konto.`}</p>}
    <button className="btn main big" disabled={!ok || !full}>{ok ? `${money(rest)} gutschreiben` : 'Gutschreiben'}</button>
    <button type="button" className="btn quiet" onClick={onBack}>Doch alles bar</button>
  </form>
}
