import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// Content-Security-Policy als Meta-Tag, damit sie mit der normalen Pipeline ausgerollt wird
// (Spec 2026-12-07-security-haertung, F3). Nur im Build: der Dev-Server braucht Inline-Skripte
// und WebSockets für das Neuladen. Strengere Header (frame-ancestors, HSTS) setzt nginx.
export const CSP = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline'", // React und Leaflet setzen Stilattribute
  "img-src 'self' data: blob: https://tile.openstreetmap.org", // Karten-Kacheln erst nach Einwilligung
  "font-src 'self' data:",
  "connect-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
].join('; ')

const cspPlugin = () => ({
  name: 'student-hub-csp',
  transformIndexHtml: {
    order: 'post',
    handler(html, ctx) {
      if (ctx.server) return html
      return html.replace('<meta charset="UTF-8" />', `<meta charset="UTF-8" />\n    <meta http-equiv="Content-Security-Policy" content="${CSP}" />`)
    },
  },
})

// API_TARGET erlaubt ein zweites Backend parallel (z. B. Port 4001)
const api = { '/api': process.env.API_TARGET || 'http://localhost:4000' }

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), cspPlugin()],
  server: { proxy: api },
  preview: { proxy: api },
})
