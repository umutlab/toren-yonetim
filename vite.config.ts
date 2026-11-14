import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

// Geliştirmede arayüz Vite'tan (5173), API/WS/medya sunucudan (5050) gelir.
export default defineConfig({
  plugins: [react(), tailwindcss()],
  build: { outDir: 'dist/web', emptyOutDir: true },
  server: {
    host: true,
    proxy: {
      // xfwd: sunucu telefonun gerçek adresini görsün (PIN koruması geliştirmede de çalışsın)
      '/api': { target: 'http://localhost:5050', xfwd: true },
      '/media': { target: 'http://localhost:5050', xfwd: true },
      '/ws': { target: 'ws://localhost:5050', ws: true, xfwd: true },
    },
  },
  test: { include: ['tests/**/*.test.ts'], environment: 'node' },
} as any);
