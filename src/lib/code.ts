const ABC = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789' // 32 Zeichen ohne I, O, 0, 1
export function newCode() {
  const c = Array.from(crypto.getRandomValues(new Uint8Array(10)), b => ABC[b % 32]).join('')
  return c.slice(0, 5) + '-' + c.slice(5)
}
export const cleanCode = (s: string) => {
  const c = s.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 10)
  return c.length > 5 ? c.slice(0, 5) + '-' + c.slice(5) : c
}
