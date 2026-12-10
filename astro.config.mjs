import { defineConfig } from 'astro/config'
import sitemap from '@astrojs/sitemap'

// The archive lives at /posts/post/<id>, which is exactly the `path` stored on
// each site.standard.document record. Keeping the record path as the canonical
// URL means the AT-URI and the web page stay in sync, so no rewriting is needed.
export default defineConfig({
  site: 'https://helveti.ca',
  trailingSlash: 'never',
  build: {
    format: 'file',
  },
  compressHTML: true,
  integrations: [
    sitemap({
      filter: (page) => !page.includes('/404'),
    }),
  ],
})
