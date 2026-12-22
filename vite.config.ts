import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  // GitHub Pages serves the site from https://<user>.github.io/Plan2Config/
  base: '/Plan2Config/',
  plugins: [react()],
  test: {
    include: ['tests/**/*.test.ts'],
  },
});
