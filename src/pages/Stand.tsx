import { Copy, Download, Building2, Compass, KeyRound, LogOut } from 'lucide-react'
import { useState } from 'react'
import { cleanCode } from '../lib/code'
import { centsToInput, parseMoney } from '../lib/format'
import { changeCode, cloud, enterNewCode, exportBackup, leave, patch, setMeta, useKasse } from '../lib/store'
import { closeHq, useHq } from '../lib/hq'
import { sellerName } from '../lib/name'
import { applyTheme, getTheme, type Theme } from '../lib/theme'
import { setCart } from '../lib/cart'
import { Field, Modal, Seg, toast } from '../ui/base'
import { OpenDays } from '../ui/OpenDays'
import { startTour } from '../ui/Tour'

export function Stand() {
  const { model: m, meta, sync, pending } = useKasse(), hq = useHq()
  const s = m.settings, id = meta!.standId, set = (c: Partial<typeof s>) => patch('settings', id, c)
  const [name, setName] = useState(s.name), [goal, setGoal] = useState(s.goal ? centsToInput(s.goal) : ''), [limit, setLimit] = useState(centsToInput(s.limit)), [seller, setSeller] = useState(meta!.seller)
  const [theme, setTheme] = useState<Theme>(getTheme), [ask, setAsk] = useState<'leave' | 'code' | null>(null), [code, setCode] = useState('')
  const only = meta!.demo ? false : !meta!.registered || pending > 0
  const save = () => {
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([exportBackup()], { type: 'application/json' }))
    a.download = `kasse-sicherung-${new Date().toISOString().slice(0, 10)}.json`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000)
  }
  return (
    <div className="page narrow">
      <h1>Dein Stand</h1>
      <section className="card">
        <Field label="Name des Standes"><input value={name} maxLength={40} onChange={e => setName(e.target.value)} onBlur={() => (name.trim() && name.trim() !== s.name ? set({ name: name.trim() }) : setName(s.name))} /></Field>
        <div className="pair">
          <Field label="Tagesziel (Umsatz)" hint="Leer lassen, wenn du keins willst."><input inputMode="decimal" value={goal} placeholder="300,00" onChange={e => setGoal(e.target.value)} onBlur={() => { const c = Math.max(0, parseMoney(goal) ?? 0); if (c !== s.goal) set({ goal: c }); setGoal(c ? centsToInput(c) : '') }} /></Field>
          <Field label="Währung"><select value={s.currency} onChange={e => set({ currency: e.target.value as 'EUR' })}><option value="EUR">Euro</option><option value="CHF">Franken</option></select></Field>
        </div>
        <Field label="Einkauf planen für" hint="So viele Verkaufstage soll der Vorrat reichen."><select value={Math.min(5, s.horizon)} onChange={e => set({ horizon: +e.target.value })}>{[1, 2, 3, 4, 5].map(n => <option key={n} value={n}>{n} {n === 1 ? 'Verkaufstag' : 'Verkaufstage'}</option>)}</select></Field>
        <Field label="Schulden markieren ab" hint="Wer so viel oder mehr schuldet, wird rot markiert. Gesperrt wird niemand."><input inputMode="decimal" value={limit} onChange={e => setLimit(e.target.value)} onBlur={() => { const c = parseMoney(limit), v = c === null || c < 0 ? s.limit : c; if (v !== s.limit) set({ limit: v }); setLimit(centsToInput(v)) }} /></Field>
        <OpenDays value={{ from: s.from, until: s.until }} onChange={set} />
        <label className="check"><input type="checkbox" checked={s.change !== false} onChange={e => set({ change: e.target.checked })} /><span>Rückgeld beim Kassieren ausrechnen</span></label>
      </section>
      {!meta!.demo && <section className="card"><h2>Stand-Code</h2>
        {cloud ? <>
          <p>Der Code ist der Schlüssel zu diesem Stand. Damit kommst du auf jedem Gerät wieder hinein, und deine Helfer auch. Wer ihn hat, sieht und ändert alles, also gib ihn nur Leuten, denen du vertraust.</p>
          <div className="codebox"><strong>{meta!.code}</strong><button className="btn" onClick={() => navigator.clipboard.writeText(meta!.code).then(() => toast('Code kopiert'), () => toast('Kopieren ist gesperrt', { bad: true }))}><Copy size={18} />Kopieren</button></div>
          {sync === 'locked' ? <form className="inline" onSubmit={e => { e.preventDefault(); enterNewCode(code).then(() => { setCode(''); toast('Wieder verbunden') }, x => toast(x.message, { bad: true })) }}><input className="code" value={code} onChange={e => setCode(cleanCode(e.target.value))} placeholder="Neuer Code" aria-label="Neuer Code" /><button className="btn main" disabled={code.length !== 11}>Verbinden</button></form>
            : <button className="btn quiet" onClick={() => setAsk('code')}><KeyRound size={18} />Neuen Code machen</button>}
        </> : <p>Im Moment speichert die Kasse nur auf diesem Gerät. Sobald die Cloud eingerichtet ist, steht hier der Code für deine Helfer, und alles bisher Eingetragene wird hochgeladen.</p>}
      </section>}
      {hq.code && <section className="card"><h2>Admin</h2><p>Du bist auf diesem Gerät mit dem Admin-Key angemeldet. Andere Geräte sehen das hier nicht. Gibst du dieses Gerät einem Verkäufer, melde dich vorher ab.</p><div className="actions"><button className="btn" onClick={() => { closeHq(); toast('Als Admin abgemeldet') }}><LogOut size={18} />Als Admin abmelden</button><a className="btn main" href="#zentrale"><Building2 size={18} />Zentrale öffnen</a></div></section>}
      <section className="card"><h2>Dieses Gerät</h2>
        <Field label="Dein Name" hint="Zeigt in der Statistik, wer was verkauft hat. Groß oder klein ist egal."><input value={seller} maxLength={30} onChange={e => setSeller(e.target.value)} onBlur={() => { const n = sellerName(m, seller); setSeller(n); setMeta({ seller: n }) }} /></Field>
        <div className="field"><span>Aussehen</span><Seg label="Aussehen" value={theme} onChange={t => { setTheme(t); applyTheme(t) }} options={[['auto', 'Wie das Gerät'], ['light', 'Hell'], ['dark', 'Dunkel']]} /></div>
        <div className="actions"><button className="btn" onClick={startTour}><Compass size={18} />Tour starten</button><button className="btn" onClick={save}><Download size={18} />Sicherung speichern</button><button className="btn danger" onClick={() => setAsk('leave')}><LogOut size={18} />{meta!.demo ? 'Beispiel beenden' : 'Stand verlassen'}</button></div>
      </section>
      <Modal open={ask === 'leave'} onClose={() => setAsk(null)} title={meta!.demo ? 'Beispiel beenden?' : 'Stand verlassen?'}>
        <p>{meta!.demo ? 'Die erfundenen Daten werden gelöscht. Danach kannst du deinen eigenen Stand eröffnen.' : only ? 'Auf diesem Gerät liegen Daten, die nirgendwo sonst gespeichert sind. Sie werden endgültig gelöscht. Speichere vorher eine Sicherung.' : 'Die Daten bleiben in der Cloud. Mit dem Stand-Code kommst du wieder hinein, also schreib ihn dir auf.'}</p>
        {!meta!.demo && !only && <div className="codebox"><strong>{meta!.code}</strong></div>}
        <div className="actions">{only && <button className="btn main" onClick={save}><Download size={18} />Sicherung speichern</button>}<button className={'btn ' + (meta!.demo ? 'main' : 'danger')} onClick={() => { setCart([]); location.hash = ''; leave() }}>{meta!.demo ? 'Beispiel beenden' : only ? 'Löschen und verlassen' : 'Verlassen'}</button></div>
      </Modal>
      <Modal open={ask === 'code'} onClose={() => setAsk(null)} title="Neuen Code machen?">
        <p>Der alte Code gilt dann nicht mehr. Alle anderen Geräte brauchen den neuen, bevor sie wieder abgleichen.</p>
        <button className="btn main" onClick={() => changeCode().then(() => { setAsk(null); toast('Neuer Code ist aktiv') }, x => toast(x.message, { bad: true }))}>Neuen Code machen</button>
      </Modal>
    </div>
  )
}
