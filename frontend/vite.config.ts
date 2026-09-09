import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  server: {
    proxy: {
      // 백엔드와 같은 오리진(localhost:5173)으로 보이게 프록시.
      // 그래야 refreshToken 쿠키(SameSite=Strict)가 개발 환경에서도
      // 크로스 오리진 이슈 없이 그대로 동작한다 (배포 시 nginx가 하는 역할과 동일).
      '/api': {
        target: 'http://localhost:8080',
        changeOrigin: true,
      },
    },
  },
  test: {
    environment: 'jsdom',
    setupFiles: ['./src/test/setup.ts'],
    include: ['src/**/*.test.{ts,tsx}'],
  },
})
