# What the AI adds: the same sentences with and without the model (2026-12-29)

`scripts/eval-parse.mjs` sent its four sets of labelled sentences twice, on the same day: to Closer running on a
laptop with `AI_PROVIDER=local` (rules alone, no model) and to the live app, https://closer.amplify.app (Amazon
Nova Lite, with the rules behind it). A sentence is right only when every amount, every kind (expense or income)
and every category matches its label.

| Set | Sentences | Rules alone | Live app |
| --- | --- | --- | --- |
| Everyday sentences | 25 | 20 | 24 |
| Everyday, written after the fixes | 15 | 5 | 14 |
| Slang, typos and shorthand | 28 | 18 | 28 |
| Slang and typos, written after the fixes | 20 | 9 | 19 |
| **All** | **88** | **52** | **85** |

Five of the live app's answers came from the rules: they step in when the model fails or finds nothing to log. The
rules read almost every amount; what they miss is meaning, such as that a *jacket* is shopping or that *polas* are a
night out. "Written after the fixes" means after the model's fixes of 2026-12-26.

To repeat it: start the app with `AI_PROVIDER=local npm run dev`, then
`node scripts/eval-parse.mjs http://localhost:3000` and the same with `--heldout`, `--messy` and `--fresh`.

## Every sentence that either one missed

| Sentence | Rules alone | Live app |
| --- | --- | --- |
| two movie tickets 28 and popcorn 9 (en) | 28 fun: ✓ · 9 food: category other ✗ | 28 fun: ✓ · 9 food: category fun ✗ |
| new sneakers 120 (en) | 120 shopping: category other ✗ | 120 shopping: ✓ |
| donated 25 to the food bank (en) | 25 giving: category food ✗ | 25 giving: ✓ |
| coffee 4.50, parking 6 and a sandwich 8.75 (en) | 4.5 food: ✓ · 6 transport: ✓ · 8.75 food: category other ✗ | 4.5 food: ✓ · 6 transport: ✓ · 8.75 food: ✓ |
| le di 20 mil a la fundación (es) | 20000 giving: category other ✗ | 20000 giving: ✓ |
| brunch with friends 32 and a cab home 14 (en) | 32 food: category other ✗ · 14 transport: category other ✗ | 32 food: ✓ · 14 transport: ✓ |
| dentist 90 and vitamins 17.50 (en) | 90 health: ✓ · 17.5 health: category other ✗ | 90 health: ✓ · 17.5 health: ✓ |
| concert tickets 75 (en) | 75 fun: category other ✗ | 75 fun: ✓ |
| a jacket 89.99 and a birthday gift 30 (en) | 89.99 shopping: category other ✗ · 30 shopping: ✓ | 89.99 shopping: ✓ · 30 shopping: category giving ✗ |
| tipped the delivery guy 5 (en) | 5 giving: category other ✗ | 5 giving: ✓ |
| freelance invoice paid 850 (en) | 850 income: kind expense ✗  | 850 income: ✓ |
| medicamentos 62 mil (es) | 62000 health: category other ✗ | 62000 health: ✓ |
| factura del celular 55 mil (es) | 55000 bills: category shopping ✗ | 55000 bills: ✓ |
| un corrientazo 15 mil y una gaseosa 4 mil (es) | 15000 food: ✓ · 4000 food: category other ✗ | 15000 food: ✓ · 4000 food: ✓ |
| regalé 50 mil para la colecta (es) | 50000 giving: category other ✗ | 50000 giving: ✓ |
| almorse 18mil (es) | 18000 food: category other ✗ | 18000 food: ✓ |
| uber 12.500 y unas papitas 3.800 (es) | 12500 transport: ✓ · 3800 food: category other ✗ | 12500 transport: ✓ · 3800 food: ✓ |
| 25 lks en polas con los parceros (es) | 25000 fun: category other ✗ | 25000 fun: ✓ |
| medio millon en el mercado del mes (es) | 500000 food: amount ✗ (got nothing)  | 500000 food: ✓ |
| starbuks 6.75 (en) | 6.75 food: category other ✗ | 6.75 food: ✓ |
| $14.20 chipotle (en) | 14.2 food: category other ✗ | 14.2 food: ✓ |
| ubr to the airport 34 (en) | 34 transport: category other ✗ | 34 transport: ✓ |
| split dinner w sam, my half was 22 (en) | 22 food: category other ✗ | 22 food: ✓ |
| spent like 60 bucks at target (en) | 60 shopping: category other ✗ | 60 shopping: ✓ |
| gas 45 n snacks 7 (en) | 45 transport: category food ✗ · 7 food: amount ✗ (got nothing)  | 45 transport: ✓ · 7 food: ✓ |
| llené el tanque 120.000 (es) | 120000 transport: category other ✗ | 120000 transport: ✓ |
| 5 pasajes a 3.200 cada uno (es) | 16000 transport: category other ✗ | 16000 transport: ✓ |
| corte de pelo 30 lucas (es) | 30000 other: ✓ | 30000 other: category health ✗ |
| la muela me salió en 250 mil (es) | 250000 health: category other ✗ | 250000 health: ✓ |
| audifonos nuevos 180mil (es) | 180000 shopping: category other ✗ | 180000 shopping: ✓ |
| recarga del cel 20 mil (es) | 20000 bills: category other ✗ | 20000 bills: ✓ |
| envié 80 mil a mi abuela (es) | 80000 giving: category other ✗ | 80000 giving: ✓ |
| arrendo 950 mil y mercdo 210 mil (es) | 950000 home: category other ✗ · 210000 food: category other ✗ | 950000 home: ✓ · 210000 food: ✓ |
| train tix 27 (en) | 27 transport: category other ✗ | 27 transport: ✓ |
| hulu 9.99 n phone bill 45 (en) | 9.99 fun: category shopping ✗ · 45 bills: amount ✗ (got nothing)  | 9.99 fun: ✓ · 45 bills: ✓ |
| 3 t shirts at 15 each (en) | 45 shopping: category other ✗ | 45 shopping: ✓ |
| antibiotics 22 (en) | 22 health: category other ✗ | 22 health: ✓ |
