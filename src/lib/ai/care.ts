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
