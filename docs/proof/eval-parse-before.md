# Evaluation: words → entries (2026-12-19)

`node scripts/eval-parse.mjs https://closer.amplify.app --out docs/proof/eval-parse.md` sent 25 labelled sentences (42 expenses
and incomes, English and Spanish, with money words such as *25 mil*, *12k*, *40 lucas* and *1,5
millones*) to the live app's `/api/ai/parse`, the way the demo does, with no past entries to learn
from. An entry counts as right when its amount matches to the cent, its kind (expense or income)
matches, and its category matches the label.

- sentences fully right: 19/25 (76.0 %)
- amounts right: 40/42 (95.2 %)
- expense or income right: 39/42 (92.9 %)
- category right: 35/42 (83.3 %)
- answered by: bedrock; 23.2 s in all

| | Sentence | Result |
| --- | --- | --- |
| ✓ | lunch 14 and uber 9.50 on my card (en) | 14 food: ✓ · 9.5 transport: ✓ |
| ✓ | groceries 62.30 and gas 40 (en) | 62.3 food: ✓ · 40 transport: ✓ |
| ✓ | netflix 15.99, spotify 11.99 and the gym 35 (en) | 15.99 fun: ✓ · 11.99 fun: ✓ · 35 health: ✓ |
| ✗ | rent 1450 (en) | 1450 home: category bills ✗ |
| ✓ | electricity bill 84 and internet 55 (en) | 84 bills: ✓ · 55 bills: ✓ |
| ✓ | pharmacy 23.40 and a doctor visit 60 (en) | 23.4 health: ✓ · 60 health: ✓ |
| ✗ | two movie tickets 28 and popcorn 9 (en) | 28 fun: ✓ · 9 food: category fun ✗ |
| ✓ | new sneakers 120 (en) | 120 shopping: ✓ |
| ✓ | online course 49 and a book 18 (en) | 49 education: ✓ · 18 education: ✓ |
| ✗ | donated 25 to the food bank (en) | 25 giving: kind income ✗  |
| ✓ | got paid 3200 salary (en) | 3200 income: ✓ |
| ✓ | coffee 4.50, parking 6 and a sandwich 8.75 (en) | 4.5 food: ✓ · 6 transport: ✓ · 8.75 food: ✓ |
| ✓ | almuerzo 25 mil y uber 12k (es) | 25000 food: ✓ · 12000 transport: ✓ |
| ✗ | mercado en el éxito 180 mil (es) | 180000 food: category shopping ✗ |
| ✓ | arriendo 1,2 millones y administración 250 mil (es) | 1200000 home: ✓ · 250000 home: ✓ |
| ✓ | tinto 3 mil y empanada 2.500 (es) | 3000 food: ✓ · 2500 food: ✓ |
| ✓ | gasolina 90 mil y peaje 12 mil (es) | 90000 transport: ✓ · 12000 transport: ✓ |
| ✓ | recibo de la luz 95 mil y el internet 80 mil (es) | 95000 bills: ✓ · 80000 bills: ✓ |
| ✗ | droguería 35 mil (es) | 35000 health: category shopping ✗ |
| ✓ | cine 40 lucas (es) | 40000 fun: ✓ |
| ✓ | me pagaron el freelance 1,5 millones (es) | 1500000 income: ✓ |
| ✓ | unos tenis 220 mil y una camisa 60 mil (es) | 220000 shopping: ✓ · 60000 shopping: ✓ |
| ✗ | tacos 85 pesos y el metro 5 (es) | 85 food: amount ✗  · 5 transport: amount ✗  |
| ✓ | curso de inglés 150 mil (es) | 150000 education: ✓ |
| ✓ | le di 20 mil a la fundación (es) | 20000 giving: ✓ |

Labels are one reasonable answer: a gym can be *health* or *fun*, and a miss here is often a
judgement call. The user fixes a category with one tap, and Closer learns that correction for next
time (Titan embeddings, nearest to the user's own past entries first).
