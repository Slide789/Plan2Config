import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

/** The page may only load its own files and must not contact any server. */
const CONTENT_SECURITY_POLICY = [
  "default-src 'none'",
  "script-src 'self'",
  "style-src 'self'",
  "font-src 'self'",
  "img-src 'self' data:",
  "connect-src 'none'",
  "base-uri 'none'",
  "form-action 'none'",
].join('; ');

export default defineConfig({
  // GitHub Pages serves the site from https://<user>.github.io/Plan2Config/
  base: '/Plan2Config/',
  build: { assetsInlineLimit: 0 }, // inlined fonts would need a weaker policy
  plugins: [
    react(),
    {
      // Only in the build: the development server needs inline scripts and a WebSocket.
      name: 'content-security-policy',
      apply: 'build',
      transformIndexHtml: () => [
        {
          tag: 'meta',
          attrs: { 'http-equiv': 'Content-Security-Policy', content: CONTENT_SECURITY_POLICY },
          injectTo: 'head-prepend',
        },
      ],
    },
  ],
  test: {
    include: ['tests/**/*.test.ts'],
  },
});
