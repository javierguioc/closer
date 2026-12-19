# Evaluation: words → entries, held-out set (2026-12-19)

`node scripts/eval-parse.mjs http://localhost:3100 --heldout --out docs/proof/eval-parse-heldout.md` sent 15 labelled sentences (20 expenses
and incomes, English and Spanish, with money words such as *25 mil*, *12k*, *40 lucas* and *1,5
millones*) to a local server running the same code with the same Bedrock model (the live app's demo allowance for the day was used up), at its `/api/ai/parse`, the way the demo does, with no past entries to learn
from. These sentences were written after the fixes, to see whether they generalize. An entry counts as right when its amount matches to the cent, its kind (expense or income)
matches, and its category matches the label.

- sentences fully right: 14/15 (93.3 %)
- amounts right: 20/20 (100.0 %)
- expense or income right: 20/20 (100.0 %)
- category right: 19/20 (95.0 %)
- answered by: bedrock; 13.3 s in all

| | Sentence | Result |
| --- | --- | --- |
| ✓ | brunch with friends 32 and a cab home 14 (en) | 32 food: ✓ · 14 transport: ✓ |
| ✓ | water bill 41.20 (en) | 41.2 bills: ✓ |
| ✓ | dentist 90 and vitamins 17.50 (en) | 90 health: ✓ · 17.5 health: ✓ |
| ✓ | concert tickets 75 (en) | 75 fun: ✓ |
| ✗ | a jacket 89.99 and a birthday gift 30 (en) | 89.99 shopping: ✓ · 30 shopping: category giving ✗ |
| ✓ | tipped the delivery guy 5 (en) | 5 giving: ✓ |
| ✓ | freelance invoice paid 850 (en) | 850 income: ✓ |
| ✓ | domicilio de rappi 38 mil (es) | 38000 food: ✓ |
| ✓ | parqueadero 8 mil y taxi 15 mil (es) | 8000 transport: ✓ · 15000 transport: ✓ |
| ✓ | medicamentos 62 mil (es) | 62000 health: ✓ |
| ✓ | factura del celular 55 mil (es) | 55000 bills: ✓ |
| ✓ | me consignaron el sueldo 3,8 millones (es) | 3800000 income: ✓ |
| ✓ | matrícula de la universidad 2 millones (es) | 2000000 education: ✓ |
| ✓ | un corrientazo 15 mil y una gaseosa 4 mil (es) | 15000 food: ✓ · 4000 food: ✓ |
| ✓ | regalé 50 mil para la colecta (es) | 50000 giving: ✓ |

Labels are one reasonable answer: a gym can be *health* or *fun*, and a miss here is often a
judgement call. The user fixes a category with one tap, and Closer learns that correction for next
time (Titan embeddings, nearest to the user's own past entries first).
