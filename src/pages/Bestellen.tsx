import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { Bell, Check, ChefHat, Clock3, LogOut, Minus, Plus, RefreshCw, Search, X } from 'lucide-react'
import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react'
import type { Me, MyOrder, Shop, ShopItem } from '../lib/cloud'
import { date, money, setCurrency, time } from '../lib/format'
import { search } from '../lib/search'
import { notices, type Entry } from '../lib/history'
import { cloud } from '../lib/store'
import { Account } from '../ui/Account'
import { Awning } from '../ui/Awning'
import { Count, Empty, Field, Modal, Pic, Seg, toast } from '../ui/base'
import { ding, STATUS } from '../ui/Orders'

// Seite für Kunden. Sie kennt nur den Link des Standes, nie den Stand-Code. Geprüft und gerechnet wird in der Datenbank.
const says: Record<string, string> = {
  no_shop: 'Diesen Stand gibt es nicht mehr. Frag am Stand nach dem neuen Link.', bad_name: 'Bitte gib deinen Vornamen und Nachnamen ein, ohne Zahlen.',
  bad_pin: 'Der Code hat genau 4 Zahlen.',
  shop_closed: 'Der Stand nimmt gerade keine Bestellungen an.', too_busy: 'Gerade melden sich sehr viele an. Sag am Stand Bescheid.', no_person: 'Bitte melde dich noch mal an.',
  too_many_open: 'Du hast schon 5 offene Bestellungen. Hol erst eine ab.', item_gone: 'Etwas davon gibt es nicht mehr. Schau noch mal nach.', sold_out: 'Davon ist nicht mehr genug da. Nimm etwas weniger.',
  price_changed: 'Ein Preis hat sich gerade geändert. Schau kurz drüber und bestelle noch mal.', too_late: 'Deine Bestellung ist schon in Arbeit. Sag am Stand Bescheid.', bad_order: 'Diese Bestellung gibt es nicht.',
}
const known = (e: unknown) => Object.keys(says).find(k => String((e as Error)?.message).includes(k))
const say = (e: unknown) => says[known(e) ?? ''] ?? 'Keine Verbindung. Bitte prüfe dein Internet und versuch es noch mal.'

export function Bestellen({ stand }: { stand: string }) {
  const KEY = 'bestellen-' + stand
  const [who, setWho] = useState(() => localStorage.getItem(KEY)), [shop, setShop] = useState<Shop | null>(null), [me, setMe] = useState<Me | null>(null), [err, setErr] = useState(''), [off, setOff] = useState(false)
  const tag = useRef(''), before = useRef(new Map<string, string>())
  const enter = (id: string | null) => { if (id) localStorage.setItem(KEY, id); else localStorage.removeItem(KEY); before.current.clear(); setMe(null); setWho(id) }
  const loadShop = useCallback(async () => {
    try { const s = await cloud!.shop(stand, tag.current); if ('items' in s) { setCurrency(s.currency); tag.current = s.tag; setShop(s) } setErr(''); setOff(false) }
    catch (e) { setOff(true); if (known(e) || !tag.current) setErr(say(e)) }
  }, [stand])
  const loadMe = useCallback(async () => {
    if (!who) return
    try {
      const m = await cloud!.shopMe(stand, who)
      for (const o of m.orders) { // Der Stand hat etwas umgestellt
        const old = before.current.get(o.id)
        if (old && old !== o.status && (o.status === 'ready' || o.status === 'making' || o.status === 'no')) { toast(`Bestellung ${o.no}: ${STATUS[o.status]}`, { bad: o.status === 'no' }); if (o.status === 'ready') ding() }
        before.current.set(o.id, o.status)
      }
      setMe(m); setOff(false)
    } catch (e) { if (known(e) === 'no_person') enter(null); else setOff(true) }
  }, [stand, who])
  useEffect(() => {
    if (!cloud) return
    const both = () => { if (!document.hidden) { loadShop(); loadMe() } }
    both()
    const a = setInterval(() => { if (!document.hidden) loadMe() }, 4000), b = setInterval(() => { if (!document.hidden) loadShop() }, 12000)
    document.addEventListener('visibilitychange', both); addEventListener('online', both)
    return () => { clearInterval(a); clearInterval(b); document.removeEventListener('visibilitychange', both); removeEventListener('online', both) }
  }, [loadShop, loadMe])
  useEffect(() => () => setCurrency(null), [])

  if (!cloud || err && (!shop || err === says.no_shop)) return <div className="start"><div className="start-card"><Empty icon="convenience-store" title="Das klappt gerade nicht"><p>{err || says.no_shop}</p><button className="btn main" onClick={loadShop}><RefreshCw size={18} />Noch mal versuchen</button></Empty></div></div>
  if (!shop) return <div className="start" aria-busy="true" />
  if (!who) return <Door stand={stand} shop={shop} onIn={enter} />
  if (!me) return <div className="start" aria-busy="true" />
  return <Menu {...{ stand, shop, me, who, off }} onOut={() => enter(null)} reload={() => Promise.all([loadShop(), loadMe()])} />
}

/** Erst der Name, dann der 4-stellige Code. Beim ersten Mal sucht man ihn sich aus. */
function Door({ stand, shop, onIn }: { stand: string; shop: Shop; onIn: (id: string) => void }) {
  const [step, setStep] = useState<'name' | 'new' | 'set' | 'pin'>('name'), [first, setFirst] = useState(''), [last, setLast] = useState(''), [pin, setPin] = useState(''), [cat, setCat] = useState('')
  const [err, setErr] = useState(''), [busy, setBusy] = useState(false), still = useReducedMotion()
  const send = async (code?: string) => {
    if (busy) return
    setErr(''); setBusy(true)
    try {
      const r = await cloud!.shopLogin(stand, first, last, code)
      if (r.id) return onIn(r.id)
      setPin('')
      if (r.next === 'wrong') { setStep('pin'); setErr(`Der Code stimmt nicht. Du hast noch ${r.left} ${r.left === 1 ? 'Versuch' : 'Versuche'}.`) }
      else if (r.next === 'locked') setErr(`Zu oft falsch. Versuch es in ${r.minutes} Minuten noch mal oder frag am Stand nach einem neuen Code.`)
      else setStep(r.next!)
    } catch (x) { setErr(say(x)) }
    setBusy(false)
  }
  const type = (v: string) => { const p = v.replace(/\D/g, '').slice(0, 4); setPin(p); setErr(''); if (p.length === 4 && step === 'pin') send(p) }
  const go = (e: FormEvent) => { e.preventDefault(); if (step === 'name') send(); else if (pin.length === 4) send(pin); else setErr(says.bad_pin) }
  return <div className="start">
    <Awning categories={shop.categories} value={cat} onChange={setCat} />
    <motion.div className="start-card" initial={{ y: 40, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ type: 'spring', stiffness: 160, damping: 20 }}>
      <h1>{step === 'name' ? shop.name : `Hallo ${first.trim()}`}</h1>
      <p>{step === 'name' ? 'Bestell am Handy und hol es ab, sobald es fertig ist.' : step === 'pin' ? 'Gib deinen Code mit 4 Zahlen ein.' : step === 'new' ? 'Du bist neu hier. Such dir einen Code mit 4 Zahlen aus und merk ihn dir gut.' : 'Dein Konto hat noch keinen Code. Such dir 4 Zahlen aus und merk sie dir gut.'}</p>
      <motion.form key={step === 'name' ? 'name' : 'pin'} onSubmit={go} initial={still ? false : { opacity: 0, x: 30 }} animate={{ opacity: 1, x: 0 }}>
        {step === 'name' ? <>
          <Field label="Vorname"><input required minLength={2} maxLength={30} value={first} onChange={e => setFirst(e.target.value)} autoComplete="given-name" /></Field>
          <Field label="Nachname" hint="Groß oder klein ist egal."><input required minLength={2} maxLength={30} value={last} onChange={e => setLast(e.target.value)} autoComplete="family-name" /></Field>
        </> : <label className="pin"><input autoFocus aria-label={step === 'pin' ? 'Dein Code, 4 Zahlen' : 'Neuer Code, 4 Zahlen'} value={pin} onChange={e => type(e.target.value)} inputMode="numeric" autoComplete="off" />
          <span className="pin-boxes" aria-hidden="true">{[0, 1, 2, 3].map(i => <motion.i key={i} className={(i === pin.length ? 'now' : '') + (pin[i] ? ' on' : '')} animate={{ scale: pin[i] && !still ? [1.15, 1] : 1 }}>{pin[i] ? (step === 'pin' ? '•' : pin[i]) : ''}</motion.i>)}</span></label>}
        {err && <p className="err" role="alert">{err}</p>}
        <button className="btn main big" disabled={busy || (step !== 'name' && pin.length < 4)}>{busy ? 'Moment …' : step === 'name' ? 'Weiter' : step === 'pin' ? 'Anmelden' : 'Code speichern'}</button>
        {step !== 'name' && <button type="button" className="btn quiet" disabled={busy} onClick={() => { setStep('name'); setPin(''); setErr('') }}>Anderer Name</button>}
      </motion.form>
      <p className="muted small">{step === 'pin' ? 'Code vergessen? Am Stand kann man ihn zurücksetzen.' : step === 'name' ? 'Was du bestellst, wird auf deinen Namen aufgeschrieben. Bezahlt wird am Stand.' : 'So kann niemand auf deinen Namen bestellen oder deine Schulden sehen.'}</p>
    </motion.div>
  </div>
}

function Menu({ stand, shop, me, who, off, onOut, reload }: { stand: string; shop: Shop; me: Me; who: string; off: boolean; onOut: () => void; reload: () => Promise<unknown> }) {
  const [cart, setCart] = useState<Record<string, number>>({}), [cat, setCat] = useState(''), [q, setQ] = useState(''), [sheet, setSheet] = useState(false), [note, setNote] = useState(''), [busy, setBusy] = useState(false), [err, setErr] = useState('')
  const [tab, setTab] = useState<'shop' | 'me'>('shop'), [log, setLog] = useState<Entry[] | null>(null), [bell, setBell] = useState(false)
  const SEEN = `bestellen-gesehen-${stand}-${me.name.toLowerCase()}`, [seen, setSeen] = useState(() => { const s = localStorage.getItem(SEEN); return s === null ? null : +s })
  const news = notices(log ?? [], money), fresh = seen === null ? 0 : news.filter(n => n.ts > seen).length
  const read = () => { const t = news[0]?.ts ?? 0; localStorage.setItem(SEEN, String(t)); setSeen(t) }
  useEffect(() => { let on = true; cloud!.shopHistory(stand, who).then(h => { if (on) setLog(h) }, () => {}); return () => { on = false } }, [stand, who, me.rev, off])
  useEffect(() => { if (log && seen === null) read() }, [log]) // beim ersten Mal gilt Altes als gesehen
  const oid = useRef('') // bleibt gleich, bis die Bestellung sicher angekommen ist: so wird nie doppelt bestellt
  const still = useReducedMotion()
  const lines = shop.items.filter(i => cart[i.id]).map(i => ({ i, n: cart[i.id] })), total = lines.reduce((a, l) => a + l.i.price * l.n, 0), pieces = lines.reduce((a, l) => a + l.n, 0)
  const find = q.trim(), list = find ? search(shop.items, find, i => i.name) : shop.items.filter(i => !cat || i.categoryId === cat), rank = (i: ShopItem) => { const n = shop.categories.findIndex(c => c.id === i.categoryId); return n < 0 ? 999 : n }
  if (!cat && !find) list.sort((a, b) => rank(a) - rank(b))
  const why = (i: ShopItem) => (i.left !== null && (cart[i.id] ?? 0) >= i.left ? (i.left ? `Es sind nur noch ${i.left} da.` : 'Das ist gerade ausverkauft.') : (cart[i.id] ?? 0) >= 50 ? 'Mehr als 50 Stück gehen nicht auf einmal.' : '')
  const more = (i: ShopItem) => { const no = why(i); if (no) return toast(no, { bad: true }); oid.current = ''; setCart(c => ({ ...c, [i.id]: (c[i.id] ?? 0) + 1 })) }
  const less = (i: ShopItem) => { oid.current = ''; setCart(c => ({ ...c, [i.id]: Math.max(0, (c[i.id] ?? 0) - 1) })) }
  const order = async () => {
    setBusy(true); setErr(''); oid.current ||= crypto.randomUUID()
    try {
      await cloud!.shopOrder(stand, who, oid.current, lines.map(l => ({ id: l.i.id, qty: l.n })), note, total)
      oid.current = ''; setCart({}); setNote(''); setSheet(false); toast('Bestellung ist angekommen'); scrollTo({ top: 0, behavior: still ? 'auto' : 'smooth' })
    } catch (e) { setErr(say(e)) }
    await reload(); setBusy(false)
  }
  const mine = me.orders
  return <div className="guest">
    <header className="hq-top"><b>{shop.name}</b><span className={'live' + (off ? ' off' : '')} role="status">{off ? 'Offline' : 'Live'}</span><button className="btn bell" onClick={() => { setBell(true); read() }} aria-label={fresh ? `${fresh} neue Benachrichtigungen` : 'Benachrichtigungen'}><Bell size={18} />{fresh > 0 && <motion.em key={fresh} initial={still ? false : { scale: 1.6 }} animate={{ scale: 1 }}>{fresh > 9 ? '9+' : fresh}</motion.em>}</button><button className="btn" onClick={onOut} aria-label={`${me.name} abmelden`}><LogOut size={18} /><span className="wide-only">Abmelden</span></button></header>
    <div className="page tabs"><Seg label="Bereich" value={tab} onChange={setTab} options={[['shop', 'Bestellen'], ['me', 'Mein Konto']]} /></div>
    {tab === 'me' ? <div className="page narrow"><h1>Hallo {me.name.split(' ')[0]}</h1><Account shop={shop} balance={me.balance} list={log} /></div> : <>
    <Awning categories={shop.categories} value={find ? '#' : cat} onChange={c => { setCat(c); setQ('') }} />
    <div className="page">
      <h1>Hallo {me.name.split(' ')[0]}, was darf’s sein?</h1>
      <AnimatePresence initial={false}>{mine.filter(o => o.status !== 'done' && o.status !== 'cancel' && (o.status !== 'no' || Date.now() - o.ts < 30 * 60000)).map(o => <Mine key={o.id} o={o} onCancel={() => cloud!.shopCancel(stand, who, o.id).then(() => toast('Bestellung abgesagt'), e => toast(say(e), { bad: true })).then(reload)} />)}</AnimatePresence>
      {!shop.open && <p className="card closed" role="status">{says.shop_closed} Schau später noch mal vorbei.</p>}
      <div className="search"><Search size={18} /><input value={q} onChange={e => setQ(e.target.value)} placeholder="Was suchst du?" aria-label="Artikel suchen" />{q && <button aria-label="Suche löschen" onClick={() => setQ('')}><X size={18} /></button>}</div>
    </div>
    {!list.length ? <Empty icon="fork-and-knife" title={find ? `Nichts zu „${find}“ gefunden` : 'Hier gibt es gerade nichts'} /> : <div className="grid">{list.map(i => { const n = cart[i.id] ?? 0, gone = i.left === 0, c = shop.categories.find(x => x.id === i.categoryId)
      return <motion.div key={i.id} className={'item' + (gone ? ' out' : '')} style={{ '--c': c?.color ?? 'var(--good)' } as React.CSSProperties} whileTap={{ scale: 0.97 }}>
        <button className="plain pickme" disabled={!shop.open || gone} onClick={() => more(i)} aria-label={`${i.name} dazu, ${money(i.price)}`}>
          <span className="item-pic"><Pic look={i} name={i.name} size={72} color={c?.color} />{i.offer && <span className="sale">{i.offer}</span>}</span><b>{i.name}</b>
          <span className="item-row"><span className="price">{i.price < i.full && <s>{money(i.full)}</s>}{money(i.price)}</span>{i.left !== null && <small className={gone ? 'lvl leer' : ''}>{gone ? 'ausverkauft' : `noch ${i.left}`}</small>}</span>
        </button>
        {n > 0 && <><motion.em key={n} initial={still ? false : { scale: 1.5 }} animate={{ scale: 1 }}>{n}</motion.em><button className="btn less" onClick={() => less(i)} aria-label={`${i.name} weniger`}><Minus size={18} />Weniger</button></>}
      </motion.div> })}</div>}
    </>}
    <AnimatePresence>{pieces > 0 && tab === 'shop' && <motion.button className="cartbar guestbar" initial={{ y: 100 }} animate={{ y: 0 }} exit={{ y: 100 }} transition={{ type: 'spring', stiffness: 400, damping: 32 }} onClick={() => { setErr(''); setSheet(true) }}><em>{pieces}</em>Bestellen<b><Count value={total} format={money} /></b></motion.button>}</AnimatePresence>
    <Modal open={bell} onClose={() => setBell(false)} title="Benachrichtigungen">{news.length ? <ul className="rows news">{news.slice(0, 50).map(n => <li key={n.id}><Pic look={{ icon: n.icon }} name="" size={38} /><div className="grow"><b>{n.title}</b><small>{n.text}</small><small>{date(n.ts)}, {time(n.ts)}</small></div></li>)}</ul> : <Empty icon="label" title="Noch nichts Neues"><p>Hier steht, wenn deine Bestellung fertig ist oder eine Zahlung eingetragen wurde.</p></Empty>}</Modal>
    <Modal open={sheet && pieces > 0} onClose={() => setSheet(false)} title="Deine Bestellung">
      <ul className="rows">{lines.map(({ i, n }) => <li key={i.id}><Pic look={i} name={i.name} size={40} /><div className="grow"><b>{i.name}</b><small>{money(i.price * n)}</small></div>
        <div className="step"><button className="soft" aria-label={`${i.name} weniger`} onClick={() => less(i)}><Minus size={16} /></button><span>{n}</span><button className="soft" aria-label={`${i.name} mehr`} onClick={() => more(i)}><Plus size={16} /></button></div></li>)}</ul>
      <Field label="Notiz" hint="Kann leer bleiben."><textarea rows={2} maxLength={200} value={note} onChange={e => { oid.current = ''; setNote(e.target.value) }} placeholder="z. B. bitte ohne Käse, mit extra Soße" /></Field>
      <div className="pay-sum"><span>Summe</span><strong>{money(total)}</strong></div>
      <p className="muted small">Der Betrag wird auf {me.name} aufgeschrieben. Bezahlt wird am Stand.</p>
      {err && <p className="err" role="alert">{err}</p>}
      <button className="btn main big" disabled={busy || !shop.open} onClick={order}>{busy ? 'Wird geschickt …' : 'Jetzt bestellen'}</button>
    </Modal>
  </div>
}

const STEPS = [['new', 'Angekommen', Check], ['making', 'In Bearbeitung', ChefHat], ['ready', 'Fertig', Clock3]] as const
function Mine({ o, onCancel }: { o: MyOrder; onCancel: () => void }) {
  const at = STEPS.findIndex(s => s[0] === o.status)
  return <motion.section layout className={'card mine ' + o.status} initial={{ opacity: 0, y: -16 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} aria-live="polite">
    <div className="card-head"><h2>{o.status === 'ready' ? 'Fertig, komm vorbei!' : o.status === 'making' ? 'Wird gerade gemacht' : o.status === 'no' ? 'Leider abgelehnt' : 'Bestellung ist angekommen'}</h2><span className="ono">Nr. {o.no}</span></div>
    {o.status === 'no' ? <p>Der Stand kann das gerade nicht machen. Du musst nichts bezahlen.</p> : <ol className="track">{STEPS.map(([k, l, Icon], i) => <li key={k} className={i < at ? 'past' : i === at ? 'now' : ''} aria-current={i === at ? 'step' : undefined}><i>{i < at ? <Check size={18} /> : <Icon size={18} />}</i><span>{l}</span></li>)}</ol>}
    <p>{o.lines.map(l => `${l.qty}× ${l.name}`).join(', ')}{o.note && <><br /><span className="muted">„{o.note}“</span></>}</p>
    <div className="card-head"><small>{time(o.ts)}, {money(o.total)}</small>{o.status === 'new' && <button className="btn quiet" onClick={onCancel}><X size={16} />Absagen</button>}</div>
  </motion.section>
}
