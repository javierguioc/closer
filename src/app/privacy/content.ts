// What /privacy says, in English (default) and Spanish. Google shows this page to whoever signs in
// with it, so it only says what the code does: change one and the other changes with it.
export type PrivacyLang = 'en' | 'es'

/** Where a person asks for their account to be deleted. */
export const CONTACT = 'javierguio.labs@gmail.com'

type Part = { id: string; title: string; items: string[] }
export type PrivacyContent = { title: string; description: string; updated: string; lead: string; back: string; switchTo: string; parts: Part[]; contactTitle: string; contact: string; code: string }

export const PRIVACY: Record<PrivacyLang, PrivacyContent> = {
  en: {
    title: 'Privacy',
    description: 'What Closer keeps about you, who can see it, what the AI reads and how to delete it.',
    updated: 'Last changed on December 31, 2026',
    lead: 'Closer keeps what you write so it can tell you how close you are to your goal. It shows no ads, sells nothing and never connects to your bank.',
    back: 'Back to Closer',
    switchTo: 'Español',
    parts: [
      {
        id: 'keeps',
        title: 'What we keep',
        items: [
          'Your account: your name, your email and, if you choose one, a password that we store in a form nobody can read back.',
          'What you write in Closer: goals, expenses, income, accounts, their balances and your notes.',
          'If you turn on the daily reminder: the address your browser gave that device, the hour and your time zone.',
          'If you turn on your fingerprint or face: a public key. Your fingerprint and your face never leave your device.',
          'The demo needs no account. What you do in it stays in your browser, except for what you ask the AI and the opinion you choose to send, which carries no name.',
        ],
      },
      {
        id: 'google',
        title: 'If you sign in with Google',
        items: [
          'Google gives us your name, your email, your profile picture and the proof that it is you. We ask for nothing else: not your contacts, your mail or your files.',
          'We use it only to open your account. We do not sell it, share it for advertising or give it to the AI.',
          'You can take that permission back at any time in your Google Account, under the apps connected to it.',
        ],
      },
      {
        id: 'ai',
        title: 'What the AI reads',
        items: [
          'What you type or ask, the photo of a receipt if you send one, a few of your past notes and the figures of your goal. It runs on Amazon Bedrock, inside our AWS account.',
          'We do not keep the photo of the receipt.',
          'If you speak instead of typing, your browser turns your voice into text, and some browsers do that on their maker’s servers. Closer only gets the text.',
          'A bank statement you import is read in your browser and is not uploaded; only the entries you accept are saved.',
        ],
      },
      {
        id: 'who',
        title: 'Who can see it',
        items: [
          'You. The database itself refuses to show your rows to any other user.',
          'Amazon Web Services stores it for us, in the United States. As the only person who runs Closer, its author could reach the database to fix a problem or to delete your account when you ask.',
          'The hosting and sign-in services can note the network address and the browser of a visit or a sign-in, to protect the app.',
          'Our logs note how long each AI call took and what it cost, never who you are, what you wrote or your amounts. To count the daily limit we keep a scrambled code that changes every day, not your address.',
        ],
      },
      {
        id: 'device',
        title: 'On your device',
        items: [
          'Closer uses your browser’s storage to keep you signed in, to remember your language and theme, and to work without a connection. There are no advertising or tracking cookies.',
          'When you sign out, the copy of your data on that device is deleted.',
        ],
      },
    ],
    contactTitle: 'Delete your account, or ask us something',
    contact: 'You can delete any entry inside Closer. To delete the whole account and everything in it, write to us from the email you signed up with:',
    code: 'The code is open, so you can check all of this',
  },
  es: {
    title: 'Privacidad',
    description: 'Qué guarda Closer sobre ti, quién puede verlo, qué lee la IA y cómo borrarlo.',
    updated: 'Último cambio: 31 de diciembre de 2026',
    lead: 'Closer guarda lo que escribes para decirte qué tan cerca estás de tu meta. No muestra anuncios, no vende nada y nunca se conecta a tu banco.',
    back: 'Volver a Closer',
    switchTo: 'English',
    parts: [
      {
        id: 'keeps',
        title: 'Qué guardamos',
        items: [
          'Tu cuenta: tu nombre, tu correo y, si eliges una, una contraseña que guardamos de una forma que nadie puede volver a leer.',
          'Lo que escribes en Closer: metas, gastos, ingresos, cuentas, sus saldos y tus notas.',
          'Si activas el aviso diario: la dirección que tu navegador le dio a ese dispositivo, la hora y tu zona horaria.',
          'Si activas tu huella o tu rostro: una clave pública. Tu huella y tu rostro nunca salen de tu dispositivo.',
          'El demo no necesita cuenta. Lo que haces en él se queda en tu navegador, menos lo que le preguntas a la IA y la opinión que decidas enviar, que va sin nombre.',
        ],
      },
      {
        id: 'google',
        title: 'Si entras con Google',
        items: [
          'Google nos da tu nombre, tu correo, tu foto de perfil y la prueba de que eres tú. No pedimos nada más: ni tus contactos, ni tu correo, ni tus archivos.',
          'Lo usamos sólo para abrir tu cuenta. No lo vendemos, no lo compartimos para publicidad y no se lo damos a la IA.',
          'Puedes quitar ese permiso cuando quieras en tu cuenta de Google, en las apps conectadas a ella.',
        ],
      },
      {
        id: 'ai',
        title: 'Qué lee la IA',
        items: [
          'Lo que escribes o preguntas, la foto de un recibo si la envías, algunas de tus notas anteriores y las cifras de tu meta. Corre en Amazon Bedrock, dentro de nuestra cuenta de AWS.',
          'No guardamos la foto del recibo.',
          'Si hablas en vez de escribir, tu navegador convierte tu voz en texto, y algunos navegadores lo hacen en los servidores de su fabricante. Closer sólo recibe el texto.',
          'El extracto del banco que importas se lee en tu navegador y no se sube; sólo se guardan los registros que aceptas.',
        ],
      },
      {
        id: 'who',
        title: 'Quién puede verlo',
        items: [
          'Tú. La base de datos misma se niega a mostrarle tus filas a cualquier otro usuario.',
          'Amazon Web Services lo guarda por nosotros, en Estados Unidos. Como única persona que opera Closer, su autor podría entrar a la base de datos para arreglar un problema o borrar tu cuenta cuando lo pidas.',
          'Los servicios de alojamiento y de entrada pueden anotar la dirección de red y el navegador de una visita o una entrada, para proteger la app.',
          'Nuestros registros anotan cuánto tardó y cuánto costó cada llamada a la IA, nunca quién eres, qué escribiste ni tus montos. Para contar el límite diario guardamos un código cifrado que cambia cada día, no tu dirección.',
        ],
      },
      {
        id: 'device',
        title: 'En tu dispositivo',
        items: [
          'Closer usa el almacenamiento de tu navegador para mantener tu sesión, recordar tu idioma y tu tema, y funcionar sin conexión. No hay cookies de publicidad ni de rastreo.',
          'Cuando cierras sesión, se borra la copia de tus datos en ese dispositivo.',
        ],
      },
    ],
    contactTitle: 'Borra tu cuenta o pregúntanos algo',
    contact: 'Puedes borrar cualquier registro dentro de Closer. Para borrar la cuenta entera y todo lo que tiene, escríbenos desde el correo con el que te registraste:',
    code: 'El código es abierto: puedes comprobar todo esto',
  },
}
