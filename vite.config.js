import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Addresses inside the page are relative, so the same build works at /sundial-chess/ on the site and at / in the tests.
export default defineConfig({
  base: './',
  plugins: [react()],
  build: { target: 'es2022', chunkSizeWarningLimit: 900 },
  worker: { format: 'es' },
});
