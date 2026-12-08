/**
 * Konfigurasi bundler Vite untuk aplikasi frontend React StrukturScan.
 * Referensi: https://vite.dev/config/
 */
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

export default defineConfig({
  // Mengaktifkan plugin React (JSX transform & Fast Refresh saat development)
  plugins: [react()],
})
