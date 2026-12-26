# Evaluation: words → entries, the way people type, held-out set (2026-12-26)

`node scripts/eval-parse.mjs https://closer.amplify.app --fresh --out docs/proof/eval-parse-fresh.md` sent 20 labelled sentences (20 expenses
and incomes, English and Spanish, with money words such as *25 mil*, *12k*, *40 lucas* and *1,5
millones*) to the live app's `/api/ai/parse`, the way the demo does, with no past entries to learn
from. An entry counts as right when its amount matches to the cent, its kind (expense or income)
matches, and its category matches the label.

- sentences fully right: 19/20 (95.0 %)
- amounts right: 20/20 (100.0 %)
- expense or income right: 20/20 (100.0 %)
- category right: 19/20 (95.0 %)
- names kept in the note: 10/10
- answered by: bedrock, 2 fell back to the rules engine; 19.1 s in all

| | Sentence | Result |
| --- | --- | --- |
| ✓ | me comi una hamburguesa 28 mil (es) | 28000 food: ✓ |
| ✓ | llené el tanque 120.000 (es) | 120000 transport: ✓ |
| ✓ | me entró la quincena 1.900.000 (es) | 1900000 income: ✓ |
| ✓ | cobré el arriendo del apto 1.100.000 (es) | 1100000 income: ✓ |
| ✓ | 5 pasajes a 3.200 cada uno (es) | 16000 transport: ✓ |
| ✗ | corte de pelo 30 lucas (es) | 30000 other: category health ✗ |
| ✓ | la muela me salió en 250 mil (es) | 250000 health: ✓ |
| ✓ | audifonos nuevos 180mil (es) | 180000 shopping: ✓ |
| ✓ | recarga del cel 20 mil (es) | 20000 bills: ✓ |
| ✓ | envié 80 mil a mi abuela (es) | 80000 giving: ✓ |
| ✓ | arrendo 950 mil y mercdo 210 mil (es) | 950000 home: ✓ · 210000 food: ✓ |
| ✓ | ya casi llego? (es) | nothing to add ✓ |
| ✓ | grabbed tacos w the guys 18.40 (en) | 18.4 food: ✓ |
| ✓ | train tix 27 (en) | 27 transport: ✓ |
| ✓ | sold some old books 35 (en) | 35 income: ✓ |
| ✓ | tax refund came in 640 (en) | 640 income: ✓ |
| ✓ | hulu 9.99 n phone bill 45 (en) | 9.99 fun: ✓ · 45 bills: ✓ |
| ✓ | 3 t shirts at 15 each (en) | 45 shopping: ✓ |
| ✓ | antibiotics 22 (en) | 22 health: ✓ |
| ✓ | no spending today! (en) | nothing to add ✓ |

Labels are one reasonable answer: a gym can be *health* or *fun*, and a miss here is often a
judgement call. The user fixes a category with one tap, and Closer learns that correction for next
time (Titan embeddings, nearest to the user's own past entries first).
