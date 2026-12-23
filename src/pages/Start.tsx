import { motion } from 'motion/react'
import { useRef, useState, type FormEvent } from 'react'
import { cleanCode } from '../lib/code'
import { demo } from '../lib/demo'
import { cloud, createStand, importBackup, joinStand } from '../lib/store'
import { ShieldCheck } from 'lucide-react'
import { Awning } from '../ui/Awning'
import { OpenDays, type Open } from '../ui/OpenDays'
import { Field, Seg, toast } from '../ui/base'

const SHOW = [['Softdrinks', 'cup-with-straw'], ['Essen', 'hamburger'], ['Süßspeisen', 'waffle'], ['Heißes', 'hot-beverage'], ['Snacks', 'popcorn']].map(([name, icon], sort) => ({ id: name, name, icon, color: '', sort }))
export function Start() {
  const [mode, setMode] = useState<'new' | 'join'>('new')
  const [name, setName] = useState(''), [seller, setSeller] = useState(''), [open, setOpen] = useState<Open>({}), [code, setCode] = useState('')
  const [err, setErr] = useState(''), [busy, setBusy] = useState(false), [cat, setCat] = useState('Essen')
  const file = useRef<HTMLInputElement>(null)
  const go = async (e: FormEvent) => {
    e.preventDefault(); setErr(''); setBusy(true)
    try {
      if (mode === 'new') { await createStand(name.trim() || 'Mein Stand', seller.trim(), undefined, open); location.hash = 'artikel' }
      else { await joinStand(code, seller.trim()); location.hash = 'kasse' }
    } catch (x) { setErr((x as Error).message) } finally { setBusy(false) }
  }
  return (
    <div className="start">
      <Awning categories={SHOW} value={cat} onChange={setCat} />
      <motion.div className="start-card" initial={{ y: 40, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ type: 'spring', stiffness: 160, damping: 20 }}>
        <h1>Dein Stand macht auf.</h1>
        <p>Kassieren, Vorräte im Blick behalten und abends sehen, was übrig bleibt.</p>
        <Seg label="Start" value={mode} onChange={m => { setMode(m); setErr('') }} options={[['new', 'Neuer Stand'], ['join', 'Mit Code beitreten']]} />
        <form onSubmit={go}>
          {mode === 'new' ? <Field label="Name des Standes"><input value={name} onChange={e => setName(e.target.value)} placeholder="Mein Stand" maxLength={40} /></Field>
            : <Field label="Stand-Code" hint={cloud ? 'Der Schlüssel zum Stand. Er steht auf jedem Gerät des Standes unter „Stand“.' : 'Geht, sobald die Cloud eingerichtet ist.'}><input className="code" value={code} onChange={e => setCode(cleanCode(e.target.value))} placeholder="XXXXX-XXXXX" autoCapitalize="characters" autoComplete="off" /></Field>}
          <Field label="Dein Name" hint="Damit zählt, wer was verkauft hat. Warst du schon da? Nimm denselben Namen, groß oder klein ist egal."><input required value={seller} onChange={e => setSeller(e.target.value)} maxLength={30} autoComplete="given-name" /></Field>
          {mode === 'new' && <OpenDays value={open} onChange={setOpen} />}
          {err && <p className="err" role="alert">{err}</p>}
          <button className="btn main" disabled={busy || (mode === 'join' && code.length !== 11)}>{busy ? 'Moment …' : mode === 'new' ? 'Stand eröffnen' : 'Beitreten'}</button>
        </form>
        {cloud && <a className="btn start-admin" href="#zentrale"><ShieldCheck size={18} />Als Admin anmelden</a>}
        <div className="start-more">
          <button className="link" onClick={() => createStand('Beispiel-Stand', 'Demo', demo)}>Erst mit Beispieldaten ausprobieren</button>
          <button className="link" onClick={() => file.current!.click()}>Sicherung laden</button>
          <input ref={file} type="file" accept=".json,application/json" hidden onChange={async e => { const f = e.target.files?.[0]; e.target.value = ''; if (f) importBackup(await f.text()).catch(x => toast(x.message, { bad: true })) }} />
        </div>
      </motion.div>
    </div>
  )
}
