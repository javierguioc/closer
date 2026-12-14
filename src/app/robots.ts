import type { MetadataRoute } from 'next'

import { SITE_URL } from './site'

// Everyone may crawl everything, AI crawlers included (see /llms.txt for a plain-text summary).
export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: '*', allow: '/' },
    sitemap: `${SITE_URL}/sitemap.xml`,
    host: SITE_URL,
  }
}
