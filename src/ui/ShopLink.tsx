import { Copy, Share2 } from 'lucide-react'
import qrcode from 'qrcode-generator'
import { useMemo } from 'react'
import { toast } from './base'

/** Link für Kunden. Er öffnet nur die Bestellseite, mit dem Stand-Code hat er nichts zu tun. */
export function ShopLink({ stand, name }: { stand: string; name: string }) {
  const url = `${location.origin}${location.pathname}#bestellen/${stand}`
  const { n, d } = useMemo(() => { const q = qrcode(0, 'M'); q.addData(url); q.make(); const n = q.getModuleCount(); let d = ''; for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (q.isDark(y, x)) d += `M${x} ${y}h1v1h-1z`; return { n, d } }, [url])
  const copy = () => navigator.clipboard.writeText(url).then(() => toast('Link kopiert'), () => toast('Kopieren ist gesperrt', { bad: true }))
  return <div className="shoplink">
    <svg viewBox={`-3 -3 ${n + 6} ${n + 6}`} role="img" aria-label="QR-Code zur Bestellseite" shapeRendering="crispEdges"><rect x="-3" y="-3" width={n + 6} height={n + 6} fill="#fff" /><path d={d} fill="#000" /></svg>
    <div className="grow"><p>Kunden scannen das mit der Handykamera und bestellen selbst. Den Stand-Code sehen sie dabei nicht.</p>
      <div className="actions">{!!navigator.share && <button className="btn" onClick={() => navigator.share({ title: `${name}: bestellen`, url }).catch(() => {})}><Share2 size={18} />Teilen</button>}<button className="btn main" onClick={copy}><Copy size={18} />Link kopieren</button></div></div>
  </div>
}
