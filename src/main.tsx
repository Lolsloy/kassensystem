import '@fontsource-variable/bricolage-grotesque'
import '@fontsource-variable/onest'
import '@fontsource-variable/spline-sans-mono'
import './styles.css'
import { createRoot } from 'react-dom/client'
import { App } from './App'
import { applyTheme } from './lib/theme'
import { boot, startSync } from './lib/store'

applyTheme()
startSync()
createRoot(document.getElementById('root')!).render(<App />)
boot().catch(() => { document.body.textContent = 'Der Speicher dieses Browsers ist gesperrt. Bitte nicht im privaten Modus öffnen.' })
