import { App } from '@/components/app'
import { isoDay } from '@/lib/dates'

import { SITE_DESCRIPTION, SITE_NAME, SITE_URL } from './site'

// Structured data for search engines and AI crawlers: what Closer is, that it is free and open.
const jsonLd = {
  '@context': 'https://schema.org',
  '@type': 'SoftwareApplication',
  name: SITE_NAME,
  description: SITE_DESCRIPTION,
  url: SITE_URL,
  applicationCategory: 'FinanceApplication',
  operatingSystem: 'Web',
  inLanguage: ['en', 'es'],
  license: 'https://opensource.org/licenses/MIT',
  isAccessibleForFree: true,
  offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' },
  featureList: [
    'One North Star savings goal with a progress ring',
    'Log spending in plain words (English and Spanish) or with a receipt photo, read by Amazon Bedrock',
    'Daily streak and daily allowance',
    'Machine-learning arrival forecast with a confidence band',
    'Shortcut simulator: spend less per day, see how much earlier you arrive',
    'Closer AI: a money agent that answers from your own numbers and proposes actions you confirm',
    'Accounts, transfers and net worth (bank, savings, cash, investments, crypto, cards, loans)',
    'Charts: spending by month and category, income vs. spending, net worth over time, projection to the goal',
    'Daily reminder at the hour you pick, only on the days you have not logged',
    'Works without a connection: what you log waits on your device and is saved when it is back',
    'Give-back pledge at every 10% milestone',
  ],
  screenshot: `${SITE_URL}/opengraph-image`,
}

export default function Page() {
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, '\\u003c') }} />
      {/* The day this page was rendered: the browser starts from it, so both draw the same figures. */}
      <App builtOn={isoDay(new Date())} />
    </>
  )
}
