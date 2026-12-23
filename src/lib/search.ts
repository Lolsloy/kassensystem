import { matches } from './format'
import { fold } from './name'

/** Was gleich klingt, wird gleich geschrieben: Kola = Cola, Fanta = Phanta, Döner = Doener, Pizza = Piza. */
const sound = (s: string) => fold(s).replace(/ı/g, 'i').replace(/ph/g, 'f').replace(/([tg])h/g, '$1').replace(/dt\b/g, 't').replace(/([aou])e/g, '$1').replace(/ie|y/g, 'i').replace(/ck|[cq]/g, 'k').replace(/v/g, 'f').replace(/(.)\1+/g, '$1')
/** So viele Tippfehler sind bei dieser Wortlänge erlaubt. Bei kurzen Wörtern muss auch der erste Buchstabe stimmen, sonst passt fast alles. */
const allowed = (n: number) => (n < 3 ? 0 : n < 6 ? 1 : n < 9 ? 2 : 3)

/** Wie viele Tippfehler (falsch, fehlt, zu viel, vertauscht) zwischen q und dem Anfang von w liegen. */
function typos(q: string, w: string) {
  let older: number[] = [], prev = Array.from({ length: w.length + 1 }, (_, j) => j)
  for (let i = 1; i <= q.length; i++) {
    const row = [i]
    for (let j = 1; j <= w.length; j++) {
      row[j] = Math.min(prev[j] + 1, row[j - 1] + 1, prev[j - 1] + (q[i - 1] === w[j - 1] ? 0 : 1))
      if (i > 1 && j > 1 && q[i - 1] === w[j - 2] && q[i - 2] === w[j - 1]) row[j] = Math.min(row[j], older[j - 2] + 1)
    }
    older = prev; prev = row
  }
  return Math.min(...prev)
}
/** Zahl der Tippfehler im ganzen Suchtext, oder null, wenn es nicht passt. */
function distance(text: string, q: string) {
  const words = sound(text).split(/[^\p{L}\p{N}]+/u).filter(Boolean), asked = sound(q).split(/[^\p{L}\p{N}]+/u).filter(Boolean)
  if (!asked.length) return null
  const one = (a: string, list: string[]) => { const d = Math.min(...list.map(w => (w.includes(a) ? 0 : a.length < 5 && a[0] !== w[0] ? 9 : typos(a, w)))); return d <= allowed(a.length) ? d : null }
  let sum = 0
  for (const a of asked) { const d = one(a, words); if (d === null) return one(asked.join(''), [words.join('')]); sum += d } // „Eis Tee“ findet auch „Eistee“
  return sum
}
/** Sucht ohne Rücksicht auf Groß/klein, Umlaute und kleine Tippfehler. Gibt es genaue Treffer, kommen nur die, sonst die ähnlichsten zuerst. */
export function search<T>(list: T[], q: string, text: (x: T) => string): T[] {
  if (!q.trim()) return list
  const exact = list.filter(x => matches(text(x), q))
  if (exact.length || fold(q).length < 2) return exact
  return list.map(x => ({ x, d: distance(text(x), q) })).filter((r): r is { x: T; d: number } => r.d !== null).sort((a, b) => a.d - b.d).map(r => r.x)
}
