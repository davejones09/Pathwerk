import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { App } from './App'
import { TestWindow } from './screens/TestWindow'
import { initI18n } from './i18n'
import { useSettings } from './store/settings'
import '@pathwerk/player/fonts'
import './styles/tokens.css'
import './styles/app.css'

const { language, theme } = useSettings.getState()
document.documentElement.dataset['theme'] = theme
initI18n(language)

const root = document.getElementById('root')
if (!root) throw new Error('Element #root fehlt in index.html')

createRoot(root).render(
  <StrictMode>{window.location.hash === '#test' ? <TestWindow /> : <App />}</StrictMode>,
)
