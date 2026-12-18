import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// /api 요청은 FastAPI 서버(8000)로 넘긴다.
// VITE_DEMO=1 로 빌드하면 백엔드 없이 도는 데모판 (GitHub Pages: /scriptboard/ 경로)
export default defineConfig({
  base: process.env.VITE_DEMO === '1' ? '/scriptboard/' : '/',
  plugins: [react()],
  server: {
    proxy: { '/api': 'http://127.0.0.1:8000' },
  },
})
