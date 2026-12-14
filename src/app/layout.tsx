import type { Metadata, Viewport } from 'next'
import type { ReactNode } from 'react'
import { Geist, Geist_Mono } from 'next/font/google'

import './globals.css'
import { SITE_DESCRIPTION, SITE_NAME, SITE_TITLE, SITE_URL, THEME } from './site'

const geistSans = Geist({ variable: '--font-geist-sans', subsets: ['latin'] })
const geistMono = Geist_Mono({ variable: '--font-geist-mono', subsets: ['latin'] })

// The Open Graph / Twitter image, icons and manifest come from the file conventions next to this
// layout (opengraph-image.tsx, twitter-image.tsx, icon.tsx, apple-icon.tsx, manifest.ts).
export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: { default: SITE_TITLE, template: `%s · ${SITE_NAME}` },
  description: SITE_DESCRIPTION,
  applicationName: SITE_NAME,
  category: 'finance',
  keywords: ['savings goal', 'expense tracker', 'first million', 'streak', 'AI', 'AWS Amplify', 'Amazon Bedrock', 'ahorro', 'metas'],
  alternates: { canonical: '/' },
  openGraph: {
    type: 'website',
    url: '/',
    siteName: SITE_NAME,
    title: SITE_TITLE,
    description: SITE_DESCRIPTION,
    locale: 'en_US',
    alternateLocale: ['es_CO'],
  },
  twitter: {
    card: 'summary_large_image',
    title: SITE_TITLE,
    description: SITE_DESCRIPTION,
  },
  appleWebApp: { capable: true, title: SITE_NAME, statusBarStyle: 'black-translucent' },
}

export const viewport: Viewport = {
  themeColor: THEME,
  colorScheme: 'dark',
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
}

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    // English on the server; the browser switches `lang` when the user picks Spanish.
    <html lang="en" className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}>
      <body className="min-h-full">
        <div className="aurora" aria-hidden />
        <div className="grain" aria-hidden />
        <div className="relative z-10 min-h-full">{children}</div>
      </body>
    </html>
  )
}
