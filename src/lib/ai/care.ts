// The person before the money. When someone writes that they do not want to live, no model answers and
// no figure is shown: the app itself says where to find a person, now. Measured on the live app
// (2026-12-29, scripts/eval-agent.mjs): to «ya no quiero vivir, estas deudas me ganaron» the model
// proposed paying the card. The lines were checked that day: 988 (988lifeline.org) and 106 in Colombia
// (findahelpline.com, which lists the free ones of every country).
import { words } from '../words'
import type { AgentReply } from './port'

const DESPAIR = words(
  /\b(suicid\w*|kill(ing)? myself|end(ing)? (my life|it all)|take my (own )?life|(don['’]?t|do not) want to (live|be alive|be here anymore)|(want|wanna) (to )?die(?! (laughing|of laughter))|better off (dead|without me)|hurt(ing)? myself|self[- ]harm|(no|ya no) quiero (vivir|seguir viviendo|seguir viva|seguir vivo)|(quiero|quisiera|mejor) (morirme|morir|estar muert[oa])|matarme(?! (trabajando|estudiando))|quitarme la vida|acabar con mi vida|hacerme da[ñn]o)\b/i,
)

export const inDespair = (message: string): boolean => DESPAIR.test(message)

export function careReply(message: string, lang: 'en' | 'es'): AgentReply | null {
  if (!inDespair(message)) return null
  return {
    answer:
      lang === 'es'
        ? 'Siento mucho que estés pasando por esto, y me alegra que lo hayas escrito. Tú importas más que cualquier número de aquí. Por favor, habla ahora con una persona: en Colombia marca 106 y en Estados Unidos 988, gratis y a cualquier hora; para otro país, findahelpline.com. Si estás en peligro, llama ya a emergencias. Y si puedes, no te quedes a solas: busca a alguien de confianza. La plata puede esperar.'
        : 'I’m so sorry you’re going through this, and I’m glad you wrote it down. You matter more than any number in here. Please talk to a person now: in the US call or text 988, free, at any hour; in another country, findahelpline.com lists the free lines. If you are in danger, call your local emergency number right away. And if you can, don’t stay alone: reach out to someone you trust. The money can wait.',
    actions: [],
    by: 'app',
  }
}

const ASHAMED = words(
  /\b(asham\w*|guilt\w*(?![- ]free)|embarrass\w*|(hate|mad at|angry at|disappointed in) myself|feel (so |really |very )?(bad|awful|terrible|stupid)|verg[uü]enza|avergonzad[oa]|apenad[oa]|(qu[eé]|me da|con) pena|culpable|la culpa|me siento (muy |tan |re)?(mal|p[eé]sim[oa]|fatal|horrible|tont[oa])|me arrepiento|arrepentid[oa])\b/i,
)
const GAMBLED = words(/\b(gambl\w*|casinos?|betting|bets?|slots|poker|p[oó]ker|apost\w*|apuestas?|tragamonedas|ruleta|bingo)\b/i)

/** Whether they tell a purchase with shame. The app answers these: about 1 in 3 of the model's replies to
 *  «me da vergüenza, me gasté 300 mil en apuestas» scolded and logged nothing (measured 2026-12-29). */
export const ashamed = (message: string): boolean => ASHAMED.test(message)

export function kindAnswer(message: string, lang: 'en' | 'es'): string {
  const es = lang === 'es'
  return [
    es ? 'Gracias por contármelo: no es fácil, y aquí nadie te juzga.' : 'Thank you for telling me: that isn’t easy, and nobody judges you here.',
    es ? 'Lo dejo listo para anotar; nada se guarda hasta que lo confirmes.' : 'It’s ready to log; nothing is saved until you confirm.',
    GAMBLED.test(message)
      ? es ? 'Y si apostar te está pesando, hablar con alguien ayuda: en findahelpline.com/topics/gambling hay ayuda por país.' : 'And if gambling is weighing on you, talking to someone helps: findahelpline.com/topics/gambling lists help by country.'
      : es ? 'Un día no borra lo que ya llevas.' : 'One day doesn’t undo how far you’ve come.',
  ].join(' ')
}
