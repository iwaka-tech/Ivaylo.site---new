import { cloudflare } from '@cloudflare/vite-plugin';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import { defineConfig } from 'vite';
import { SITE_NAME, SITE_URL, TAB_NAME } from './site.config';

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    cloudflare(),
    {
      name: 'site-config-in-html',
      transformIndexHtml: (html) => html.replaceAll('%SITE_NAME%', SITE_NAME).replaceAll('%TAB_NAME%', TAB_NAME).replaceAll('%SITE_URL%', SITE_URL),
    },
  ],
  resolve: {
    alias: { '@': path.resolve(__dirname, '.') },
  },
});
