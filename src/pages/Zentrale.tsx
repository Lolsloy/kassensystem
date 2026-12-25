import { motion } from 'motion/react'
import { ArrowLeft, Copy, Download, Eye, EyeOff, History as HistoryIcon, KeyRound, LogOut, Plus, Settings2, Store, Trash2, Unlink } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { cleanCode } from '../lib/code'
import { setCart } from '../lib/cart'
import { search } from '../lib/search'
import { date, money, num, setCurrency, time } from '../lib/format'
import type { Backup } from '../lib/cloud'
import { addStall, align, backupNow, closeHq, createStall, deleteStall, listBackups, merge, openHq, refresh, removeStall, renewHqCode, renewStallCode, restoreBackup, setPerson, stallBackup, useHq, type Stall } from '../lib/hq'
import { historyOf } from '../lib/history'
import { heavy } from '../lib/model'
import { topItems, totals, shopping } from '../lib/stats'
import { joinStand, useKasse } from '../lib/store'
import { Empty, Field, Modal, Pic, Seg, toast } from '../ui/base'
import { Bar, Costs, Heatmap, Hero, Hours, Paid, Sellers, TopList, UsageBlock, useRange, Verlauf, Why, type Range } from '../ui/StatBlocks'
import { useNow } from '../ui/Offers'
import { PinReset } from '../ui/PinReset'
import { Facts, History } from '../ui/History'
import { isOpen, OrderList } from '../ui/Orders'
import { OpenDays, type Open } from '../ui/OpenDays'
import { lasts } from './Artikel'
import { copyText, shoppingText } from './Einkauf'

const bad = (e: unknown) => toast((e as Error).message, { bad: true })
const copy = (t: string, what: string) => navigator.clipboard.writeText(t).then(() => toast(what + ' kopiert'), () => toast('Kopieren ist gesperrt', { bad: true }))

export function Zentrale() {
  const hq = useHq(), { meta } = useKasse()
  useEffect(() => () => setCurrency(null), [])
  useEffect(() => { refresh(); const now = () => { if (!document.hidden) refresh() }, t = setInterval(now, 5000); document.addEventListener('visibilitychange', now); addEventListener('online', now); return () => { clearInterval(t); document.removeEventListener('visibilitychange', now); removeEventListener('online', now) } }, [hq.code])
  return (
    <div className="hq">
      <header className="hq-top"><a href="#kasse" className="btn"><ArrowLeft size={18} />{meta ? 'Zur Kasse' : 'Zurück'}</a><b>{hq.code && hq.name ? `Admin: ${hq.name}` : 'Admin'}</b>{hq.loaded && <span className={'live' + (hq.error ? ' off' : '')} role="status">{hq.error ? `Nicht aktuell, zuletzt ${time(hq.at)}` : 'Live'}</span>}</header>
      <div className="page">{!hq.code ? <Door /> : !hq.loaded ? <div className="empty">{hq.error ? <><h3>Das klappt gerade nicht</h3><p>{hq.error}</p><div className="actions"><button className="btn main" onClick={() => refresh()}>Noch mal versuchen</button><button className="btn" onClick={closeHq}>Neu anmelden</button></div></> : <p>Lade deine Stände …</p>}</div> : <Board stalls={hq.stalls} code={hq.code} error={hq.error} />}</div>
    </div>
  )
}

function Door() {
  const hq = useHq()
  const [name, setName] = useState(hq.name), [code, setCode] = useState(''), [err, setErr] = useState(''), [busy, setBusy] = useState(false)
  return <div className="page narrow">
    <form className="card" onSubmit={e => { e.preventDefault(); setErr(''); setBusy(true); openHq(name.trim(), code).catch(x => setErr((x as Error).message)).finally(() => setBusy(false)) }}>
      <h1>Admin-Anmeldung</h1>
      <Field label="Dein Name"><input required value={name} onChange={e => setName(e.target.value)} maxLength={30} autoComplete="username" /></Field>
      <Field label="Admin-Key" error={err}><input className="code" type="password" value={code} onChange={e => setCode(cleanCode(e.target.value))} placeholder="XXXXX-XXXXX-XXXXX" autoComplete="current-password" /></Field>
      <button className="btn main" disabled={busy || !name.trim() || code.length !== 17}>{busy ? 'Moment …' : 'Anmelden'}</button>
      <p className="muted small">Du verkaufst an einem Stand? Dann brauchst du den Stand-Code, nicht den Admin-Key.</p>
    </form>
  </div>
}

function Board({ stalls, code, error }: { stalls: Stall[]; code: string; error: string }) {
  const [r, rangeBar] = useRange()
  const [pick, setPick] = useState('all'), [add, setAdd] = useState(false), [manage, setManage] = useState<string | null>(null), [boss, setBoss] = useState(false)
  const curs = [...new Set(stalls.map(s => s.model.settings.currency))]
  const aligned = useMemo(() => align(stalls), [stalls])
  // Verschiedene Währungen werden nie zusammengezählt
  const cur = pick.startsWith('all:') ? pick.slice(4) : curs[0]
  const one = aligned.find(s => s.id === pick)
  const shown = one ? [one] : aligned.filter(s => s.model.settings.currency === cur)
  const m = useMemo(() => merge(shown), [stalls, pick])
  setCurrency(m.settings.currency)
  const chips: [string, string][] = [...(curs.length > 1 ? curs.map((c): [string, string] => ['all:' + c, `Alle (${c === 'EUR' ? 'Euro' : 'Franken'})`]) : [['all', 'Alle Stände'] as [string, string]]), ...stalls.map((s): [string, string] => [s.id, s.name])]
  const sel = one ? pick : curs.length > 1 ? 'all:' + cur : 'all'
  const managed = stalls.find(s => s.id === manage)
  return <>
    <div className="bar"><h1>{one ? one.name : 'Alle Stände'}</h1>{stalls.length > 0 && rangeBar}<button className="btn" onClick={() => setBoss(true)}><KeyRound size={18} />Admin-Key</button><button className="btn main" onClick={() => setAdd(true)}><Plus size={18} />Stand</button></div>
    {error && <p className="err" role="alert">{error} Du siehst den letzten geladenen Stand.</p>}
    {!stalls.length ? <Empty icon="convenience-store" title="Noch kein Stand in der Zentrale"><p>Sobald jemand einen Stand eröffnet, erscheint er hier von selbst.</p><button className="btn main" onClick={() => setAdd(true)}><Plus size={18} />Stand hinzufügen</button></Empty> : <>
      <div className="chips scroll">{chips.map(([k, l]) => <button key={k} aria-pressed={k === sel} onClick={() => setPick(k)}>{l}</button>)}</div>
      <div className="stats">
        <Live stalls={one ? stalls.filter(s => s.id === one.id) : stalls} />
        <Hero m={m} r={r} />
        <Compare stalls={shown} r={r} onManage={setManage} onPick={setPick} />
        <Why m={m} r={r} stalls={shown} />
        <Codes stalls={one ? stalls.filter(s => s.id === one.id) : stalls} />
        <Verlauf m={m} r={r} />
        <Stocks stalls={shown} />
        <Hours m={m} r={r} stalls={shown} />
        <Matrix stalls={shown} r={r} />
        <Costs m={m} r={r} />
        <UsageBlock m={m} r={r} />
        <TopList m={m} r={r} />
        <Paid m={m} r={r} />
        <Heatmap m={m} />
        <Sellers m={m} r={r} />
        <People stalls={one ? stalls.filter(s => s.id === one.id) : stalls} />
      </div></>}
    <Modal open={add} onClose={() => setAdd(false)} title="Stand hinzufügen"><AddStall stalls={stalls} onDone={() => setAdd(false)} /></Modal>
    <Modal open={!!managed} onClose={() => setManage(null)} title={managed?.name ?? ''}>{managed && <Manage s={managed} onDone={() => setManage(null)} />}</Modal>
    <Modal open={boss} onClose={() => setBoss(false)} title="Dein Admin-Key"><Boss code={code} onDone={() => setBoss(false)} /></Modal>
  </>
}

/** Offene Bestellungen aller Stände, die am längsten warten zuerst. */
function Live({ stalls }: { stalls: Stall[] }) {
  const now = useNow()
  const all = stalls.flatMap(s => s.model.orders.filter(isOpen).map(o => ({ o, s }))).sort((a, b) => a.o.ts - b.o.ts), of = new Map(all.map(x => [x.o.id, x.s.name]))
  if (!all.length && !stalls.some(s => s.model.settings.orders)) return null
  return <section className="card full"><div className="card-head"><h2>Bestellungen gerade{all.length > 0 && ` (${all.length})`}</h2></div>{all.length ? <OrderList orders={all.map(x => x.o)} now={now} where={o => of.get(o.id)!} /> : <p className="muted">Nichts offen. Neue Bestellungen erscheinen hier von selbst.</p>}</section>
}

function Compare({ stalls, r, onManage, onPick }: { stalls: Stall[]; r: Range; onManage: (id: string) => void; onPick: (id: string) => void }) {
  const [by, setBy] = useState<'revenue' | 'plus'>('revenue')
  const list = stalls.map(s => ({ s, t: totals(s.model, r.from, r.to) })).sort((a, b) => b.t[by] - a.t[by]), max = Math.max(1, ...list.map(x => x.t[by]))
  return <section className="card full"><div className="card-head"><h2>{stalls.length > 1 ? 'Stände im Vergleich' : 'Dieser Stand'}</h2>{stalls.length > 1 && <Seg label="Vergleich" value={by} onChange={setBy} options={[['revenue', 'Umsatz'], ['plus', 'Plus']]} />}</div>
    <ol className="top">{list.map(({ s, t }, i) => { const owed = s.model.people.map(p => s.model.balance.get(p.id) ?? 0); const plus = owed.reduce((a, b) => a + Math.max(0, b), 0), minus = owed.reduce((a, b) => a + Math.max(0, -b), 0)
      return <motion.li key={s.id} layout><Pic name={s.name} size={44} /><div className="grow"><div className="top-text"><button className="plain" onClick={() => onPick(s.id)}><b>{s.name}</b></button><span><b>{money(t[by])}</b></span></div><Bar v={t[by]} max={max} i={i} />
        <small>{num(t.count)} Verkäufe, {by === 'revenue' ? `${money(t.plus)} Plus` : `${money(t.revenue)} Umsatz`}{plus > 0 && `, ${money(plus)} Schulden offen`}{minus > 0 && `, ${money(minus)} Guthaben`}</small></div>
        <button className="btn" aria-label={`${s.name} verwalten`} onClick={() => onManage(s.id)}><Settings2 size={18} /><span className="wide-only">Code und mehr</span></button></motion.li> })}</ol>
  </section>
}

function Stocks({ stalls }: { stalls: Stall[] }) {
  const low = stalls.flatMap(s => { const x = shopping(s.model); return [...x.out, ...x.soon].map(b => ({ f: b.f, s })) })
  low.sort((a, b) => a.f.daysLeft - b.f.daysLeft)
  const own = stalls.flatMap(s => s.model.wants.filter(w => !w.done).map(w => ({ w, s })))
  return <section className="card"><div className="card-head"><h2>Einkaufen</h2>{low.length + own.length > 0 && <button className="btn" onClick={() => copyText(stalls.map(s => shoppingText(s.model)).join('\n\n'), 'Einkaufsliste kopiert')}><Copy size={18} />Liste kopieren</button>}</div>{low.length + own.length ? <ul className="rows tallrows">{low.map(({ f, s }) => <li key={s.id + f.item.id}><Pic look={f.item} name={f.item.name} size={38} /><div className="grow"><b>{f.item.name}</b>{stalls.length > 1 && <small>{s.name}</small>}<small className={'lvl ' + f.level}>{lasts(f)}</small></div>{f.buy > 0 && <strong className="need">{f.buy}<small>kaufen</small></strong>}</li>)}{own.map(({ w, s }) => <li key={w.id}><Pic name={w.name} size={38} /><div className="grow"><b>{w.name}</b><small>{[stalls.length > 1 && s.name, w.qty, 'selbst eingetragen'].filter(Boolean).join(', ')}</small></div></li>)}</ul> : <p className="muted">Überall ist genug da.</p>}</section>
}

function Matrix({ stalls, r }: { stalls: Stall[]; r: Range }) {
  const [unit, setUnit] = useState<'qty' | 'revenue'>('qty')
  const per = stalls.map(s => new Map(topItems(s.model, r.from, r.to).map(t => [t.itemId, t])))
  const ids = [...new Set(per.flatMap(p => [...p.keys()]))]
  const rows = ids.map(id => ({ id, name: per.map(p => p.get(id)?.name).find(Boolean)!, v: per.map(p => p.get(id)?.[unit] ?? 0) })).map(x => ({ ...x, sum: x.v.reduce((a, b) => a + b, 0) })).sort((a, b) => b.sum - a.sum)
  const show = (v: number) => (v ? (unit === 'qty' ? num(v) : money(v)) : '–')
  const csv = () => {
    const q = (s: string) => `"${(/^[=+\-@\t]/.test(s) ? "'" + s : s).replace(/"/g, '""')}"`, n = (v: number) => (unit === 'qty' ? String(v) : (v / 100).toFixed(2).replace('.', ','))
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['\ufeff' + [['Artikel', ...stalls.map(s => q(s.name)), 'Gesamt'], ...rows.map(x => [q(x.name), ...x.v.map(n), n(x.sum)])].map(l => l.join(';')).join('\r\n')], { type: 'text/csv' })); a.download = 'staende.csv'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000)
  }
  return <section className="card full"><div className="card-head"><h2>Was wurde wo verkauft?</h2><Seg label="Einheit" value={unit} onChange={setUnit} options={[['qty', 'Stück'], ['revenue', 'Umsatz']]} /><button className="btn" disabled={!rows.length} onClick={csv}><Download size={18} />Für Excel</button></div>
    {rows.length ? <div className="tablewrap matrix"><table><thead><tr><th>Artikel</th>{stalls.map(s => <th key={s.id}>{s.name}</th>)}{stalls.length > 1 && <th>Gesamt</th>}</tr></thead>
      <tbody>{rows.map(x => <tr key={x.id || 'frei'}><td>{x.id ? x.name : 'Freie Beträge'}</td>{x.v.map((v, i) => <td key={i}>{show(v)}</td>)}{stalls.length > 1 && <td><b>{show(x.sum)}</b></td>}</tr>)}</tbody></table></div> : <p className="muted">Keine Verkäufe {r.word}.</p>}
  </section>
}

function People({ stalls }: { stalls: Stall[] }) {
  const [q, setQ] = useState(''), [ask, setAsk] = useState(''), [busy, setBusy] = useState(false), [open, setOpen] = useState('')
  const all = stalls.flatMap(s => s.model.people.map(p => ({ s, p, b: s.model.balance.get(p.id) ?? 0 })))
  const one = all.find(x => x.p.id === open), log = one ? historyOf(one.s.model, one.p.id) : [], fmt = (c: number) => (c / 100).toLocaleString('de-DE', { style: 'currency', currency: one?.s.model.settings.currency ?? 'EUR' })
  const list = search(all, q, x => x.p.name).sort((a, b) => b.b - a.b)
  const text = (b: number, s: Stall) => { const v = (Math.abs(b) / 100).toFixed(2).replace('.', ',') + (s.model.settings.currency === 'EUR' ? ' €' : ' CHF'); return b > 0 ? `${v} Schulden` : b < 0 ? `${v} Guthaben` : 'ausgeglichen' }
  const del = (x: (typeof all)[number]) => { setBusy(true); setPerson(x.s, x.p.id, true).then(() => { setAsk(''); toast(`${x.p.name} gelöscht`, { undo: () => { setPerson(x.s, x.p.id, false).catch(bad) } }) }, bad).finally(() => setBusy(false)) }
  return <section className="card full"><div className="card-head"><h2>Personen</h2>{all.length > 5 && <input className="personq" value={q} onChange={e => setQ(e.target.value)} placeholder="Name suchen" aria-label="Person suchen" />}</div>
    {!list.length ? <p className="muted">{all.length ? 'Niemand gefunden.' : 'Noch keine Konten.'}</p> : <ul className="rows tallrows">{list.map(x => <li key={x.p.id}><Pic name={x.p.name} size={38} /><div className="grow"><button className="plain namelink" onClick={() => setOpen(x.p.id)}><b>{x.p.name}</b></button><small>{x.s.name}, {heavy(x.b, x.s.model.settings.limit) ? <span className="mark">{text(x.b, x.s)}</span> : text(x.b, x.s)}</small>
      {ask === x.p.id && <div className="actions askdel"><small className="err">{x.b ? `Achtung, ${text(x.b, x.s)} gehen damit verloren.` : 'Wirklich löschen?'}</small><button className="btn" onClick={() => setAsk('')}>Abbrechen</button><button className="btn danger" disabled={busy} onClick={() => del(x)}>Löschen</button></div>}</div>
      {ask !== x.p.id && <button className="round" aria-label={`${x.p.name} löschen`} onClick={() => setAsk(x.p.id)}><Trash2 size={18} /></button>}</li>)}</ul>}
    <Modal open={!!one} onClose={() => setOpen('')} title={one?.p.name ?? ''}>{one && <><div className={'balance' + (one.b > 0 ? ' owe' : one.b < 0 ? ' paid' : '')}><span>{one.s.name}: {one.b > 0 ? 'Schulden' : one.b < 0 ? 'Guthaben' : 'ausgeglichen'}</span><strong>{fmt(Math.abs(one.b))}</strong></div><Facts list={log} fmt={fmt} /><h3>Verlauf</h3><History list={log} balance={one.b} fmt={fmt} /><PinReset code={one.s.code} person={one.p.id} name={one.p.name} /></>}</Modal>
  </section>
}

function Codes({ stalls }: { stalls: Stall[] }) {
  return <section className="card"><h2>Codes</h2><p className="muted small">Hat sich jemand abgemeldet? Schick den Code, dann ist alles wieder da.</p>
    <ul className="rows tallrows">{stalls.map(s => <li key={s.id}><div className="grow"><strong className="codeline">{s.code}</strong><small>{s.name}</small></div><button className="round" aria-label={`Code von ${s.name} kopieren`} onClick={() => copy(s.code, `Code von ${s.name}`)}><Copy size={18} /></button></li>)}</ul></section>
}

function AddStall({ stalls, onDone }: { stalls: Stall[]; onDone: () => void }) {
  const [mode, setMode] = useState<'new' | 'code'>('new'), [name, setName] = useState(''), [from, setFrom] = useState(''), [open, setOpen] = useState<Open>({}), [code, setCode] = useState(''), [busy, setBusy] = useState(false)
  const run = (p: Promise<void>, ok: string) => { setBusy(true); p.then(() => { toast(ok); onDone() }, bad).finally(() => setBusy(false)) }
  return <form onSubmit={e => { e.preventDefault(); if (mode === 'new') run(createStall(name.trim(), from, open), `${name.trim()} ist eröffnet`); else run(addStall(code), 'Stand ist jetzt in der Zentrale') }}>
    <Seg label="Hinzufügen" value={mode} onChange={setMode} options={[['new', 'Neuer Stand'], ['code', 'Vorhandener Stand']]} />
    {mode === 'new' ? <><Field label="Name des Standes"><input autoFocus value={name} onChange={e => setName(e.target.value)} maxLength={40} placeholder="z. B. Stand am Bahnhof" /></Field>
      {stalls.length > 0 && <Field label="Artikel übernehmen von" hint="Preise und Bilder kommen mit, der Bestand startet leer."><select value={from} onChange={e => setFrom(e.target.value)}><option value="">Leer anfangen</option>{stalls.map(s => <option key={s.id} value={s.id}>{s.name} ({s.model.items.length} Artikel)</option>)}</select></Field>}<OpenDays value={open} onChange={setOpen} /></>
      : <Field label="Stand-Code" hint="Steht auf einem Gerät des Standes unter „Stand“."><input className="code" value={code} onChange={e => setCode(cleanCode(e.target.value))} placeholder="XXXXX-XXXXX" autoComplete="off" autoCapitalize="characters" /></Field>}
    <button className="btn main" disabled={busy || (mode === 'new' ? !name.trim() : code.length !== 11)}>{busy ? 'Moment …' : mode === 'new' ? 'Stand eröffnen' : 'Dazuholen'}</button>
  </form>
}

function Manage({ s, onDone }: { s: Stall; onDone: () => void }) {
  const { meta, pending } = useKasse(), hq = useHq()
  const [ask, setAsk] = useState<'code' | 'out' | 'del' | 'back' | null>(null), [typed, setTyped] = useState(''), [busy, setBusy] = useState(false)
  const run = (p: Promise<unknown>, ok: string, then?: () => void) => { setBusy(true); p.then(() => { toast(ok); setAsk(null); then?.() }, bad).finally(() => setBusy(false)) }
  const here = meta?.standId === s.id
  const save = () => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([stallBackup(s)], { type: 'application/json' })); a.download = `kasse-sicherung-${s.code}.json`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000) }
  const open = () => {
    if (here) { location.hash = 'kasse'; return }
    if (meta && !meta.demo && (pending > 0 || !meta.registered)) return bad(new Error('Auf diesem Gerät warten noch Verkäufe auf den Abgleich. Geh kurz online und versuch es dann noch mal.'))
    run(joinStand(s.code, meta?.seller || hq.name), `${s.name} ist geöffnet`, () => { setCart([]); location.hash = 'kasse' })
  }
  return <>
    <p>Mit diesem Code kommen deine Leute an diesem Stand hinein.</p>
    <div className="codebox"><strong>{s.code}</strong><button className="btn" onClick={() => copy(s.code, 'Code')}><Copy size={18} />Kopieren</button></div>
    <button className="btn main" disabled={busy} onClick={open}><Store size={18} />Auf diesem Gerät öffnen</button>
    {ask === 'code' ? <div className="balance"><p>Alle Geräte dieses Standes brauchen dann den neuen Code.</p><div className="actions"><button className="btn" onClick={() => setAsk(null)}>Abbrechen</button><button className="btn main" disabled={busy} onClick={() => run(renewStallCode(s.id), 'Neuer Code ist aktiv')}>Neuen Code machen</button></div></div>
      : ask === 'del' ? <form className="balance owe" onSubmit={e => { e.preventDefault(); run(deleteStall(s.id), `${s.name} ist gelöscht`, onDone) }}>
        <p><b>{s.name} ({s.code}) endgültig löschen?</b> {num(s.model.valid.length)} Verkäufe, {num(s.model.items.length)} Artikel und {num(s.model.people.length)} Konten sind dann weg. Das lässt sich nicht rückgängig machen.</p>
        <button type="button" className="btn" onClick={save}><Download size={18} />Vorher Sicherung speichern</button>
        <Field label={`Zum Löschen den Code ${s.code} eintippen`}><input className="code" value={typed} onChange={e => setTyped(cleanCode(e.target.value))} autoComplete="off" autoCapitalize="characters" /></Field>
        <div className="actions"><button type="button" className="btn" onClick={() => setAsk(null)}>Abbrechen</button><button className="btn danger" disabled={busy || typed !== s.code}>Endgültig löschen</button></div></form>
      : ask === 'back' ? <Backups s={s} onBack={() => setAsk(null)} />
      : ask === 'out' ? <div className="balance"><p>Der Stand läuft normal weiter, du siehst ihn hier nur nicht mehr. Schreib dir vorher den Code auf, damit du ihn wieder dazuholen kannst.</p><div className="actions"><button className="btn" onClick={() => setAsk(null)}>Abbrechen</button><button className="btn danger" disabled={busy} onClick={() => run(removeStall(s.id), 'Aus der Zentrale entfernt', onDone)}>Entfernen</button></div></div>
      : <div className="actions"><button className="btn quiet" onClick={() => setAsk('back')}><HistoryIcon size={18} />Sicherungen</button><button className="btn quiet" onClick={() => setAsk('code')}><KeyRound size={18} />Neuer Code</button><button className="btn danger" onClick={() => setAsk('out')}><Unlink size={18} />Aus Zentrale entfernen</button><button className="btn danger" onClick={() => { setTyped(''); setAsk('del') }}><Trash2 size={18} />Stand löschen</button></div>}
  </>
}

/** Die automatischen Sicherungen in der Datenbank, zweimal am Tag. */
function Backups({ s, onBack }: { s: Stall; onBack: () => void }) {
  const [list, setList] = useState<Backup[] | null>(null), [ask, setAsk] = useState<Backup | null>(null), [busy, setBusy] = useState(false)
  const load = () => listBackups(s.id).then(setList)
  useEffect(() => { load().catch(e => { bad(e); onBack() }) }, [])
  const run = (p: Promise<unknown>, ok: string) => { setBusy(true); p.then(load).then(() => { setAsk(null); toast(ok) }).catch(bad).finally(() => setBusy(false)) }
  const at = (b: Backup) => { const t = Date.parse(b.at); return `${date(t)}, ${time(t)} Uhr` }
  return ask ? <div className="balance owe"><p><b>{s.name} auf {at(ask)} zurücksetzen?</b> Alles, was danach verkauft oder geändert wurde, verschwindet auf allen Geräten. Der jetzige Zustand wird vorher gesichert, du kannst also wieder zurück.</p>
      <div className="actions"><button className="btn" disabled={busy} onClick={() => setAsk(null)}>Abbrechen</button><button className="btn danger" disabled={busy} onClick={() => run(restoreBackup(s.id, ask.id), 'Die Sicherung ist zurückgeholt')}>{busy ? 'Moment …' : 'Zurückholen'}</button></div></div>
    : <><h3>Sicherungen</h3><p className="muted small">Zweimal am Tag von selbst, wenn sich etwas geändert hat. Die letzten 10 bleiben.</p>
      {!list ? <p className="muted">Lade …</p> : !list.length ? <p className="muted">Noch keine Sicherung.</p> : <ul className="rows tallrows">{list.map(b => <li key={b.id}><div className="grow"><b>{at(b)}</b><small>{num(b.sales)} Verkäufe, {num(b.items)} Artikel, {num(b.people)} Konten</small></div><button className="btn" disabled={busy} onClick={() => setAsk(b)}>Zurückholen</button></li>)}</ul>}
      <div className="actions"><button className="btn quiet" onClick={onBack}>Zurück</button><button className="btn main" disabled={busy} onClick={() => run(backupNow(s.id), 'Gesichert')}>Jetzt sichern</button></div></>
}

function Boss({ code, onDone }: { code: string; onDone: () => void }) {
  const [show, setShow] = useState(false), [ask, setAsk] = useState(false)
  return <>
    <p>Damit öffnest du die Zentrale auf jedem Gerät. <b>Schreib ihn dir auf und gib ihn niemandem:</b> Er zeigt alle Stände samt ihren Codes. Vergessen? In Supabase steht er in der Tabelle kasse_hq.</p>
    <div className="codebox"><strong className="boss">{show ? code : '•••••-•••••-•••••'}</strong><div className="inline"><button className="round" aria-label={show ? 'Verbergen' : 'Anzeigen'} onClick={() => setShow(!show)}>{show ? <EyeOff size={20} /> : <Eye size={20} />}</button><button className="btn" onClick={() => copy(code, 'Admin-Key')}><Copy size={18} />Kopieren</button></div></div>
    {ask ? <div className="balance"><p>Auf diesem Gerät kommst du dann nur mit dem Admin-Key wieder hinein.</p><div className="actions"><button className="btn" onClick={() => setAsk(false)}>Abbrechen</button><button className="btn danger" onClick={() => { closeHq(); onDone() }}>Abmelden</button></div></div>
      : <div className="actions"><button className="btn quiet" onClick={() => renewHqCode().then(() => { setShow(true); toast('Neuer Admin-Key, bitte aufschreiben') }, bad)}><KeyRound size={18} />Neuer Admin-Key</button><button className="btn quiet" onClick={() => setAsk(true)}><LogOut size={18} />Abmelden</button></div>}
  </>
}
