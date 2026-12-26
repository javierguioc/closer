# A new person's first day (2026-12-26)

`npm run e2e:account -- --flow=all` created 5 new accounts through the screens, on the Amplify local
stack (the same Postgres, sign-in and row-level security that `deploy` ships), used Closer as each person
would, and deleted them at the end. Amounts are typed key by key, the way each one writes them.

**37 of 37 checks passed**, in 79 s.

## Ana and Leo, in Spanish and pesos, writing amounts with dots

| Check | Result | What was seen |
|---|---|---|
| Creates the account | ✅ |  |
| Sets a family goal: «90.000.000», «12.500.000» saved, «6.000.000» a month | ✅ | 14,1 % del camino: Mi casa propia. $ 200.000 más cerca hoy. |
| Logs what each one spent and today moves | ✅ | 14,0 % del camino: Mi casa propia. $ 97.000 más cerca hoy. |
| Sees who spends what | ✅ | $ 85.000 · 83%, $ 18.000 · 17% |
| Adds three accounts with dots in the amounts | ✅ | Ahorros $ 2.500.000 · Efectivo $ 120.000 · Tarjeta −$ 800.000; net worth $ 1.820.000 |
| Signs out; a wrong password is refused in Spanish | ✅ | Correo o contraseña incorrectos. |
| Leo opens the same account on a phone: everything is there | ✅ | 14,0 % del camino: Mi casa propia. $ 97.000 más cerca hoy. |
| No script errors | ✅ |  |

## Maya, in English and dollars, writing amounts with commas and cents

| Check | Result | What was seen |
|---|---|---|
| Creates the account on a phone | ✅ |  |
| Sets a trip: «5,000», «1,250.50» saved, «3,000» a month | ✅ | 27.0% of the way: The trip of my life. $100 closer today. |
| Marks a day without spending | ✅ | Quiet day logged |
| Adds two accounts and moves «1,000.25» between them | ✅ | Bank $1,501 · Trip fund $2,000; net worth still $3,501 |
| Corrects an expense to «1,234.50» | ✅ | 2.3% of the way: The trip of my life. $1,135 further today. |
| Reloads: still signed in, nothing lost | ✅ | 2.3% of the way: The trip of my life. $1,135 further today. |
| Signs out; the same email cannot open a second account | ✅ | That email already has an account. Sign in. |
| No script errors | ✅ |  |

## Sam, founder, in English, asking how long the cash lasts

| Check | Result | What was seen |
|---|---|---|
| Creates the account | ✅ |  |
| Sets 18 months of runway with «250,000» in the bank and «12,500» of MRR | ✅ | Runway |
| Logs salaries and servers: the runway answers | ✅ | 10.7 months of runway, goal 18. Net burn: $20,400/mo. |
| Comes back on a phone: the company is there | ✅ | 10.7 months of runway, goal 18. Net burn: $20,400/mo. |
| No script errors | ✅ |  |

## Nora, in English, who logs her day in the subway, with no signal

| Check | Result | What was seen |
|---|---|---|
| Creates the account, a goal and an account to pay from | ✅ | 22.0% of the way: The trip of my life. $100 closer today. |
| Loses the signal and logs «lunch 14» and «taxi 9» | ✅ | 21.5% of the way: The trip of my life. $77 closer today. |
| Closes the page and opens it again, still with no signal | ✅ | 21.5% of the way: The trip of my life. $77 closer today. Bank $477 |
| Cannot sign out without a connection, so nothing is lost | ✅ | Signing out needs a connection. |
| Meanwhile her computer knows nothing of it | ✅ | 22.0% of the way: The trip of my life. $100 closer today. |
| The signal is back: it saves both by itself | ✅ | You are back online: 2 changes saved. |
| Her computer shows them, once each | ✅ | 21.5% of the way: The trip of my life. $77 closer today. One lunch, one taxi. |
| Signs out: this phone keeps nothing of hers | ✅ | no copy and no queue left in the browser |
| No script errors | ✅ |  |

## Rosa, in English, who brings her bank statement and accepts a deal of the week

| Check | Result | What was seen |
|---|---|---|
| Creates the account and a goal of «8,000» | ✅ | 7.2% of the way: The trip of my life. $80 closer today. |
| With no history there is no deal to offer | ✅ | the card stays away |
| Imports four weeks of her bank: a usual week of food is $140 | ✅ | A usual week of food costs you $140. Keep this one to $110. |
| Accepts it and logs a lunch | ✅ | $14 of $110 in food |
| Opens her phone: the same deal is running | ✅ | $14 of $110 in food; $96 left for 7 days. |
| Drops it on the phone; on the computer it is gone too | ✅ | the next offer is on both screens |
| No script errors | ✅ |  |
