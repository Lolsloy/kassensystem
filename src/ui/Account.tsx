import { motion } from 'motion/react'
import type { Shop } from '../lib/cloud'
import { money } from '../lib/format'
import { summary, type Entry } from '../lib/history'
import { Count, Empty, Pic } from './base'
import { Facts, History } from './History'

/** „Mein Konto“ auf der Kundenseite. */
export function Account({ shop, balance, list }: { shop: Shop; balance: number; list: Entry[] | null }) {
  const top = list ? summary(list).top.slice(0, 3) : [], most = top[0]?.[1] ?? 1
  return <>
    <motion.section className={'debt-hero mybalance' + (balance > 0 ? ' owe' : '')} initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }}>
      <div className={balance < 0 ? 'credit' : ''}><span>{balance > 0 ? 'Deine Schulden' : balance < 0 ? 'Dein Guthaben' : 'Dein Konto'}</span><strong><Count value={Math.abs(balance)} format={money} /></strong>
        <p>{balance > 0 ? `Bezahlen kannst du direkt bei ${shop.name}.` : balance < 0 ? 'Das wird bei deiner nächsten Bestellung abgezogen.' : 'Alles bezahlt, du schuldest nichts.'}</p></div>
      <motion.div animate={{ y: [0, -8, 0] }} transition={{ repeat: Infinity, duration: 2.4, ease: 'easeInOut' }}><Pic look={{ icon: balance > 0 ? 'money-with-wings' : balance < 0 ? 'wrapped-gift' : 'party-popper' }} name="" size={72} /></motion.div>
    </motion.section>
    {!list ? <p className="muted">Lade deinen Verlauf …</p> : !list.length ? <Empty icon="shopping-bags" title="Noch nichts bestellt"><p>Nach deiner ersten Bestellung siehst du hier alles auf einen Blick.</p></Empty> : <>
      <Facts list={list} />
      {top.length > 0 && <section className="card"><h2>Das nimmst du am liebsten</h2><ol className="top">{top.map(([n, q], i) => { const it = shop.items.find(x => x.name === n)
        return <li key={n}><Pic look={it} name={n} size={42} /><div className="grow"><div className="top-text"><b>{n}</b><span>{q}×</span></div><i className="meter credit"><motion.u initial={{ width: 0 }} animate={{ width: q / most * 100 + '%' }} transition={{ delay: i * 0.08, duration: 0.6 }} /></i></div></li> })}</ol></section>}
      <section className="card"><h2>Dein Verlauf</h2><History list={list} balance={balance} /></section></>}
  </>
}
