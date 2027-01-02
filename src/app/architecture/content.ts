// What /architecture says, in English (default) and Spanish. Every claim points at a file in the
// repository, so a judge, a builder or a crawler can check it instead of trusting it.
export type ArchLang = 'en' | 'es'

type Layer = { name: string; where: string; body: string }
type Principle = { name: string; body: string; proof: string }
type Decision = { title: string; why: string; tradeoff: string }

export type ArchContent = {
  title: string
  description: string
  kicker: string
  headline: string
  lead: string
  stats: { value: string; label: string }[]
  diagramTitle: string
  diagramDesc: string
  flowTitle: string
  flow: string[]
  servicesTitle: string
  services: { name: string; role: string }[]
  layersTitle: string
  layersLead: string
  layers: Layer[]
  solidTitle: string
  solid: Principle[]
  decisionsTitle: string
  decisions: Decision[]
  securityTitle: string
  security: string[]
  qualityTitle: string
  quality: string[]
  ctaTitle: string
  tryDemo: string
  readCode: string
  forMachines: string
  back: string
  switchTo: string
  labels: Record<string, string>
}

export const ARCH: Record<ArchLang, ArchContent> = {
  en: {
    title: 'Features and architecture',
    description:
      'Every feature of Closer, why it uses AI and why it runs on AWS Amplify Gen 3, with the file that proves each claim, the diagram and the design decisions.',
    kicker: 'For builders, judges and the curious',
    headline: 'One serverless app. Amplify and Bedrock do the work. Zero servers to babysit.',
    lead: 'Closer is a Next.js app deployed with AWS Amplify Gen 3. The money math is plain, unit-tested TypeScript; the AI sits behind one port, so the model is configuration, not code; and Postgres row-level security guarantees that every row belongs to exactly one person.',
    stats: [
      { value: '2', label: 'AWS services in the request path: Amplify and Bedrock' },
      { value: '8', label: 'tables, each with row-level security' },
      { value: '< 1¢', label: 'of AI per active person a month, measured on the live app' },
      { value: '47', label: 'use cases, each scored with its evidence' },
    ],
    diagramTitle: 'Closer on AWS: request flow',
    diagramDesc:
      'A browser loads Closer from AWS Amplify Hosting. Pages render on the server; the AI routes check the caller and a daily cap, then call one AI port. The port uses Amazon Bedrock (Nova Lite for the agent, plain-words parsing and receipt photos; Titan Text Embeddings v2 to re-check each category against the user’s own corrections), or local rules as a fallback. Data goes from the browser to the Amplify Data API, with email sign-in, into Postgres where row-level security limits every row to its owner. An hourly Amazon EventBridge rule calls the route that sends the daily reminders. GitHub Actions runs lint, type checks, tests and the build on every push; the Agent Toolkit for AWS deploys.',
    flowTitle: 'The same diagram, in words',
    flow: [
      'The browser loads Closer from AWS Amplify Hosting: server-rendered Next.js 16 with React 19, cached at the edge.',
      'Sign-in is Google, a password, a link to your email, or your fingerprint or face (a passkey), from Amplify Gen 3 auth, which also sends the link to choose a new password; the session cookie is checked on the server.',
      'Goals, accounts, entries and quiet days go through the Amplify Data API into Postgres. Row-level security lets each person read and write only their own rows; a trigger refuses an entry that points at someone else’s account.',
      'With no connection the app still opens: a service worker keeps its files, and each change waits in a queue on the device. Writes carry their own id, so one whose answer was lost is sent again and saved once.',
      'Every AI request hits a Next.js route that first admits the caller (signed-in user or demo) under a daily cap, and validates the body.',
      'The route calls one AiPort. In production it is the Bedrock adapter: Amazon Nova Lite turns plain words and receipt photos into entries, proposes each one’s category and powers the Closer AI agent; Amazon Titan Text Embeddings v2 re-checks that category against the user’s own past corrections and keeps theirs when it is closer.',
      'If the model fails, the local-rules adapter answers instead, so the user always gets a result. The agent only proposes actions; the server validates them and nothing runs until the user confirms. A person in despair never gets a model’s answer: the app itself says where to find help.',
      'On every push, GitHub Actions runs lint, the type checker, 450+ tests and the build, and Amplify gives a pull request its own page to try. A release goes to the preview first, passes every live check there, and only then reaches the public; if anything fails after that, the version before comes back.',
    ],
    servicesTitle: 'AWS services and what each one does',
    services: [
      { name: 'AWS Amplify Gen 3 · Hosting', role: 'Server-rendered Next.js, global CDN, preview and production environments.' },
      { name: 'AWS Amplify Gen 3 · Data', role: 'Postgres with 9 versioned migrations and row-level security on all 8 tables.' },
      { name: 'AWS Amplify Gen 3 · Auth', role: 'Sign-in with Google, a password, an email link or a passkey; the server reads the session to admit AI calls.' },
      { name: 'Amazon Bedrock · Nova Lite', role: 'The Closer AI agent, plain-words parsing (EN/ES) and receipt photos (vision).' },
      { name: 'Amazon Bedrock · Titan Text Embeddings v2', role: 'Re-checks the category Nova proposes against the user’s own past corrections, by meaning.' },
      { name: 'Amazon EventBridge', role: 'The hourly clock of the daily reminder: it calls one route, which wakes the phones of whoever picked that hour and has not logged that day.' },
      { name: 'AWS Budgets · a guard outside the app', role: 'Not in the request path: a monthly alarm on Amplify and Bedrock spend, the hard ceiling behind the per-user caps.' },
    ],
    layersTitle: 'Clean architecture: dependencies point inwards',
    layersLead:
      'Domain-driven in spirit: the business rules (goal, streak, forecast, net worth, runway) know nothing about React, HTTP, Postgres or Bedrock. The outer layers depend on them, never the other way round.',
    layers: [
      {
        name: 'Domain',
        where: 'src/lib/progress.ts · forecast.ts · money.ts · accounts.ts · startup.ts · insights.ts',
        body: 'Pure TypeScript: progress, streaks, the arrival forecast with its 90% band, net worth, runway, LTV:CAC. No I/O, no framework imports, fully unit-tested.',
      },
      {
        name: 'Ports',
        where: 'src/lib/ai/port.ts · src/lib/store.ts (Store)',
        body: 'Two interfaces own the outside world: AiPort (parse, receipt, categorize, agent) and Store (goal, entries, accounts, quiet days).',
      },
      {
        name: 'Adapters',
        where: 'src/lib/ai/bedrock.ts · ai/local.ts · store.ts (CloudStore, MemoryStore) · sync.ts (SyncedStore)',
        body: 'Bedrock and local rules implement AiPort; the Amplify Data API and an in-memory store implement Store. Swapping one is configuration (AI_PROVIDER), not a rewrite.',
      },
      {
        name: 'Interface',
        where: 'src/app/api/ai/* · src/components/*',
        body: 'Next.js routes admit, validate and delegate; React components render. Neither holds a business rule.',
      },
    ],
    solidTitle: 'SOLID, with the file that proves it',
    solid: [
      { name: 'Single responsibility', body: 'One module, one reason to change: the forecast does not know about money formatting; the guard does not know about AI.', proof: 'src/lib/forecast.ts, src/lib/server/guard.ts' },
      { name: 'Open/closed', body: 'A new AI provider is a new adapter; no route or component changes.', proof: 'src/lib/ai/index.ts' },
      { name: 'Liskov substitution', body: 'The app swaps MemoryStore (demo) and CloudStore (signed in) behind one Store without knowing which; Bedrock and local rules answer the same AiPort. Both sides are tested.', proof: 'tests/store.test.ts, tests/bedrock.test.ts' },
      { name: 'Interface segregation', body: 'The model never sees the database: it gets a Snapshot of numbers the app computed, nothing more.', proof: 'src/lib/ai/port.ts (Snapshot)' },
      { name: 'Dependency inversion', body: 'Routes depend on AiPort, not on Bedrock. The demo and the tests run with no AWS account at all.', proof: 'src/lib/ai/port.ts, src/lib/ai/index.ts' },
    ],
    decisionsTitle: 'Decisions, and why',
    decisions: [
      {
        title: 'Amplify Gen 3 for everything that is not the AI',
        why: 'Hosting, Postgres, sign-in and row-level security come from one config file and one deploy command. One person can ship and run it.',
        tradeoff: 'Less control than hand-rolled infrastructure; enough for a consumer app at this stage.',
      },
      {
        title: 'Security in the database, not only in the code',
        why: 'Row-level security means a bug in a route cannot leak another person’s money. Checked live with two throwaway users on every deploy.',
        tradeoff: 'Policies are SQL to maintain; they live in versioned migrations.',
      },
      {
        title: 'Nova Lite, with numbers computed by the app',
        why: 'Fast and cheap enough for every log line, with vision for receipts. The model never does arithmetic: it explains numbers the domain already computed.',
        tradeoff: 'A smaller model needs precise prompts; tests and a live smoke run guard them.',
      },
      {
        title: 'Embeddings plus a memory of corrections',
        why: '«doña rosa» means nothing to a model, but after one correction Closer files it like you did. The aha moment: measured similarities (0.55 to history, 0.15 to food) set the thresholds.',
        tradeoff: 'Thresholds are tuned by measurement, and covered by a test.',
      },
      {
        title: 'The human confirms every action',
        why: 'The agent proposes transfers and entries; the server validates them and nothing moves until you tap Confirm. Trust before automation.',
        tradeoff: 'One extra tap, on purpose.',
      },
    ],
    securityTitle: 'Security and privacy',
    security: [
      'Owner-only row-level security on goals, accounts, entries, quiet days, deals and reminders; cross-user writes are refused.',
      'AI runs only on the server; per-user and demo daily caps, counted in Postgres so they hold however many servers run, plus an AWS Budgets alarm.',
      'Model output is validated before anything is applied; the user confirms every action.',
      'A Content-Security-Policy lets the page call only its own origin and the backend; no other site can frame it.',
      'Closer never connects to a bank and never moves real money. The demo lives in the browser, except an opinion you choose to send, which is anonymous.',
    ],
    qualityTitle: 'Quality you can run',
    quality: [
      '450+ automated tests (domain, routes, store, AI adapters) on every push, plus lint, type checks and the build.',
      'A real Chrome walks 44 journeys on the live app, computer and phone: 150 checks on the figures on screen, one of them spoken into the microphone.',
      'Load tests with simulated visitors, on the preview: 100 at once, over 10,000 requests and none failed. They also send 60 AI calls in the same instant, and the visitor’s cap lets in 30.',
      'Closer AI answers a fixed set of questions, three times each, and code grades every reply: the action, the account, every amount, and what it must never say. The first run got 26 of 48 right every time; what mattered most moved from the model to the code.',
      'A live smoke run against Bedrock: 13 checks, from receipts to the startup CFO.',
      'Every AI call logs its wait, who answered (the model or the stand-in rules), its tokens and its price; never the text, the amounts or the person.',
      'WCAG AA contrast in light and dark, keyboard focus everywhere, English and Spanish.',
      'MIT licensed; the README runs it locally with no AWS account (local AI rules).',
    ],
    ctaTitle: 'See it working',
    tryDemo: 'Try the demo, no sign-up',
    readCode: 'Read the code on GitHub',
    forMachines: 'Plain-text summary for AI agents (llms.txt)',
    back: 'Back to Closer',
    switchTo: 'Español',
    labels: {
      user: 'You, in a browser',
      hosting: 'Amplify Hosting',
      hostingSub: 'Next.js 16 · SSR · CDN',
      routes: 'AI routes',
      routesSub: 'admit · cap · validate',
      port: 'AiPort',
      portSub: 'one door to the AI',
      bedrock: 'Amazon Bedrock',
      nova: 'Nova Lite · agent, words, receipts',
      titan: 'Titan Embeddings v2 · your corrections',
      local: 'Local rules · fallback',
      auth: 'Amplify Auth',
      authSub: 'email sign-in',
      data: 'Amplify Data',
      dataSub: 'Postgres · RLS owner-only',
      ci: 'GitHub Actions',
      ciSub: 'lint · 450+ tests · build',
      toolkit: 'Agent Toolkit for AWS',
      toolkitSub: 'deploy',
      cloud: 'AWS Cloud',
    },
  },
  es: {
    title: 'Funciones y arquitectura',
    description:
      'Todas las funciones de Closer, por qué usa IA y por qué corre en AWS Amplify Gen 3, con el archivo que prueba cada afirmación, el diagrama y las decisiones de diseño.',
    kicker: 'Para builders, jurados y curiosos',
    headline: 'Una app sin servidores. Amplify y Bedrock hacen el trabajo. Cero servidores que cuidar.',
    lead: 'Closer es una app Next.js desplegada con AWS Amplify Gen 3. La matemática del dinero es TypeScript puro con pruebas; la IA vive detrás de un solo puerto, así que el modelo es configuración y no código; y la seguridad por filas de Postgres garantiza que cada fila es de una sola persona.',
    stats: [
      { value: '2', label: 'servicios de AWS en el camino de cada petición: Amplify y Bedrock' },
      { value: '8', label: 'tablas, todas con seguridad por filas' },
      { value: '< 1¢', label: 'de dólar en IA por persona activa al mes, medido en la app en vivo' },
      { value: '47', label: 'casos de uso, cada uno con su puntaje y su evidencia' },
    ],
    diagramTitle: 'Closer en AWS: el recorrido de una petición',
    diagramDesc:
      'El navegador carga Closer desde AWS Amplify Hosting. Las páginas se arman en el servidor; las rutas de IA revisan quién llama y su tope diario, y llaman a un solo puerto de IA. El puerto usa Amazon Bedrock (Nova Lite para el agente, las palabras y las fotos de recibos; Titan Text Embeddings v2 para revisar cada categoría contra las correcciones del usuario), o reglas locales como respaldo. Los datos van del navegador a la Data API de Amplify, con inicio de sesión por correo, hasta Postgres, donde la seguridad por filas deja cada fila sólo a su dueño. Una regla de Amazon EventBridge llama cada hora la ruta que envía los recordatorios. GitHub Actions corre lint, tipos, pruebas y build en cada push; el Agent Toolkit for AWS despliega.',
    flowTitle: 'El mismo diagrama, en palabras',
    flow: [
      'El navegador carga Closer desde AWS Amplify Hosting: Next.js 16 con React 19 armado en el servidor y en caché en el borde.',
      'El inicio de sesión es con Google, con contraseña, con un enlace al correo o con tu huella o tu rostro (una passkey), de Amplify Gen 3, que también envía el enlace para elegir una contraseña nueva; la cookie de sesión se revisa en el servidor.',
      'Metas, cuentas, movimientos y días tranquilos van por la Data API de Amplify a Postgres. La seguridad por filas deja a cada persona leer y escribir sólo sus filas; un trigger rechaza un movimiento que apunte a la cuenta de otro.',
      'Sin conexión la app también abre: un service worker guarda sus archivos y cada cambio espera en una cola del dispositivo. Cada escritura lleva su propio id: si la respuesta se perdió, se envía de nuevo y se guarda una sola vez.',
      'Cada petición de IA llega a una ruta de Next.js que primero admite a quien llama (usuario o demo) con un tope diario y valida el cuerpo.',
      'La ruta llama a un AiPort. En producción es el adaptador de Bedrock: Amazon Nova Lite convierte palabras y fotos de recibos en movimientos, propone la categoría de cada uno y mueve al agente Closer AI; Amazon Titan Text Embeddings v2 revisa esa categoría contra las correcciones pasadas del usuario y se queda con la suya cuando está más cerca.',
      'Si el modelo falla, responde el adaptador de reglas locales, así que siempre hay respuesta. El agente sólo propone acciones; el servidor las valida y nada corre hasta que la persona confirma. A alguien que está desesperado nunca le responde un modelo: la app misma le dice dónde encontrar ayuda.',
      'En cada push, GitHub Actions corre lint, el verificador de tipos, más de 450 pruebas y el build, y Amplify le da a cada pull request su propia página para probarlo. Una versión nueva va primero al entorno de prueba, pasa ahí todos los chequeos en vivo y sólo entonces llega al público; si algo falla después, vuelve la anterior.',
    ],
    servicesTitle: 'Servicios de AWS y qué hace cada uno',
    services: [
      { name: 'AWS Amplify Gen 3 · Hosting', role: 'Next.js armado en el servidor, CDN global, ambientes de preview y producción.' },
      { name: 'AWS Amplify Gen 3 · Data', role: 'Postgres con 9 migraciones versionadas y seguridad por filas en las 8 tablas.' },
      { name: 'AWS Amplify Gen 3 · Auth', role: 'Inicio de sesión con Google, contraseña, enlace al correo o passkey; el servidor lee la sesión para admitir las llamadas de IA.' },
      { name: 'Amazon Bedrock · Nova Lite', role: 'El agente Closer AI, leer palabras (EN/ES) y fotos de recibos (visión).' },
      { name: 'Amazon Bedrock · Titan Text Embeddings v2', role: 'Revisa la categoría que propone Nova contra las correcciones pasadas del usuario, por significado.' },
      { name: 'Amazon EventBridge', role: 'El reloj del recordatorio diario: cada hora llama una ruta, que despierta el teléfono de quien eligió esa hora y no ha registrado ese día.' },
      { name: 'AWS Budgets · un guardián fuera de la app', role: 'No está en el camino de cada petición: una alarma mensual del gasto de Amplify y Bedrock, el techo detrás de los topes por usuario.' },
    ],
    layersTitle: 'Arquitectura limpia: las dependencias apuntan hacia adentro',
    layersLead:
      'Con espíritu de DDD: las reglas del negocio (meta, racha, pronóstico, patrimonio, runway) no saben de React, HTTP, Postgres ni Bedrock. Las capas de afuera dependen de ellas, nunca al revés.',
    layers: [
      {
        name: 'Dominio',
        where: 'src/lib/progress.ts · forecast.ts · money.ts · accounts.ts · startup.ts · insights.ts',
        body: 'TypeScript puro: progreso, rachas, el pronóstico de llegada con su banda del 90 %, patrimonio, runway, LTV:CAC. Sin E/S, sin imports de framework, todo con pruebas.',
      },
      {
        name: 'Puertos',
        where: 'src/lib/ai/port.ts · src/lib/store.ts (Store)',
        body: 'Dos interfaces son dueñas del mundo exterior: AiPort (leer, recibo, categorizar, agente) y Store (meta, movimientos, cuentas, días tranquilos).',
      },
      {
        name: 'Adaptadores',
        where: 'src/lib/ai/bedrock.ts · ai/local.ts · store.ts (CloudStore, MemoryStore) · sync.ts (SyncedStore)',
        body: 'Bedrock y las reglas locales implementan AiPort; la Data API de Amplify y un store en memoria implementan Store. Cambiar uno es configuración (AI_PROVIDER), no reescribir.',
      },
      {
        name: 'Interfaz',
        where: 'src/app/api/ai/* · src/components/*',
        body: 'Las rutas de Next.js admiten, validan y delegan; los componentes de React pintan. Ninguno guarda una regla de negocio.',
      },
    ],
    solidTitle: 'SOLID, con el archivo que lo prueba',
    solid: [
      { name: 'Responsabilidad única', body: 'Un módulo, una razón para cambiar: el pronóstico no sabe de formato de dinero; el guardia no sabe de IA.', proof: 'src/lib/forecast.ts, src/lib/server/guard.ts' },
      { name: 'Abierto/cerrado', body: 'Un proveedor de IA nuevo es un adaptador nuevo; ninguna ruta ni componente cambia.', proof: 'src/lib/ai/index.ts' },
      { name: 'Sustitución de Liskov', body: 'La app cambia MemoryStore (demo) y CloudStore (con sesión) detrás de un solo Store sin saber cuál es; Bedrock y las reglas locales responden al mismo AiPort. Ambos lados tienen pruebas.', proof: 'tests/store.test.ts, tests/bedrock.test.ts' },
      { name: 'Segregación de interfaces', body: 'El modelo nunca ve la base de datos: recibe un Snapshot con números que calculó la app, nada más.', proof: 'src/lib/ai/port.ts (Snapshot)' },
      { name: 'Inversión de dependencias', body: 'Las rutas dependen de AiPort, no de Bedrock. El demo y las pruebas corren sin cuenta de AWS.', proof: 'src/lib/ai/port.ts, src/lib/ai/index.ts' },
    ],
    decisionsTitle: 'Decisiones, y por qué',
    decisions: [
      {
        title: 'Amplify Gen 3 para todo lo que no es la IA',
        why: 'Hosting, Postgres, inicio de sesión y seguridad por filas salen de un archivo de configuración y un comando de despliegue. Una sola persona lo lanza y lo opera.',
        tradeoff: 'Menos control que una infraestructura hecha a mano; suficiente para una app de consumo en esta etapa.',
      },
      {
        title: 'La seguridad en la base de datos, no sólo en el código',
        why: 'Con seguridad por filas, un error en una ruta no puede filtrar el dinero de otra persona. Se prueba en vivo con dos usuarios desechables en cada despliegue.',
        tradeoff: 'Las políticas son SQL que mantener; viven en migraciones versionadas.',
      },
      {
        title: 'Nova Lite, con números que calcula la app',
        why: 'Rápido y barato para cada línea, con visión para los recibos. El modelo nunca hace cuentas: explica números que el dominio ya calculó.',
        tradeoff: 'Un modelo pequeño pide prompts precisos; las pruebas y una corrida en vivo los cuidan.',
      },
      {
        title: 'Embeddings más una memoria de correcciones',
        why: '«doña rosa» no le dice nada a un modelo, pero tras una corrección Closer la archiva como tú. El momento ajá: similitudes medidas (0,55 con el historial, 0,15 con comida) fijaron los umbrales.',
        tradeoff: 'Los umbrales se ajustan midiendo, y una prueba los cubre.',
      },
      {
        title: 'La persona confirma cada acción',
        why: 'El agente propone transferencias y movimientos; el servidor los valida y nada se mueve hasta que tocas Confirmar. Confianza antes que automatización.',
        tradeoff: 'Un toque más, a propósito.',
      },
    ],
    securityTitle: 'Seguridad y privacidad',
    security: [
      'Seguridad por filas sólo-dueño en metas, cuentas, movimientos, días tranquilos, tratos y recordatorios; las escrituras cruzadas se rechazan.',
      'La IA corre sólo en el servidor; topes diarios por usuario y para el demo, contados en Postgres para que valgan con cualquier cantidad de servidores, más una alarma de AWS Budgets.',
      'La salida del modelo se valida antes de aplicar nada; la persona confirma cada acción.',
      'Una Content-Security-Policy sólo deja que la página llame a su propio origen y al backend; ningún otro sitio puede incrustarla.',
      'Closer nunca se conecta a un banco ni mueve dinero real. El demo vive en el navegador, salvo una opinión que decidas enviar, que es anónima.',
    ],
    qualityTitle: 'Calidad que puedes correr',
    quality: [
      'Más de 450 pruebas automáticas (dominio, rutas, store, adaptadores de IA) en cada push, más lint, tipos y el build.',
      'Un Chrome real hace 44 recorridos en la app en vivo, en computador y celular: 150 chequeos sobre las cifras en pantalla, uno de ellos hablado al micrófono.',
      'Pruebas de carga con visitantes simulados, en preview: 100 a la vez, más de 10.000 peticiones y ninguna falló. También mandan 60 llamadas a la IA en el mismo instante, y el tope por visitante deja pasar 30.',
      'Closer AI responde un grupo fijo de preguntas, tres veces cada una, y el código califica cada respuesta: la acción, la cuenta, cada monto y lo que nunca debe decir. En la primera corrida acertó siempre 26 de 48; lo más importante pasó del modelo al código.',
      'Una corrida en vivo contra Bedrock: 13 chequeos, de los recibos al CFO de la startup.',
      'Cada llamada a la IA anota su espera, quién respondió (el modelo o las reglas de respaldo), sus tokens y su precio; nunca el texto, los montos ni la persona.',
      'Contraste WCAG AA en claro y oscuro, foco de teclado en todo, inglés y español.',
      'Licencia MIT; el README lo corre en local sin cuenta de AWS (reglas de IA locales).',
    ],
    ctaTitle: 'Míralo funcionando',
    tryDemo: 'Prueba el demo, sin registrarte',
    readCode: 'Lee el código en GitHub',
    forMachines: 'Resumen en texto para agentes de IA (llms.txt)',
    back: 'Volver a Closer',
    switchTo: 'English',
    labels: {
      user: 'Tú, en un navegador',
      hosting: 'Amplify Hosting',
      hostingSub: 'Next.js 16 · SSR · CDN',
      routes: 'Rutas de IA',
      routesSub: 'admitir · tope · validar',
      port: 'AiPort',
      portSub: 'una sola puerta a la IA',
      bedrock: 'Amazon Bedrock',
      nova: 'Nova Lite · agente, palabras, recibos',
      titan: 'Titan Embeddings v2 · tus correcciones',
      local: 'Reglas locales · respaldo',
      auth: 'Amplify Auth',
      authSub: 'inicio con correo',
      data: 'Amplify Data',
      dataSub: 'Postgres · RLS sólo-dueño',
      ci: 'GitHub Actions',
      ciSub: 'lint · más de 450 pruebas · build',
      toolkit: 'Agent Toolkit for AWS',
      toolkitSub: 'despliegue',
      cloud: 'Nube de AWS',
    },
  },
}
