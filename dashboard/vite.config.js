import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Dev server proxies REST calls to the Node backend so the dashboard can use
// relative URLs. WebSocket connects directly to the server URL (see src/socket.js).
export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: {
      '/api': 'http://localhost:4000',
      '/health': 'http://localhost:4000',
    },
  },
});
