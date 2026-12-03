import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// BASE_PATH is set by the GitHub Pages workflow (the site is served from
// /calgary-seniors/). Local dev and other hosts keep the site at the root.
// Two pages: the public directory (index.html) and the admin prototype
// (admin.html), each with its own JavaScript bundle.
export default defineConfig({
  base: process.env.BASE_PATH || '/',
  plugins: [react()],
  build: {
    rollupOptions: {
      input: {
        main: 'index.html',
        admin: 'admin.html',
      },
    },
  },
})
