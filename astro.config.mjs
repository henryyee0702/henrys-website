import { defineConfig } from 'astro/config';
import react from '@astrojs/react';
import sitemap from '@astrojs/sitemap';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

// https://astro.build/config
export default defineConfig({
  site: process.env.SITE_URL || 'https://pinhantseng.com',
  devToolbar: { enabled: false },
  integrations: [
    // Static pages are written as a whole. Avoid splitting CJK characters
    // between React's streamed chunks when rendering island markup.
    react({ experimentalDisableStreaming: true }),
    sitemap({
      filter: (page) =>
        !['/series/fulbright-diary/', '/series/gre-log/', '/series/behind-the-work/'].some(
          (p) => page.endsWith(p),
        ),
    }),
  ],
  vite: {
    resolve: {
      alias: {
        '@': path.resolve(__dirname, './src'),
      },
    },
  },
});
