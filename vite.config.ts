import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { defineConfig } from 'vite';

// https://vite.dev/config/
export default defineConfig({
  server: {
    host: '0.0.0.0',
    port: 3000,
    hmr: false,
    allowedHosts: ['uajy.exxo.top', 'localhost', '127.0.0.1'],
  },
  preview: {
    host: '0.0.0.0',
    port: 5173,
    allowedHosts: ['uajy.exxo.top', 'localhost', '127.0.0.1'],
  },
  plugins: [react(), tailwindcss()],
});
