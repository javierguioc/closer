// Every feature of Closer, who does the work (a model, the browser or plain code) and the file that
// proves it, plus why the app uses AI and why it runs on Amplify. /architecture shows it and
// public/llms.txt repeats it; tests/architecture.test.ts keeps both true to docs/USE-CASES.md.
import type { ArchLang } from './content'

/** Who does the work: Amazon Nova Lite, Amazon Titan embeddings, the browser, or Closer's own code. */
export type Doer = 'nova' | 'titan' | 'browser' | 'code'
type Words = { name: string; body: string }
export type Feature = { by: Doer; uc: number[]; file: string } & Record<ArchLang, Words>

export const FEATURES: { title: Record<ArchLang, string>; items: Feature[] }[] = [
  {
    title: { en: 'Log your money', es: 'Registra tu dinero' },
    items: [
      { by: 'nova', uc: [9], file: 'src/lib/ai/bedrock.ts', en: { name: 'Log like you talk', body: '«lunch 14 and uber 9.50» or «almuerzo 25 mil» becomes one entry per expense, with its amount and category.' }, es: { name: 'Registra como hablas', body: '«almuerzo 25 mil y uber 12k» se vuelve un movimiento por gasto, con su monto y su categoría.' } },
      { by: 'nova', uc: [10], file: 'src/app/api/ai/receipt/route.ts', en: { name: 'Snap a receipt', body: 'A photo becomes an expense: the total, the store and the category.' }, es: { name: 'Foto del recibo', body: 'Una foto se vuelve un gasto: el total, la tienda y la categoría.' } },
      { by: 'browser', uc: [37], file: 'src/lib/speech.ts', en: { name: 'Log by voice', body: 'The browser’s own speech recognition writes in the log box; from there it is a sentence like any other.' }, es: { name: 'Registra por voz', body: 'El reconocimiento de voz del navegador escribe en la caja; desde ahí es una frase como cualquier otra.' } },
      { by: 'titan', uc: [11], file: 'src/lib/ai/bedrock.ts', en: { name: 'Categories that learn from you', body: 'Correct a place once and the next expense that means the same is filed your way.' }, es: { name: 'Categorías que aprenden de ti', body: 'Corrige un lugar una vez y el próximo gasto que signifique lo mismo queda como tú lo pusiste.' } },
      { by: 'code', uc: [38], file: 'src/lib/statement.ts', en: { name: 'Import a bank statement', body: 'A CSV is read in your browser and never uploaded; what would count twice arrives unticked.' }, es: { name: 'Importa el extracto del banco', body: 'Un CSV se lee en tu navegador y nunca se sube; lo que contaría dos veces llega sin marcar.' } },
      { by: 'code', uc: [12, 23], file: 'src/lib/accounts.ts', en: { name: 'Fix, remove, label and filter', body: 'Tap an entry to change it, undo a deletion, add a #label and filter by type, account or label.' }, es: { name: 'Corrige, borra, etiqueta y filtra', body: 'Toca un movimiento para cambiarlo, deshaz un borrado, ponle una #etiqueta y filtra por tipo, cuenta o etiqueta.' } },
      { by: 'code', uc: [41], file: 'src/lib/sync.ts', en: { name: 'Works with no signal', body: 'The app opens offline, reads plain sentences with its own rules and saves each change once when the connection is back.' }, es: { name: 'Funciona sin señal', body: 'La app abre sin conexión, lee frases con sus propias reglas y guarda cada cambio una sola vez cuando vuelve la señal.' } },
    ],
  },
  {
    title: { en: 'See how close you are', es: 'Mira qué tan cerca estás' },
    items: [
      { by: 'code', uc: [4, 5], file: 'src/lib/progress.ts', en: { name: 'One North Star goal', body: 'Pick a goal in dollars, Colombian or Mexican pesos, or euros; a ring shows how far you are and what today did.' }, es: { name: 'Una sola meta', body: 'Elige una meta en dólares, pesos colombianos o mexicanos, o euros; un anillo muestra cuánto llevas y qué hizo hoy.' } },
      { by: 'code', uc: [7], file: 'src/lib/forecast.ts', en: { name: 'Arrival date', body: 'A forecast of the day you arrive, with a 90% band, from an exponentially weighted estimate of your net saving.' }, es: { name: 'Fecha de llegada', body: 'Un pronóstico del día en que llegas, con una banda del 90 %, a partir de una estimación de tu ahorro neto que pesa más lo reciente.' } },
      { by: 'code', uc: [8], file: 'src/lib/forecast.ts', en: { name: 'Shortcuts', body: 'Move a slider to see how many days earlier you arrive if you spend a little less each day.' }, es: { name: 'Atajos', body: 'Mueve un control y mira cuántos días antes llegas si gastas un poco menos cada día.' } },
      { by: 'code', uc: [6], file: 'src/lib/progress.ts', en: { name: 'A streak that forgives', body: 'Log and stay within your day; one missed day a week is forgiven, and rent and bills never break it.' }, es: { name: 'Una racha que perdona', body: 'Registra y no te pases de tu día; perdona un día a la semana, y el arriendo y las cuentas nunca la rompen.' } },
      { by: 'nova', uc: [43], file: 'src/lib/week.ts', en: { name: 'Your week, told without asking', body: 'Code writes the figures; the model adds one small idea from what you bought, with no figures in it.' }, es: { name: 'Tu semana, sin preguntar', body: 'El código escribe las cifras; el modelo agrega una idea pequeña a partir de lo que compraste, sin cifras.' } },
      { by: 'code', uc: [34], file: 'src/lib/tips.ts', en: { name: 'Today’s tips', body: 'Two or three recommendations worked out from your own numbers, for you, your family or your startup.' }, es: { name: 'Consejos de hoy', body: 'Dos o tres recomendaciones calculadas con tus propios números, para ti, tu familia o tu startup.' } },
      { by: 'code', uc: [24], file: 'src/lib/insights.ts', en: { name: 'Charts of your past and your path', body: 'Spending by month and category, income against spending, net worth and the projection to your goal.' }, es: { name: 'Gráficas de tu pasado y tu camino', body: 'Gastos por mes y categoría, ingresos contra gastos, patrimonio y la proyección hasta tu meta.' } },
    ],
  },
  {
    title: { en: 'Closer AI, your money agent', es: 'Closer AI, tu agente del dinero' },
    items: [
      { by: 'nova', uc: [13], file: 'src/lib/ai/agent.ts', en: { name: 'Ask about your own numbers', body: '«Can I afford shoes for 120?» is answered from figures the app worked out, in English or Spanish.' }, es: { name: 'Pregunta por tus propios números', body: '«¿Me alcanza para unos zapatos de 120?» se responde con cifras que calculó la app, en español o inglés.' } },
      { by: 'nova', uc: [25], file: 'src/lib/ai/agent.ts', en: { name: 'Tell it what to do', body: 'It proposes logging, transfers, new accounts and new values; nothing runs until you confirm.' }, es: { name: 'Dile qué hacer', body: 'Propone registrar, transferir, crear cuentas y actualizar valores; nada corre hasta que confirmas.' } },
      { by: 'nova', uc: [26], file: 'src/lib/ai/agent.ts', en: { name: 'Investing basics', body: 'General education from your situation, such as paying costly debt first; never a product, a promise or advice.' }, es: { name: 'Lo básico para invertir', body: 'Educación general según tu situación, como pagar primero la deuda cara; nunca un producto, una promesa ni asesoría.' } },
      { by: 'nova', uc: [35], file: 'src/lib/ai/local.ts', en: { name: 'A CFO for your startup', body: 'Ask about runway, what to cut or your unit economics; code computes every figure.' }, es: { name: 'Un CFO para tu startup', body: 'Pregunta por el runway, qué recortar o tus métricas por cliente; el código calcula cada cifra.' } },
    ],
  },
  {
    title: { en: 'Everything you own and owe', es: 'Todo lo que tienes y debes' },
    items: [
      { by: 'code', uc: [20], file: 'src/lib/accounts.ts', en: { name: 'Every account, one net worth', body: 'Bank, savings, cash, investments, crypto, retirement, property, cards and loans.' }, es: { name: 'Todas tus cuentas, un patrimonio', body: 'Banco, ahorros, efectivo, inversiones, cripto, pensión, propiedades, tarjetas y préstamos.' } },
      { by: 'code', uc: [21, 22], file: 'src/lib/accounts.ts', en: { name: 'Transfers and value updates', body: 'Moving money or updating what a coin is worth never counts as spending.' }, es: { name: 'Transferencias y valores al día', body: 'Mover dinero o actualizar cuánto vale una moneda nunca cuenta como gasto.' } },
      { by: 'code', uc: [39], file: 'src/lib/recurring.ts', en: { name: 'What you pay every month', body: 'Repeating payments found in your own entries, and the days that cancelling one takes off your goal.' }, es: { name: 'Lo que pagas cada mes', body: 'Los pagos que se repiten, encontrados en tus movimientos, y los días que ganas si cancelas uno.' } },
    ],
  },
  {
    title: { en: 'Keep going', es: 'No te rindas' },
    items: [
      { by: 'code', uc: [40], file: 'src/lib/deal.ts', en: { name: 'The deal of the week', body: 'One small cut taken from your own usual week; Closer follows it for seven days and says how it ended.' }, es: { name: 'El trato de la semana', body: 'Un recorte pequeño sacado de tu semana normal; Closer lo sigue siete días y te dice cómo terminó.' } },
      { by: 'code', uc: [42], file: 'src/lib/server/clock.ts', en: { name: 'A reminder only if you forgot', body: 'One notification at the hour you pick, only on days with nothing logged, and with no amounts in it.' }, es: { name: 'Un aviso sólo si se te olvidó', body: 'Una notificación a la hora que eliges, sólo los días sin registros y sin montos.' } },
      { by: 'code', uc: [14], file: 'src/lib/progress.ts', en: { name: 'Give back at each milestone', body: 'At every 10%, a pledge to a cause you choose; Closer never moves the money.' }, es: { name: 'Devuelve en cada hito', body: 'En cada 10 %, una promesa a la causa que elijas; Closer nunca mueve el dinero.' } },
      { by: 'code', uc: [28], file: 'src/lib/share.ts', en: { name: 'Share progress, not money', body: 'A card with your percentage, streak and arrival month, and never an amount.' }, es: { name: 'Comparte tu avance, no tu dinero', body: 'Una tarjeta con tu porcentaje, tu racha y tu mes de llegada, y nunca un monto.' } },
    ],
  },
  {
    title: { en: 'For you, your family or your startup', es: 'Para ti, tu familia o tu startup' },
    items: [
      { by: 'code', uc: [29], file: 'src/components/onboarding.tsx', en: { name: 'Three modes', body: 'The same engine with its own goals, fields and categories for a person, a household and a startup.' }, es: { name: 'Tres modos', body: 'El mismo motor con metas, campos y categorías propias para una persona, un hogar y una startup.' } },
      { by: 'code', uc: [30], file: 'src/lib/startup.ts', en: { name: 'Save together as a family', body: 'Shared goals, #name labels and a view of who spends what.' }, es: { name: 'Ahorren en familia', body: 'Metas compartidas, etiquetas #nombre y una vista de quién gasta en qué.' } },
      { by: 'code', uc: [31, 32], file: 'src/lib/startup.ts', en: { name: 'A startup’s vital signs', body: 'Runway, burn, MRR, the zero-cash date, CAC, ARPU, LTV and payback.' }, es: { name: 'Los signos vitales de una startup', body: 'Runway, gasto mensual, MRR, la fecha en que se acaba la caja, CAC, ARPU, LTV y recuperación.' } },
      { by: 'code', uc: [33], file: 'src/lib/startup.ts', en: { name: 'Cap table and dilution', body: 'Who owns what, and what a new round would do to each share.' }, es: { name: 'Socios y dilución', body: 'Quién tiene qué, y qué le haría una nueva ronda a cada parte.' } },
    ],
  },
  {
    title: { en: 'Easy to open, safe to trust', es: 'Fácil de abrir, segura para confiar' },
    items: [
      { by: 'code', uc: [1, 2, 27], file: 'src/lib/demo.ts', en: { name: 'A demo with no sign-up', body: 'One click opens an invented person, family or startup with months of history; nothing is saved.' }, es: { name: 'Un demo sin registrarte', body: 'Un clic abre una persona, una familia o una startup inventada con meses de historia; no se guarda nada.' } },
      { by: 'code', uc: [3, 44, 47], file: 'src/components/auth.tsx', en: { name: 'Sign in your way', body: 'With Google, a password, or a link to your email; a new password signs your other devices out.' }, es: { name: 'Entra como prefieras', body: 'Con Google, con contraseña o con un enlace a tu correo; una contraseña nueva cierra tus otros dispositivos.' } },
      { by: 'code', uc: [45], file: 'amplify.jsonc', en: { name: 'Fingerprint or face', body: 'Turn on a passkey once and type nothing again; every device is on a list you can edit.' }, es: { name: 'Huella o rostro', body: 'Activa una passkey una vez y no vuelvas a escribir nada; cada dispositivo está en una lista que puedes editar.' } },
      { by: 'code', uc: [16], file: 'migrations/20261214200100_create_entries.sql', en: { name: 'Only you see your data', body: 'The database itself refuses to show or change anyone else’s rows, and Closer never connects to a bank.' }, es: { name: 'Sólo tú ves tus datos', body: 'La base de datos misma se niega a mostrar o cambiar las filas de otra persona, y Closer nunca se conecta a un banco.' } },
      { by: 'code', uc: [15, 19], file: 'src/lib/i18n.ts', en: { name: 'English and Spanish, light and dark', body: 'Every word in both languages, and a theme that follows your system or your choice.' }, es: { name: 'Español e inglés, claro y oscuro', body: 'Cada palabra en los dos idiomas, y un tema que sigue a tu sistema o a lo que elijas.' } },
      { by: 'code', uc: [46], file: 'src/lib/opinion.ts', en: { name: 'Say what you think of it', body: 'One anonymous tap at the end of Today, and a line of text if you want; no name, no address and none of your numbers.' }, es: { name: 'Di qué te parece', body: 'Un toque anónimo al final de Hoy, y una línea de texto si quieres; sin nombre, sin dirección y sin tus cifras.' } },
      { by: 'code', uc: [17, 18, 36], file: 'README.md', en: { name: 'Open to read, run and deploy', body: 'MIT code that runs on your computer with no AWS account, a deploy guide and this page.' }, es: { name: 'Abierta para leer, correr y desplegar', body: 'Código MIT que corre en tu computador sin cuenta de AWS, una guía de despliegue y esta página.' } },
    ],
  },
]

type Reason = { title: string; body: string; proof: string }
export type WhyContent = {
  jump: { href: string; label: string }[]
  featuresTitle: string
  featuresLead: string
  by: Record<Doer, string>
  aiTitle: string
  aiAnswer: string
  scoreTitle: string
  score: { label: string; right: number }[]
  scoreNote: string
  scoreProof: string
  ai: Reason[]
  noAiTitle: string
  noAi: string[]
  amplifyTitle: string
  amplifyAnswer: string
  amplify: Reason[]
  limitsTitle: string
  limits: string[]
}

/** Sentences in the four sets of scripts/eval-parse.mjs, graded with and without the model. */
export const SCORE_OF = 88

export const WHY: Record<ArchLang, WhyContent> = {
  en: {
    jump: [
      { href: '#features', label: 'Every feature' },
      { href: '#why-ai', label: 'Why AI' },
      { href: '#why-amplify', label: 'Why Amplify' },
      { href: '#architecture', label: 'Architecture' },
      { href: '#quality', label: 'Evidence' },
    ],
    featuresTitle: 'Every feature, and who does the work',
    featuresLead: 'Each one names what does the work: an Amazon Bedrock model, your browser or Closer’s own code. The link opens the file.',
    by: { nova: 'Amazon Nova Lite', titan: 'Amazon Titan', browser: 'Your browser', code: 'Code' },
    aiTitle: 'Why does Closer use AI?',
    aiAnswer:
      'Because typing in every expense is the chore of an expense tracker. AI turns a sentence or a photo into clean entries, so logging takes seconds. It reads and explains; code does the arithmetic.',
    scoreTitle: 'Sentences understood completely, out of 88',
    score: [
      { label: 'Rules alone, no AI', right: 52 },
      { label: 'Live app, with Amazon Nova Lite', right: 85 },
    ],
    scoreNote:
      'The same 88 labelled sentences in English and Spanish, with slang and typos, on the same day. A sentence counts only if every amount, kind and category is right. Five of the live app’s answers came from its rules, which step in when the model fails or finds nothing to log.',
    scoreProof: 'docs/proof/why-ai.md',
    ai: [
      { title: 'Words have no fixed form', body: '«25 lks en polas con los parceros» is a night out for 25,000 pesos. No list of keywords keeps up with how people write; a model does.', proof: 'docs/proof/eval-parse-messy.md' },
      { title: 'A receipt is a picture', body: 'Nova Lite reads the total, the store and the category from a photo. Without a model that sees, the user would type all three.', proof: 'src/app/api/ai/receipt/route.ts' },
      { title: 'Your categories are yours', body: 'Titan compares meanings, so one correction about «doña rosa» also helps when you write it another way.', proof: 'src/lib/ai/bedrock.ts' },
      { title: 'Asking beats searching through menus', body: 'One sentence can move money between accounts, update a value or explain a forecast, and you confirm with one tap.', proof: 'docs/proof/eval-agent.md' },
      { title: 'It costs almost nothing', body: 'Less than one cent of Bedrock per active person a month, measured call by call on the live app, with a daily cap for everyone.', proof: 'scripts/usage.mjs' },
    ],
    noAiTitle: 'Where we chose not to use it',
    noAi: [
      'Every figure: progress, forecast, net worth and runway are tested code, so a model cannot get one wrong.',
      'Someone in despair: the app itself answers with help lines. No model decides that reply.',
      'A purchase told with shame: the app answers with kind words written in advance and offers to log it. The model sometimes scolded.',
      'Your bank statement: it is read in your browser and sent to no one.',
      'Changing your data: a model only proposes. The server checks each action and you confirm it.',
    ],
    amplifyTitle: 'Why does Closer run on AWS Amplify?',
    amplifyAnswer:
      'Because one person had to build, secure and run all of it. Amplify Gen 3 gives the website, the database, sign-in and safe releases from one file and one command, so the work went into the product.',
    amplify: [
      { title: 'One file describes the app', body: 'Sign-in and the build live in amplify.jsonc and the tables in migrations, all next to the code, so every environment is made the same way.', proof: 'amplify.jsonc' },
      { title: 'A real database that protects itself', body: 'Postgres with row-level security: even if a route had a bug, the database would refuse to hand over another person’s rows.', proof: 'scripts/check-rls.mjs' },
      { title: 'Sign-in without building sign-in', body: 'Google, password, email link, password reset and passkeys come from Amplify. Closer only draws the screens.', proof: 'docs/proof/e2e-account.md' },
      { title: 'Bedrock with no keys to leak', body: 'The Bedrock integration gives the server permission through its AWS role. There is no AI key in the code or the browser.', proof: 'docs/DEPLOY.md' },
      { title: 'Releases that can go back', body: 'A version is tested in preview before the public sees it, and the previous one can return in one command.', proof: 'scripts/release.mjs' },
      { title: 'A release never breaks an open page', body: 'With skew protection, a page already open keeps getting the files and answers of its own version for up to a day; reloading brings the new one.', proof: 'docs/DEPLOY.md' },
      { title: 'The same backend on a laptop', body: 'One command starts Postgres, sign-in and the policies in Docker, so accounts are tested without touching real people’s data.', proof: 'scripts/e2e-account.mjs' },
      { title: 'It starts free', body: 'The app runs on Amplify’s free Basic plan, behind the managed firewall that every app gets by default.', proof: 'README.md' },
    ],
    limitsTitle: 'What Amplify did not cover',
    limits: [
      'The hourly clock of the reminder is an Amazon EventBridge rule, in a small template of its own (infra/clock.yaml).',
      'The spending alarm is AWS Budgets, outside the app.',
    ],
  },
  es: {
    jump: [
      { href: '#features', label: 'Todas las funciones' },
      { href: '#why-ai', label: 'Por qué IA' },
      { href: '#why-amplify', label: 'Por qué Amplify' },
      { href: '#architecture', label: 'Arquitectura' },
      { href: '#quality', label: 'Evidencia' },
    ],
    featuresTitle: 'Todas las funciones, y quién hace el trabajo',
    featuresLead: 'Cada una dice quién hace el trabajo: un modelo de Amazon Bedrock, tu navegador o el código de Closer. El enlace abre el archivo.',
    by: { nova: 'Amazon Nova Lite', titan: 'Amazon Titan', browser: 'Tu navegador', code: 'Código' },
    aiTitle: '¿Por qué Closer usa IA?',
    aiAnswer:
      'Porque escribir cada gasto es lo pesado de llevar las cuentas. La IA convierte una frase o una foto en movimientos ordenados, y registrar toma segundos. Ella lee y explica; las cuentas las hace el código.',
    scoreTitle: 'Frases entendidas por completo, de 88',
    score: [
      { label: 'Sólo reglas, sin IA', right: 52 },
      { label: 'App en vivo, con Amazon Nova Lite', right: 85 },
    ],
    scoreNote:
      'Las mismas 88 frases etiquetadas, en español e inglés, con jerga y errores de escritura, el mismo día. Una frase cuenta sólo si cada monto, tipo y categoría está bien. Cinco respuestas de la app en vivo salieron de sus reglas, que entran cuando el modelo falla o no encuentra nada que registrar.',
    scoreProof: 'docs/proof/why-ai.md',
    ai: [
      { title: 'Las palabras no tienen forma fija', body: '«25 lks en polas con los parceros» es una salida de 25.000 pesos. Ninguna lista de palabras alcanza a cubrir cómo escribe la gente; un modelo sí.', proof: 'docs/proof/eval-parse-messy.md' },
      { title: 'Un recibo es una imagen', body: 'Nova Lite lee el total, la tienda y la categoría en una foto. Sin un modelo que vea, la persona tendría que escribir las tres cosas.', proof: 'src/app/api/ai/receipt/route.ts' },
      { title: 'Tus categorías son tuyas', body: 'Titan compara significados: una corrección sobre «doña rosa» también ayuda cuando lo escribes de otra forma.', proof: 'src/lib/ai/bedrock.ts' },
      { title: 'Preguntar es mejor que buscar en menús', body: 'Una frase puede mover dinero entre cuentas, actualizar un valor o explicar un pronóstico, y tú confirmas con un toque.', proof: 'docs/proof/eval-agent.md' },
      { title: 'Cuesta casi nada', body: 'Menos de un centavo de dólar de Bedrock por persona activa al mes, medido llamada por llamada en la app en vivo, con un tope diario para todos.', proof: 'scripts/usage.mjs' },
    ],
    noAiTitle: 'Dónde decidimos no usarla',
    noAi: [
      'En ninguna cifra: el avance, el pronóstico, el patrimonio y el runway son código probado, así que un modelo no puede equivocarlos.',
      'Con alguien desesperado: la app misma responde con líneas de ayuda. Ningún modelo decide esa respuesta.',
      'Con un gasto contado con vergüenza: la app responde con palabras amables escritas de antemano y ofrece anotarlo. El modelo a veces regañaba.',
      'Con tu extracto del banco: se lee en tu navegador y no se envía a nadie.',
      'Para cambiar tus datos: un modelo sólo propone. El servidor revisa cada acción y tú la confirmas.',
    ],
    amplifyTitle: '¿Por qué Closer corre en AWS Amplify?',
    amplifyAnswer:
      'Porque una sola persona tenía que construirla, asegurarla y operarla. Amplify Gen 3 da el sitio, la base de datos, el inicio de sesión y publicaciones seguras con un archivo y un comando, y el esfuerzo se fue en el producto.',
    amplify: [
      { title: 'Un archivo describe la app', body: 'El inicio de sesión y la construcción viven en amplify.jsonc y las tablas en migraciones, junto al código, así que cada ambiente se crea igual.', proof: 'amplify.jsonc' },
      { title: 'Una base de datos que se protege sola', body: 'Postgres con seguridad por filas: aunque una ruta tuviera un error, la base se negaría a entregar las filas de otra persona.', proof: 'scripts/check-rls.mjs' },
      { title: 'Inicio de sesión sin construirlo', body: 'Google, contraseña, enlace al correo, recuperación y passkeys vienen de Amplify. Closer sólo dibuja las pantallas.', proof: 'docs/proof/e2e-account.md' },
      { title: 'Bedrock sin claves que se filtren', body: 'La integración de Bedrock le da permiso al servidor con su rol de AWS. No hay una clave de IA en el código ni en el navegador.', proof: 'docs/DEPLOY.md' },
      { title: 'Publicaciones que se pueden devolver', body: 'Una versión se prueba en preview antes de que la vea el público, y la anterior puede volver con un comando.', proof: 'scripts/release.mjs' },
      { title: 'Publicar no rompe una página abierta', body: 'Con la protección de versiones, una página ya abierta sigue recibiendo los archivos y respuestas de su propia versión hasta por un día; al recargar llega la nueva.', proof: 'docs/DEPLOY.md' },
      { title: 'El mismo backend en un portátil', body: 'Un comando levanta Postgres, el inicio de sesión y las políticas en Docker, para probar cuentas sin tocar datos de personas reales.', proof: 'scripts/e2e-account.mjs' },
      { title: 'Empieza gratis', body: 'La app corre en el plan Basic de Amplify, que es gratis, detrás del firewall administrado que toda app recibe por defecto.', proof: 'README.md' },
    ],
    limitsTitle: 'Lo que Amplify no cubrió',
    limits: [
      'El reloj del recordatorio es una regla de Amazon EventBridge que corre cada hora, en una plantilla pequeña aparte (infra/clock.yaml).',
      'La alarma de gasto es AWS Budgets, fuera de la app.',
    ],
  },
}
