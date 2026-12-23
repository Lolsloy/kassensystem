const ABC = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789' // 32 Zeichen ohne I, O, 0, 1
export function newCode() {
  const c = Array.from(crypto.getRandomValues(new Uint8Array(10)), b => ABC[b % 32]).join('')
  return c.slice(0, 5) + '-' + c.slice(5)
}
/** Stand-Code: 2 Blöcke, Admin-Key: 3 Blöcke. */
export const cleanCode = (s: string) => (s.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 15).match(/.{1,5}/g) ?? []).join('-')
