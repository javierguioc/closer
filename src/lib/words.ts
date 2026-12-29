// Matching whole words the way people type them. In JavaScript `\b` only knows a–z, so a rule that
// ends in an accent never matches: «gané 500 mil» was not «gan[eé]\b» and was logged as an expense.

const LETTER = String.raw`[\p{L}\p{N}_]`
const EDGE = `(?:(?<=${LETTER})(?!${LETTER})|(?<!${LETTER})(?=${LETTER}))`

/** The same pattern with every `\b` read as the edge of a word in any alphabet, accents included. */
export function words(pattern: RegExp): RegExp {
  return new RegExp(pattern.source.replaceAll(String.raw`\b`, EDGE), pattern.flags.includes('u') ? pattern.flags : `${pattern.flags}u`)
}

/** Verbs that leave no doubt that money came in: «gané», «me pagó Juan», «mom sent me». */
const RECEIVED = words(
  /\b(gan[eé]|ganamos|cobr[eé]|recib[ií]|recibimos|vend[ií]|vendimos|vendiendo|me (pag[oó]|pagaron|dio|dieron|regal[oó]|regalaron|mand[oó]|mandaron|envi[oó]|enviaron|consign[oó]|consignaron|transfiri[oó]|transfirieron|deposit[oó]|depositaron|devolvi[oó]|devolvieron|reembols[oó]|reembolsaron)|paid me|got paid|sent me|gave me|earned|received|sold|refund(ed)?)\b/i,
)
/** Words that go with money that came in, but not always: a freelancer can also be paid. */
const INCOME = words(
  /\b(pago de|salario|sueldo|quincena|n[oó]mina|ingresos?|ingres[oó]|venta|reembolso|devoluci[oó]n|freelance|bonus|bono|prima|aguinaldo|paycheck|salary|wages?|income|dividends?|dividendos?|interest|intereses|cashback)\b/i,
)
/** Words that say it went out: «pagué», «I bought», a bill that arrived. */
const SPENT = words(/\b(pagu[eé]|pagamos|gast[eé]|gastamos|compr[eé]|compramos|don[eé]|invit[eé]|spent|bought|(?<!got )paid(?! me)|donated|tipped|factura|bill)\b/i)

/** Money that surely came in, with nothing in the sentence saying it went out. */
export const surelyReceived = (text: string): boolean => RECEIVED.test(text) && !SPENT.test(text)
/** Money that surely went out already: «I bought», «pagué». */
export const surelySpent = (text: string): boolean => SPENT.test(text)
/** Whether the sentence has any word an income goes with. Without one, «income» is a misreading. */
export const mentionsIncome = (text: string): boolean => RECEIVED.test(text) || INCOME.test(text)
/** The rules' own answer, when no model reads the sentence. */
export const soundsLikeIncome = (text: string): boolean => mentionsIncome(text) && !SPENT.test(text)

const YES = /^\s*(?:yes|yep|yeah|sure|ok(?:ay|ey)?|confirm(?:ed)?|i confirm|do it|go ahead|s[ií]|dale|hazlo|listo|confirmo|de una|claro)(?:[\s,.!]+(?:yes|please|do it|go ahead|confirm|i confirm|s[ií]|por favor|hazlo|dale|confirmo|claro))*[\s.!]*$/iu
/** A bare «yes», «sí, hazlo»: the answer to a proposal, and nothing else. */
export const isYes = (message: string): boolean => YES.test(message)
/** What the app writes before an earlier reply whose proposal the user already confirmed. */
export const SETTLED = '[confirmed]'
