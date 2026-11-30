import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

// https://vite.dev/config/
export default defineConfig(({ command }) => ({
  plugins: [react(), tailwindcss()],
  // The app has two addresses: the root of its own deployment (docs/DEPLOY_VERCEL.md), and
  // /form-first/, where the kiosk that hands a form over to it mounts it
  // (apps/staff-app/vite-plugin-form-first.ts). A build's asset paths are relative, so one build
  // works at both; the dev server is given the mounted prefix, which is the one it has here.
  base: command === 'serve' ? '/form-first/' : './',
  // Bind the dev and preview servers to every interface and accept the sandbox preview host, the
  // same as apps/landing. Build output and the app itself are exactly the reference's.
  server: {
    host: '0.0.0.0',
    allowedHosts: true,
  },
  preview: {
    host: '0.0.0.0',
    allowedHosts: true,
  },
}))
