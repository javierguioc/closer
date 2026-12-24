// /architecture — how Closer is built, for builders, judges and AI crawlers. Server-rendered, so
// every word is in the first HTML; English by default, Spanish with ?lang=es.
import type { Metadata } from 'next'
import Link from 'next/link'

import { REPO_URL, SITE_NAME, SITE_URL } from '../site'
import { ARCH, type ArchLang } from './content'
import { ArchitectureDiagram } from './diagram'

type Props = { searchParams: Promise<{ lang?: string }> }

const focus = 'outline-none focus-visible:ring-2 focus-visible:ring-brand-2 focus-visible:ring-offset-2 focus-visible:ring-offset-bg'

async function pick(searchParams: Props['searchParams']): Promise<ArchLang> {
  const { lang } = await searchParams
  return lang === 'es' ? 'es' : 'en'
}

export async function generateMetadata({ searchParams }: Props): Promise<Metadata> {
  const c = ARCH[await pick(searchParams)]
  return {
    title: c.title,
    description: c.description,
    alternates: { canonical: '/architecture', languages: { en: '/architecture', es: '/architecture?lang=es' } },
    openGraph: { title: `${c.title} · ${SITE_NAME}`, description: c.description, url: '/architecture' },
  }
}

export default async function ArchitecturePage({ searchParams }: Props) {
  const lang = await pick(searchParams)
  const c = ARCH[lang]
  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'TechArticle',
    headline: c.headline,
    description: c.description,
    inLanguage: lang,
    url: `${SITE_URL}/architecture${lang === 'es' ? '?lang=es' : ''}`,
    about: { '@type': 'SoftwareApplication', name: SITE_NAME, url: SITE_URL, codeRepository: REPO_URL },
    mentions: c.services.map((s) => ({ '@type': 'Thing', name: s.name, description: s.role })),
    proficiencyLevel: 'Expert',
  }
  const h2 = 'text-2xl font-black tracking-tight md:text-3xl'

  return (
    <div lang={lang}>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, '\\u003c') }} />
      <header className="mx-auto flex max-w-5xl items-center justify-between gap-4 px-5 pt-6">
        <Link href="/" className={`flex items-center gap-2 rounded-xl text-lg font-bold tracking-tight ${focus}`}>
          <span className="grid h-8 w-8 place-items-center rounded-xl btn-glow text-sm text-white" aria-hidden>
            C
          </span>
          Closer
        </Link>
        <nav aria-label={c.title} className="flex items-center gap-4 text-sm text-muted">
          <Link href="/" className={`rounded-md hover:text-ink ${focus}`}>
            {c.back}
          </Link>
          <a
            href={lang === 'es' ? '/architecture' : '/architecture?lang=es'}
            hrefLang={lang === 'es' ? 'en' : 'es'}
            className={`rounded-full border border-fill/15 px-3 py-1.5 text-xs hover:text-ink ${focus}`}
          >
            {c.switchTo}
          </a>
        </nav>
      </header>

      <main id="main" className="mx-auto max-w-5xl px-5 pb-16">
        <section aria-labelledby="arch-title" className="pt-14 md:pt-20">
          <p className="text-sm font-semibold uppercase tracking-widest text-brand-2">{c.kicker}</p>
          <h1 id="arch-title" className="mt-3 text-4xl font-black leading-tight tracking-tight md:text-6xl">
            <span className="text-gradient">{c.headline}</span>
          </h1>
          <p className="mt-5 max-w-3xl text-lg leading-relaxed text-muted">{c.lead}</p>
          <dl className="mt-8 grid grid-cols-2 gap-3 md:grid-cols-4">
            {c.stats.map((s) => (
              <div key={s.label} className="glass rounded-3xl p-5">
                <dt className="text-xs text-muted">{s.label}</dt>
                <dd className="mt-1 text-3xl font-black tracking-tight">{s.value}</dd>
              </div>
            ))}
          </dl>
        </section>

        <section aria-labelledby="diagram-title" className="mt-16">
          <h2 id="diagram-title" className={h2}>
            {c.diagramTitle}
          </h2>
          <figure tabIndex={0} aria-label={c.diagramTitle} className="glass mt-6 overflow-x-auto rounded-[2rem] p-4 outline-none focus-visible:ring-2 focus-visible:ring-brand-2 md:p-6">
            <div className="min-w-[720px]">
              <ArchitectureDiagram c={c} />
            </div>
            <figcaption className="sr-only">{c.diagramDesc}</figcaption>
          </figure>
          <h3 className="mt-8 text-lg font-bold">{c.flowTitle}</h3>
          <ol className="mt-3 list-decimal space-y-2 pl-6 text-sm leading-relaxed text-muted marker:font-bold marker:text-brand-2">
            {c.flow.map((step) => (
              <li key={step}>{step}</li>
            ))}
          </ol>
        </section>

        <section aria-labelledby="services-title" className="mt-16">
          <h2 id="services-title" className={h2}>
            {c.servicesTitle}
          </h2>
          <ul className="mt-6 grid gap-3 md:grid-cols-2">
            {c.services.map((s) => (
              <li key={s.name} className="rounded-3xl border border-fill/10 bg-fill/[0.03] p-5">
                <h3 className="font-bold text-gold">{s.name}</h3>
                <p className="mt-1.5 text-sm leading-relaxed text-muted">{s.role}</p>
              </li>
            ))}
          </ul>
        </section>

        <section aria-labelledby="layers-title" className="mt-16">
          <h2 id="layers-title" className={h2}>
            {c.layersTitle}
          </h2>
          <p className="mt-2 max-w-3xl text-muted">{c.layersLead}</p>
          <ol className="mt-6 space-y-3">
            {c.layers.map((layer, i) => (
              <li key={layer.name} className="glass rounded-3xl p-5" style={{ marginInline: `${(c.layers.length - 1 - i) * 1.25}rem` }}>
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <h3 className="text-lg font-black">
                    <span className="mr-2 text-brand-2" aria-hidden>
                      {i + 1}
                    </span>
                    {layer.name}
                  </h3>
                  <code className="text-xs text-muted">{layer.where}</code>
                </div>
                <p className="mt-2 text-sm leading-relaxed text-muted">{layer.body}</p>
              </li>
            ))}
          </ol>
        </section>

        <section aria-labelledby="solid-title" className="mt-16">
          <h2 id="solid-title" className={h2}>
            {c.solidTitle}
          </h2>
          <ul className="mt-6 grid gap-3 md:grid-cols-2">
            {c.solid.map((p) => (
              <li key={p.name} className="rounded-3xl border border-fill/10 bg-fill/[0.03] p-5">
                <h3 className="font-bold">
                  <span className="mr-2 font-black text-brand-2" aria-hidden>
                    {p.name[0]}
                  </span>
                  {p.name}
                </h3>
                <p className="mt-1.5 text-sm leading-relaxed text-muted">{p.body}</p>
                <p className="mt-2 text-xs">
                  <code className="text-ink/80">{p.proof}</code>
                </p>
              </li>
            ))}
          </ul>
        </section>

        <section aria-labelledby="decisions-title" className="mt-16">
          <h2 id="decisions-title" className={h2}>
            {c.decisionsTitle}
          </h2>
          <div className="mt-6 space-y-3">
            {c.decisions.map((d) => (
              <article key={d.title} className="glass rounded-3xl p-5">
                <h3 className="text-lg font-bold">{d.title}</h3>
                <p className="mt-1.5 text-sm leading-relaxed text-muted">{d.why}</p>
                <p className="mt-2 text-xs text-muted">
                  <span className="font-semibold text-ink/80">{lang === "es" ? "A cambio · " : "Trade-off · "}</span>
                  {d.tradeoff}
                </p>
              </article>
            ))}
          </div>
        </section>

        <div className="mt-16 grid gap-6 md:grid-cols-2">
          <section aria-labelledby="security-title" className="glass rounded-[2rem] p-6">
            <h2 id="security-title" className="text-xl font-black">
              {c.securityTitle}
            </h2>
            <ul className="mt-4 list-disc space-y-2 pl-5 text-sm leading-relaxed text-muted marker:text-brand-2">
              {c.security.map((s) => (
                <li key={s}>{s}</li>
              ))}
            </ul>
          </section>
          <section aria-labelledby="quality-title" className="glass rounded-[2rem] p-6">
            <h2 id="quality-title" className="text-xl font-black">
              {c.qualityTitle}
            </h2>
            <ul className="mt-4 list-disc space-y-2 pl-5 text-sm leading-relaxed text-muted marker:text-brand-2">
              {c.quality.map((s) => (
                <li key={s}>{s}</li>
              ))}
            </ul>
          </section>
        </div>

        <section aria-labelledby="arch-cta" className="glass mt-16 rounded-[2rem] p-8 text-center">
          <h2 id="arch-cta" className={h2}>
            <span className="text-gradient">{c.ctaTitle}</span>
          </h2>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <Link href="/?demo" className={`inline-flex items-center rounded-2xl btn-glow px-5 py-3 text-sm font-semibold text-white ${focus}`}>
              {c.tryDemo}
            </Link>
            <a href={REPO_URL} rel="noopener" className={`inline-flex items-center rounded-2xl border border-fill/15 px-5 py-3 text-sm font-semibold hover:bg-fill/5 ${focus}`}>
              {c.readCode}
            </a>
          </div>
          <p className="mt-4 text-xs text-muted">
            <a href="/llms.txt" className={`underline underline-offset-2 hover:text-ink ${focus}`}>
              {c.forMachines}
            </a>
          </p>
        </section>
      </main>
    </div>
  )
}
