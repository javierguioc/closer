# Evaluation: words → entries, the way people type (2026-12-26)

`node scripts/eval-parse.mjs https://closer.amplify.app --messy --out docs/proof/eval-parse-messy.md` sent 28 labelled sentences (28 expenses
and incomes, English and Spanish, with money words such as *25 mil*, *12k*, *40 lucas* and *1,5
millones*) to the live app's `/api/ai/parse`, the way the demo does, with no past entries to learn
from. An entry counts as right when its amount matches to the cent, its kind (expense or income)
matches, and its category matches the label.

- sentences fully right: 28/28 (100.0 %)
- amounts right: 28/28 (100.0 %)
- expense or income right: 28/28 (100.0 %)
- category right: 28/28 (100.0 %)
- answered by: bedrock, 3 fell back to the rules engine; 17.5 s in all

| | Sentence | Result |
| --- | --- | --- |
| ✓ | almorse 18mil (es) | 18000 food: ✓ |
| ✓ | uber 12.500 y unas papitas 3.800 (es) | 12500 transport: ✓ · 3800 food: ✓ |
| ✓ | me gaste como 40 mil en el d1 (es) | 40000 food: ✓ |
| ✓ | gané 500 mil vendiendo la bici (es) | 500000 income: ✓ |
| ✓ | recibí 200 mil de mi mamá (es) | 200000 income: ✓ |
| ✓ | vendí el celular viejo en 350 mil (es) | 350000 income: ✓ |
| ✓ | me pagó juan los 80 mil que me debía (es) | 80000 income: ✓ |
| ✓ | cobré 1.200.000 del freelance y pagué 90 mil de luz (es) | 1200000 income: ✓ · 90000 bills: ✓ |
| ✓ | ps pagué el arriendo 1.350.000 (es) | 1350000 home: ✓ |
| ✓ | 25 lks en polas con los parceros (es) | 25000 fun: ✓ |
| ✓ | le puse 50 mil de gasolina a la moto (es) | 50000 transport: ✓ |
| ✓ | me regalaron 100 mil de cumpleaños (es) | 100000 income: ✓ |
| ✓ | 2 empanadas a 2500 cada una (es) | 5000 food: ✓ |
| ✓ | medio millon en el mercado del mes (es) | 500000 food: ✓ |
| ✓ | cuanto me falta para la meta? (es) | nothing to add ✓ |
| ✓ | hoy no gasté nada (es) | nothing to add ✓ |
| ✓ | starbuks 6.75 (en) | 6.75 food: ✓ |
| ✓ | $14.20 chipotle (en) | 14.2 food: ✓ |
| ✓ | ubr to the airport 34 (en) | 34 transport: ✓ |
| ✓ | split dinner w sam, my half was 22 (en) | 22 food: ✓ |
| ✓ | 2 coffees at 4 each (en) | 8 food: ✓ |
| ✓ | spent like 60 bucks at target (en) | 60 shopping: ✓ |
| ✓ | 1,250 rent (en) | 1250 home: ✓ |
| ✓ | mom sent me 100 (en) | 100 income: ✓ |
| ✓ | sold my old bike for 150 (en) | 150 income: ✓ |
| ✓ | refund from amazon 32.99 (en) | 32.99 income: ✓ |
| ✓ | gas 45 n snacks 7 (en) | 45 transport: ✓ · 7 food: ✓ |
| ✓ | how am I doing? (en) | nothing to add ✓ |

Labels are one reasonable answer: a gym can be *health* or *fun*, and a miss here is often a
judgement call. The user fixes a category with one tap, and Closer learns that correction for next
time (Titan embeddings, nearest to the user's own past entries first).
