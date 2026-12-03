import react from '@vitejs/plugin-react'
import path from 'path'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      "@": path.resolve(import.meta.dirname, "./src"),
    },
  },
  // Opt-in local preview proxy; production API configuration is unchanged.
  ...(process.env.EDUTRACK_PREVIEW_API_TARGET ? {
    server: {
      proxy: { '/api': { target: process.env.EDUTRACK_PREVIEW_API_TARGET, changeOrigin: false } },
    },
  } : {}),
})
