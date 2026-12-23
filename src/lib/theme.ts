export type Theme = 'auto' | 'light' | 'dark'
const dark = matchMedia('(prefers-color-scheme: dark)')
export const getTheme = () => (localStorage.getItem('kasse-theme') ?? 'auto') as Theme
export function applyTheme(t: Theme = getTheme()) {
  localStorage.setItem('kasse-theme', t)
  document.documentElement.dataset.theme = t === 'auto' ? (dark.matches ? 'dark' : 'light') : t
}
dark.addEventListener('change', () => applyTheme())
