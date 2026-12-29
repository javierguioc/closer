// What each category is called and looks like, and the words that hint at it (English and
// Spanish, the slang of Colombia and Mexico included). The keyword guess is the offline fallback;
// with AWS, Titan embeddings decide (src/lib/ai/bedrock.ts) and learn from the user's corrections.
import type { Category, SpendCategory } from './types'

export const CATEGORY_META: Record<Category, { emoji: string; color: string; en: string; es: string }> = {
  food: { emoji: '🍽️', color: '#ff8a3d', en: 'Food', es: 'Comida' },
  transport: { emoji: '🚕', color: '#3d8bff', en: 'Transport', es: 'Transporte' },
  home: { emoji: '🏠', color: '#ff5c7a', en: 'Home', es: 'Hogar' },
  shopping: { emoji: '🛍️', color: '#e45cff', en: 'Shopping', es: 'Compras' },
  fun: { emoji: '🎉', color: '#8f6bff', en: 'Fun', es: 'Diversión' },
  health: { emoji: '💊', color: '#22c58b', en: 'Health', es: 'Salud' },
  bills: { emoji: '🧾', color: '#f5b83d', en: 'Bills', es: 'Servicios' },
  education: { emoji: '📚', color: '#2ec5d6', en: 'Learning', es: 'Aprendizaje' },
  giving: { emoji: '💛', color: '#ffd23d', en: 'Giving', es: 'Dar' },
  other: { emoji: '✨', color: '#94a3b8', en: 'Other', es: 'Otro' },
  payroll: { emoji: '👥', color: '#10b981', en: 'Payroll', es: 'Nómina' },
  software: { emoji: '💻', color: '#3d8bff', en: 'Software', es: 'Software' },
  marketing: { emoji: '📣', color: '#f5b83d', en: 'Marketing', es: 'Marketing' },
  contractors: { emoji: '🧑‍💻', color: '#8f6bff', en: 'Contractors', es: 'Contratistas' },
  taxes: { emoji: '🏛️', color: '#94a3b8', en: 'Taxes', es: 'Impuestos' },
  income: { emoji: '💰', color: '#22c55e', en: 'Income', es: 'Ingreso' },
  transfer: { emoji: '🔁', color: '#94a3b8', en: 'Transfer', es: 'Transferencia' },
  adjustment: { emoji: '📈', color: '#94a3b8', en: 'Value update', es: 'Cambio de valor' },
}

const KEYWORDS: [Category, string[]][] = [
  ['food', ['almuerzo', 'comida', 'cena', 'desayuno', 'corrientazo', 'restaurante', 'cafe', 'café', 'pizza', 'hamburguesa', 'mercado', 'supermercado', 'rappi', 'domicilio', 'tinto', 'pan', 'lunch', 'dinner', 'breakfast', 'coffee', 'groceries', 'food', 'snack', 'tacos', 'arepa', 'empanada', 'starbucks', 'mcdonald', 'd1', 'exito', 'éxito', 'ara', 'carulla', 'oxxo']],
  ['transport', ['uber', 'didi', 'taxi', 'bus', 'transmilenio', 'metro', 'gasolina', 'peaje', 'parqueadero', 'parking', 'gas', 'fuel', 'cabify', 'indriver', 'sitp', 'vuelo', 'flight', 'avion', 'avión']],
  ['home', ['arriendo', 'renta', 'rent', 'administracion', 'administración', 'hipoteca', 'mortgage', 'muebles', 'furniture', 'aseo', 'cleaning']],
  ['shopping', ['ropa', 'zapatos', 'tenis', 'camisa', 'amazon', 'mercadolibre', 'falabella', 'clothes', 'shoes', 'regalo', 'gift', 'celular', 'phone']],
  ['fun', ['cine', 'netflix', 'spotify', 'hulu', 'crunchyroll', 'deezer', 'twitch', 'streaming', 'concierto', 'fiesta', 'cerveza', 'bar', 'trago', 'rumba', 'movie', 'beer', 'party', 'game', 'juego', 'disney', 'hbo', 'youtube', 'casino', 'apuesta', 'apostando', 'loteria', 'lotería', 'lottery', 'betting', 'gambling', 'poker', 'bingo']],
  ['health', ['farmacia', 'droguería', 'drogueria', 'medicina', 'médico', 'medico', 'eps', 'gimnasio', 'gym', 'pharmacy', 'doctor', 'dentista', 'dentist']],
  ['bills', ['luz', 'agua', 'internet', 'claro', 'movistar', 'tigo', 'plan', 'factura', 'servicios', 'electricity', 'water', 'bill', 'celular plan', 'seguro', 'insurance']],
  ['education', ['curso', 'libro', 'universidad', 'colegio', 'matricula', 'matrícula', 'platzi', 'udemy', 'course', 'book', 'tuition', 'school']],
  ['payroll', ['nomina de', 'payroll', 'salaries', 'salarios', 'sueldos del equipo', 'prestaciones', 'benefits']],
  ['software', ['aws', 'gcp', 'azure', 'vercel', 'github', 'slack', 'notion', 'figma', 'google workspace', 'saas', 'hosting', 'dominio', 'domain', 'openai', 'anthropic', 'licencia', 'license']],
  ['marketing', ['ads', 'google ads', 'meta ads', 'facebook ads', 'linkedin ads', 'publicidad', 'pauta', 'campaign', 'campaña', 'influencer', 'seo', 'marketing']],
  ['contractors', ['freelancer', 'contractor', 'contratista', 'upwork', 'fiverr', 'consultor', 'consultant', 'agencia', 'agency']],
  ['taxes', ['impuesto', 'impuestos', 'iva', 'retencion', 'retención', 'dian', 'sat', 'tax', 'taxes', 'irs']],
  ['giving', ['donacion', 'donación', 'donate', 'donation', 'ofrenda', 'propina', 'tip', 'caridad', 'charity']],
]

/** A keyword guess and how sure it is (0.9 on a hit, 0.3 when nothing matches). */
export function guessCategory(text: string): { category: Category; confidence: number } {
  const t = ` ${text.toLowerCase()} `
  for (const [category, words] of KEYWORDS) {
    if (words.some((w) => new RegExp(`[^\\p{L}]${escape(w)}s?[^\\p{L}]`, 'u').test(t))) {
      return { category, confidence: 0.9 }
    }
  }
  return { category: 'other', confidence: 0.3 }
}

/** Short descriptions the embedding model compares an expense with, when the user has no
 * history yet: one «prototype» per category. */
export const CATEGORY_PROTOTYPES: Record<SpendCategory, string> = {
  food: 'food, lunch, dinner, restaurant, groceries, coffee, delivery — comida, almuerzo, mercado, domicilio',
  transport: 'transport, taxi, uber, bus, metro, fuel, parking, flight — transporte, gasolina, peaje',
  home: 'home, rent, mortgage, furniture, building fee — arriendo, administración, hogar',
  shopping: 'shopping, clothes, shoes, electronics, gifts — compras, ropa, zapatos, regalo',
  fun: 'fun, movies, streaming, concerts, bar, party, games — diversión, cine, rumba, fiesta',
  health: 'health, pharmacy, doctor, medicine, gym, dentist — salud, droguería, médico',
  bills: 'bills, electricity, water, internet, phone plan, insurance — servicios, factura, luz, agua',
  education: 'education, course, book, tuition, school — curso, libro, universidad',
  giving: 'giving, donation, charity, tip — donación, caridad, propina',
  other: 'other, miscellaneous — otro, varios',
  payroll: 'payroll, salaries, team benefits — nómina, salarios del equipo, prestaciones',
  software: 'software, SaaS subscriptions, cloud hosting, AWS, tools — software, suscripciones, nube',
  marketing: 'marketing, ads, Google Ads, Meta ads, campaigns, SEO — publicidad, pauta, campañas',
  contractors: 'contractors, freelancers, agencies, consultants — contratistas, freelancers, agencias',
  taxes: 'taxes, VAT, withholding, tax authority — impuestos, IVA, retención',
}

function escape(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}
