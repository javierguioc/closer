// /privacy — what Closer keeps and who sees it. Google links to it from its sign-in page, so it is
// server-rendered: English by default, Spanish with ?lang=es.
import type { Metadata } from 'next'
import Link from 'next/link'

import { REPO_URL, SITE_NAME } from '../site'
import { CONTACT, PRIVACY, type PrivacyLang } from './content'

type Props = { searchParams: Promise<{ lang?: string }> }

const focus = 'outline-none focus-visible:ring-2 focus-visible:ring-brand-2 focus-visible:ring-offset-2 focus-visible:ring-offset-bg'
const pick = async (searchParams: Props['searchParams']): Promise<PrivacyLang> => ((await searchParams).lang === 'es' ? 'es' : 'en')

export async function generateMetadata({ searchParams }: Props): Promise<Metadata> {
  const c = PRIVACY[await pick(searchParams)]
  return {
    title: c.title,
    description: c.description,
    alternates: { canonical: '/privacy', languages: { en: '/privacy', es: '/privacy?lang=es' } },
    openGraph: { title: `${c.title} · ${SITE_NAME}`, description: c.description, url: '/privacy' },
  }
}

export default async function PrivacyPage({ searchParams }: Props) {
  const lang = await pick(searchParams)
  const c = PRIVACY[lang]
  const other = lang === 'es' ? 'en' : 'es'
  return (
    <div lang={lang}>
      <header className="mx-auto flex max-w-3xl items-center justify-between gap-4 px-5 pt-6 text-sm">
        <Link href={lang === 'es' ? '/?lang=es' : '/'} className={`inline-flex min-h-10 items-center rounded-md text-muted hover:text-ink ${focus}`}>
          ← {c.back}
        </Link>
        <a href={other === 'es' ? '/privacy?lang=es' : '/privacy'} hrefLang={other} className={`inline-flex min-h-10 items-center rounded-full border border-fill/15 px-4 text-xs text-muted hover:text-ink ${focus}`}>
          {c.switchTo}
        </a>
      </header>
      <main id="main" className="mx-auto max-w-3xl px-5 pb-16 pt-12">
        <h1 className="text-4xl font-black tracking-tight md:text-5xl">{c.title}</h1>
        <p className="mt-2 text-xs text-muted">{c.updated}</p>
        <p className="mt-5 text-lg leading-relaxed">{c.lead}</p>
        {c.parts.map((part) => (
          <section key={part.id} aria-labelledby={part.id} className="mt-10">
            <h2 id={part.id} className="text-xl font-bold">
              {part.title}
            </h2>
            <ul className="mt-3 list-disc space-y-2 pl-5 leading-relaxed text-muted marker:text-brand-2">
              {part.items.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          </section>
        ))}
        <section aria-labelledby="contact" className="glass mt-10 rounded-3xl p-6">
          <h2 id="contact" className="text-xl font-bold">
            {c.contactTitle}
          </h2>
          <p className="mt-2 leading-relaxed text-muted">{c.contact}</p>
          <a href={`mailto:${CONTACT}`} className={`mt-2 inline-flex min-h-10 items-center break-all rounded-md font-semibold underline underline-offset-2 ${focus}`}>
            {CONTACT}
          </a>
        </section>
        <p className="mt-6 text-sm">
          <a href={`${REPO_URL}/blob/main/SECURITY.md`} rel="noopener" className={`inline-flex min-h-10 items-center rounded-md text-muted underline underline-offset-2 hover:text-ink ${focus}`}>
            {c.code}
          </a>
        </p>
      </main>
    </div>
  )
}
