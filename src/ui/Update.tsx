import { motion } from 'motion/react'
import { RefreshCw } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import NEWS from '../news.json'
import { Modal, Pic } from './base'

// Neue Version veröffentlichen: in src/news.json oben einen Eintrag mit höherem v einfügen.
// Alle offenen Geräte zeigen dann das Update-Fenster und danach die Neuigkeiten.
// Ändert sich für Kunden nichts, bekommt der Eintrag "intern": true. Kunden sehen dann kein Update-Fenster.
export const VERSION = NEWS[0].v
const GUEST = NEWS.find(n => !n.intern)!.v
const SEEN = 'kasse-version'
const latest = (file: string) => fetch(`${file}?t=${Date.now()}`, { cache: 'no-store' }).then(r => (r.ok ? r.json() : null)).then(j => Number(j?.v) || 0, () => 0)

/** Holt die neue Version. Verkäufe und Einstellungen liegen woanders (IndexedDB) und bleiben unberührt. */
async function install() {
  const reg = await navigator.serviceWorker?.getRegistration()
  if (reg) {
    await reg.update().catch(() => {})
    const sw = reg.installing ?? reg.waiting
    if (sw) await Promise.race([
      new Promise<void>(ok => { const f = () => { if (sw.state === 'activated' || sw.state === 'redundant') ok() }; sw.addEventListener('statechange', f); f() }),
      new Promise(ok => setTimeout(ok, 25000)),
    ])
    if (sessionStorage.getItem('kasse-update')) { // letztes Mal kam trotzdem die alte Version: ohne Zwischenspeicher laden
      await reg.unregister()
      await Promise.all((await caches.keys()).map(k => caches.delete(k)))
    }
    sessionStorage.setItem('kasse-update', '1')
  }
  location.reload()
}

/** guest: Kunden auf der Bestellseite. Sie aktualisieren auch, sehen aber keine Neuigkeiten über die Kasse. */
export function Update({ guest = false }: { guest?: boolean }) {
  const [must, setMust] = useState(false), [busy, setBusy] = useState(false)
  const [news, setNews] = useState(() => {
    // Wer die Kasse vor den Neuigkeiten schon benutzt hat, kommt von Version 1.
    const old = Number(localStorage.getItem(SEEN)) || (localStorage.getItem('kasse-tour') || localStorage.getItem('kasse-zentrale') ? 1 : VERSION)
    if (old >= VERSION) localStorage.setItem(SEEN, String(VERSION))
    return NEWS.filter(n => n.v > old)
  })
  useEffect(() => {
    let newer = false
    const show = () => { if (newer && !document.querySelector('dialog[open]:not(.update)')) setMust(true) } // nicht mitten beim Kassieren
    const look = async () => { if (document.hidden || newer) return; newer = guest ? await latest('version.json') > GUEST : await latest('kasse.json') > VERSION; if (!newer) return; show() }
    look()
    const a = setInterval(look, 60000), b = setInterval(show, 1000)
    document.addEventListener('visibilitychange', look)
    return () => { clearInterval(a); clearInterval(b); document.removeEventListener('visibilitychange', look) }
  }, [])
  const read = () => { localStorage.setItem(SEEN, String(VERSION)); sessionStorage.removeItem('kasse-update'); setNews([]) }
  if (must) return <Gate guest={guest} busy={busy} onGo={() => { setBusy(true); install().catch(() => location.reload()) }} />
  if (guest) return null
  return <Modal open={news.length > 0} onClose={read} title="Das ist neu">
    <ul className="rows news">{news.flatMap(n => n.items).map((x, i) => <motion.li key={x.title} initial={{ opacity: 0, x: -14 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.12 + i * 0.07 }}><Pic look={{ icon: x.icon }} name="" size={44} /><div className="grow"><b>{x.title}</b><small>{x.text}</small></div></motion.li>)}</ul>
    <button className="btn main big" onClick={read}>Alles klar</button>
  </Modal>
}

/** Lässt sich nicht schließen: weiter geht es erst mit der neuen Version. */
function Gate({ busy, guest, onGo }: { busy: boolean; guest: boolean; onGo: () => void }) {
  const ref = useRef<HTMLDialogElement>(null)
  const open = () => { const d = ref.current; if (d && !d.open) d.showModal() }
  useEffect(open, [])
  return <dialog ref={ref} className="scrim update" aria-labelledby="update-title" onCancel={e => e.preventDefault()} onClose={open}>
    <motion.div className="sheet" initial={{ y: 60, scale: 0.95 }} animate={{ y: 0, scale: 1 }} transition={{ type: 'spring', stiffness: 300, damping: 26 }}>
      <div className="sheet-body empty"><motion.div animate={{ y: [0, -10, 0] }} transition={{ repeat: Infinity, duration: 1.8, ease: 'easeInOut' }}><Pic look={{ icon: 'wrapped-gift' }} name="" size={84} /></motion.div>
        <h2 id="update-title">Es gibt eine neue Version</h2><p>{guest ? 'Bitte einmal aktualisieren, dann geht es weiter. Deine Bestellungen bleiben erhalten.' : 'Bitte aktualisiere die Kasse, dann geht es weiter. Deine Verkäufe und dein Bon bleiben erhalten.'}</p>
        <button autoFocus className="btn main big" disabled={busy} onClick={onGo}><RefreshCw size={20} className={busy ? 'spin' : ''} />{busy ? 'Wird aktualisiert …' : 'Jetzt aktualisieren'}</button></div>
    </motion.div>
  </dialog>
}
