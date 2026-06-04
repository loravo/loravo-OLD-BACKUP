import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)

// Drop the inline boot-cover (defined in index.html) once React has painted
// its first frame — LoravoIntro is then mounted and continues to obscure
// the home content with its own #05060a overlay (z-index 100).
requestAnimationFrame(() => {
  document.body.classList.remove('booting')
})
