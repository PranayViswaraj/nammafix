import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// VITE_BASE is "/nammafix/" for GitHub Pages project sites, "/" elsewhere.
export default defineConfig({
  base: process.env.VITE_BASE ?? '/',
  plugins: [react()],
})
