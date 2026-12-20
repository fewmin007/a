import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter, HashRouter } from 'react-router-dom'
import './index.css'
import App from './App.tsx'
import { getStandaloneAssets } from './lib/standaloneAssets'

const baseUrl = import.meta.env.BASE_URL
const routerBasename = baseUrl.startsWith('/') && baseUrl !== '/'
  ? baseUrl.replace(/\/+$/, '')
  : undefined
const appRouter = getStandaloneAssets()
  ? <HashRouter><App /></HashRouter>
  : <BrowserRouter basename={routerBasename}><App /></BrowserRouter>

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    {appRouter}
  </StrictMode>,
)
