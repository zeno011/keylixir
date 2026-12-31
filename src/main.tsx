import { createRoot } from 'react-dom/client'
import { App } from './App'
import { Crash } from './Crash'
import { followCalm } from './liquid'
import './styles.css'
import { followTheme } from './ui/theme'

followCalm()
followTheme()
createRoot(document.getElementById('root')!).render(<Crash><App /></Crash>)
