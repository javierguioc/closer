# A new person's first day (2026-12-28)

`npm run e2e:account -- --flow=all` created 9 new accounts through the screens, on the Amplify local
stack (the same Postgres, sign-in and row-level security that `deploy` ships), used Closer as each person
would, and deleted them at the end. Amounts are typed key by key, the way each one writes them.

**76 of 76 checks passed**, in 205 s.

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

## Marta, in Spanish, who asks to be reminded and gets one real notification

| Check | Result | What was seen |
|---|---|---|
| Creates the account and a goal | ✅ | 2,0 % del camino: El viaje de mi vida. $ 100 más cerca hoy. |
| Asks to be reminded around 9 p.m. | ✅ | Listo Closer te avisará hacia las 9 p. m., sólo si no has registrado. (fcm.googleapis.com) |
| Nobody without the clock’s key can set it off | ✅ | the route answers 404 |
| The hour comes with nothing logged: one notification, through the real push service | ✅ | «¿Cómo te fue hoy? Una línea basta: cuéntale a Closer qué gastaste.», once |
| Logs her lunch: the next time the hour comes, silence | ✅ | already logged today: no notification |
| Moves it to 7 a.m. and reloads: it stays | ✅ | one reminder, at 7 a.m. |
| Signs out: the next person on this phone gets nothing of hers | ✅ | no subscription in the browser, no row in the cloud |
| No script errors | ✅ |  |

## Nora, in Spanish, who forgets the password, and Sam, who never wants one

| Check | Result | What was seen |
|---|---|---|
| Creates the account and a goal | ✅ | 26,7 % del camino: El viaje de mi vida. $ 200.000 más cerca hoy. |
| On the phone the password does not come back to mind: asks for a new one | ✅ | «Si ese correo tiene cuenta, el enlace va en camino.»; the email: «Restablece tu contraseña» |
| The link opens the new password screen, and leaves the address clean | ✅ | ?lang=es |
| Saves it and signs in: the goal is there | ✅ | 26,7 % del camino: El viaje de mi vida. $ 200.000 más cerca hoy. |
| The computer that was signed in is out, and the old password is refused | ✅ | Correo o contraseña incorrectos. |
| The same link again offers another one | ✅ | Ese enlace ya no sirve. Pide uno nuevo. |
| An email with no account gets the same answer | ✅ | Si ese correo tiene cuenta, el enlace va en camino. |
| Signs in with a link instead, on another phone: the goal is there | ✅ | «Tu enlace de inicio de sesión», opened in another browser: 26,7 % del camino: El viaje de mi vida. $ 200.000 más cerca hoy. |
| The link took the password’s place, as the screen said; creating one again works | ✅ | 26,7 % del camino: El viaje de mi vida. $ 200.000 más cerca hoy. |
| Sam, new, comes in with a link and no password, in English | ✅ | «Your sign-in link» opens the first question: the goal |
| A link that signs nobody in says so | ✅ | That link did not sign you in |
| No script errors | ✅ |  |

## Leo, in Spanish, who opens Closer with a fingerprint

| Check | Result | What was seen |
|---|---|---|
| Creates the account and a goal | ✅ | 26,7 % del camino: El viaje de mi vida. $ 200.000 más cerca hoy. |
| Closer asks first whether the email is really theirs | ✅ | «Verifica tu correo electrónico», and back on the same card |
| Turns it on: the device is on the list | ✅ | Windows · desde el 28 de dic de 2026 |
| Turning it on twice changes nothing | ✅ | Este dispositivo ya está activado. |
| Signs out and comes back with the finger, typing nothing: the goal is there | ✅ | 26,7 % del camino: El viaje de mi vida. $ 200.000 más cerca hoy. |
| Another finger does not open it | ✅ | No se completó. |
| A phone that never turned it on does not open it either | ✅ | No se completó. |
| Chooses a new password on the phone: the list is empty there | ✅ | no devices |
| The computer’s fingerprint is closed too, and the screen says what to do | ✅ | Este dispositivo ya no puede abrir una cuenta. |
| Turns it on in the phone and takes it away: the finger stops working | ✅ | Este dispositivo ya no puede abrir una cuenta. |
| No script errors | ✅ |  |

## Eli, in English, who tries the demo first and then wants their own

| Check | Result | What was seen |
|---|---|---|
| In the family demo, «Start mine» opens the account screen | ✅ | the address no longer opens the demo |
| Creates it: the app says whose it is, and starts with a family | ✅ | Your account: Eli’s email; «For my family» already picked |
| Sets the goal; the demo is nowhere, not even after a reload | ✅ | 10.2% of the way: My own home. $100 closer today. |
| Looks at the demo again: «Start mine» goes back to their own, with nothing to type | ✅ | 10.2% of the way: My own home. $100 closer today. |
| The Goal tab says whose account it is; signing out works | ✅ | back on the landing |
| Taps «Sign out» and reloads before the server answers: out all the same | ✅ | the account screen, twice |
| From the reminder card in the demo there is a way in too | ✅ | the account screen |
| No script errors | ✅ |  |
