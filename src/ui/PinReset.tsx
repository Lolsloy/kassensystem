import { KeyRound } from 'lucide-react'
import { useState } from 'react'
import { cloud, explain } from '../lib/store'
import { toast } from './base'

/** Kunde hat seinen 4-stelligen Code vergessen. code ist der Stand-Code. */
export function PinReset({ code, person, name }: { code: string; person: string; name: string }) {
  const [ask, setAsk] = useState(false), [busy, setBusy] = useState(false)
  const go = async () => {
    setBusy(true)
    try { toast(await cloud!.pinReset(code, person) ? `Code gelöscht. ${name} sucht sich beim Anmelden einen neuen aus.` : `${name} hat noch keinen Code.`); setAsk(false) }
    catch (e) { toast(explain(e), { bad: true }) }
    setBusy(false)
  }
  if (!cloud) return null
  return ask ? <div className="askbox"><p>Bestell-Code von {name} löschen? Beim nächsten Anmelden sucht sich {name} einen neuen aus.</p><div className="actions"><button className="btn" onClick={() => setAsk(false)}>Abbrechen</button><button className="btn main" disabled={busy} onClick={go}>Code löschen</button></div></div>
    : <div className="actions"><button className="btn quiet" onClick={() => setAsk(true)}><KeyRound size={16} />Bestell-Code zurücksetzen</button></div>
}
