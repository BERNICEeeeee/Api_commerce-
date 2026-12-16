import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

const apiRoutes = [
  '/auth',
  '/users',
  '/produits',
  '/panier',
  '/comments',
  '/openapi.json',
  '/docs'
];

export default defineConfig({
  plugins: [react()],
  server: {
    proxy: Object.fromEntries(
      apiRoutes.map((route) => [route, 'http://localhost:8000'])
    )
  }
});
