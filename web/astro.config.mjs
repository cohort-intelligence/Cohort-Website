import { defineConfig } from 'astro/config'
import react from '@astrojs/react'

// The first deployment is a GitHub Pages project site served from a sub-path.
// Moving to a custom domain only needs SITE_URL and BASE_PATH to change.
// A custom domain has an empty base path, so empty values fall back as well.
const site = process.env.SITE_URL || 'http://localhost:4321'
const base = process.env.BASE_PATH || '/'

export default defineConfig({
  site,
  base,
  trailingSlash: 'always',
  integrations: [react()],
  i18n: {
    defaultLocale: 'en',
    locales: ['en', 'zh'],
    routing: { prefixDefaultLocale: false },
  },
})
