import { motion } from 'motion/react'
import { Plus } from 'lucide-react'
import type { Category, With } from '../lib/types'
import { Pic, useWidth } from './base'

/** Die Markise: jede Bahn ist eine Kategorie, die gewählte hängt weiter herunter. */
export function Awning({ categories, value, onChange, onAdd }: { categories: With<Category>[]; value: string; onChange: (id: string) => void; onAdd?: () => void }) {
  const [ref, w] = useWidth<HTMLDivElement>()
  const flap = w < 600 ? 80 : 104
  const n = categories.length + 1 + (onAdd ? 1 : 0)
  const fill = Math.max(0, Math.ceil(w / flap) - n)
  const Flap = (p: { id: string; name: string; children: React.ReactNode }) => (
    <motion.button className="flap" aria-pressed={value === p.id} onClick={() => onChange(p.id)} style={{ width: flap }}
      animate={{ height: value === p.id ? 112 : 92 }} whileTap={{ height: 122 }} transition={{ type: 'spring', stiffness: 380, damping: 15 }}>
      {p.children}<span>{p.name}</span>
    </motion.button>
  )
  return (
    <div className="awning" ref={ref} style={{ overflowX: fill || n * flap <= w ? 'hidden' : 'auto' }}>
      {Flap({ id: '', name: 'Alles', children: <Pic look={{ icon: 'convenience-store' }} name="" size={36} /> })}
      {categories.map(c => <FlapKey key={c.id}>{Flap({ id: c.id, name: c.name, children: <Pic look={c} name={c.name} size={36} color={c.color} /> })}</FlapKey>)}
      {onAdd && <button className="flap add" style={{ width: flap, height: 92 }} onClick={onAdd}><Plus size={26} /><span>Kategorie</span></button>}
      {Array.from({ length: fill }, (_, i) => <i key={i} className="flap" style={{ width: flap, height: 92 }} />)}
    </div>
  )
}
const FlapKey = ({ children }: { children: React.ReactNode }) => <>{children}</>
