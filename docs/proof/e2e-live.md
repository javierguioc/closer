# End to end on the live app (2027-01-02)

`node scripts/e2e-live.mjs https://closer.amplify.app --out docs/proof/e2e-live.md` opened Chrome 159 on https://closer.amplify.app and walked
44 journeys through the demo, on a computer (1280 × 900) and a phone (390 × 844, touch), with
Amazon Bedrock answering live. It checks the figures on screen (what a transfer moves, what an
expense does to today), not only that a page loads.

**150 of 150 checks passed**, in 47 s.

| Journey | Device | Check | Result | What was seen |
|---|---|---|---|---|
| A first visit | computer | The page explains itself without JavaScript | ✅ | the pitch and the AWS services are in the HTML |
| A first visit | computer | The landing fits the screen, every control has a name | ✅ | 23 controls checked |
| A first visit | computer | Spending less moves Alex’s date before any sign-up | ✅ | $15 less a day: 92 days earlier; $25: 138 |
| A first visit | computer | One tap opens the demo as Alex | ✅ | 31.0% of the way: Down payment for my first home. $125.57 closer today. «$125.57 closer today. That is how a home gets bought: one day at a time.» |
| A first visit | computer | No errors in the browser | ✅ | console, requests and scripts clean |
| A first visit | phone | The page explains itself without JavaScript | ✅ | the pitch and the AWS services are in the HTML |
| A first visit | phone | The landing fits the screen, every control has a name | ✅ | 19 controls checked |
| A first visit | phone | Spending less moves Alex’s date before any sign-up | ✅ | $15 less a day: 92 days earlier; $25: 138 |
| A first visit | phone | One tap opens the demo as Alex | ✅ | 31.0% of the way: Down payment for my first home. $125.57 closer today. «$125.57 closer today. That is how a home gets bought: one day at a time.» |
| A first visit | phone | No errors in the browser | ✅ | console, requests and scripts clean |
| Alex logs the day | computer | A Spanish sentence becomes two expenses | ✅ | $14 in food, $9.50 in transport |
| Alex logs the day | computer | Adding them moves today by exactly what was spent | ✅ | $125.57 − $23.50 = $102.07 closer today |
| Alex logs the day | computer | A corrected category is remembered | ✅ | lunch moved to Fun; dinner came back as Fun, «Learned from your «Lunch at Rosa's diner»» |
| Alex logs the day | computer | No errors in the browser | ✅ | console, requests and scripts clean |
| Alex logs the day | phone | A Spanish sentence becomes two expenses | ✅ | $14 in food, $9.50 in transport |
| Alex logs the day | phone | Adding them moves today by exactly what was spent | ✅ | $125.57 − $23.50 = $102.07 closer today |
| Alex logs the day | phone | A corrected category is remembered | ✅ | lunch moved to Fun; dinner came back as Fun, «Learned from your «Lunch at Rosa's diner»» |
| Alex logs the day | phone | No errors in the browser | ✅ | console, requests and scripts clean |
| Logging by voice | computer | The browser lets the page use the microphone | ✅ | allowed |
| Logging by voice | computer | A spoken sentence becomes two expenses | ✅ | heard «I spent $14 on lunch and $9 on a taxi»: $14 in food, $9 in transport |
| Logging by voice | computer | No errors in the browser | ✅ | console, requests and scripts clean |
| A receipt and a shortcut | computer | A receipt photo is read to the cent | ✅ | total $17.50, food |
| A receipt and a shortcut | computer | Spending less brings the arrival date closer | ✅ | with the keyboard: 76 days earlier, then 134 |
| A receipt and a shortcut | computer | No errors in the browser | ✅ | console, requests and scripts clean |
| A receipt and a shortcut | phone | A receipt photo is read to the cent | ✅ | total $17.50, food |
| A receipt and a shortcut | phone | Spending less brings the arrival date closer | ✅ | with the keyboard: 76 days earlier, then 134 |
| A receipt and a shortcut | phone | No errors in the browser | ✅ | console, requests and scripts clean |
| Closer AI proposes, Alex confirms | computer | Nothing moves before the tap | ✅ | the proposal is on screen, every balance is the same |
| Closer AI proposes, Alex confirms | computer | Confirm moves exactly $200, net worth stays | ✅ | Everyday checking −$200, House fund savings +$200 |
| Closer AI proposes, Alex confirms | computer | An investing question gets education, not advice | ✅ | the answer ends with the disclaimer |
| Closer AI proposes, Alex confirms | computer | No errors in the browser | ✅ | console, requests and scripts clean |
| Closer AI proposes, Alex confirms | phone | Nothing moves before the tap | ✅ | the proposal is on screen, every balance is the same |
| Closer AI proposes, Alex confirms | phone | Confirm moves exactly $200, net worth stays | ✅ | Everyday checking −$200, House fund savings +$200 |
| Closer AI proposes, Alex confirms | phone | An investing question gets education, not advice | ✅ | the answer ends with the disclaimer |
| Closer AI proposes, Alex confirms | phone | No errors in the browser | ✅ | console, requests and scripts clean |
| Closer AI understands a yes, a plan and a bad night | computer | «Yes», typed, is the button: exactly $150 moves, once | ✅ | one yes moves it; a second one moves nothing |
| Closer AI understands a yes, a plan and a bad night | computer | A plan is a sum, not an expense | ✅ | «$900 is your whole room to spend for 8 days ($120 a day).» |
| Closer AI understands a yes, a plan and a bad night | computer | Someone who cannot go on gets a person to call, and no figures | ✅ | 988 and findahelpline.com, one tap away; no money in the answer |
| Closer AI understands a yes, a plan and a bad night | computer | No errors in the browser | ✅ | console, requests and scripts clean |
| Closer AI understands a yes, a plan and a bad night | phone | «Yes», typed, is the button: exactly $150 moves, once | ✅ | one yes moves it; a second one moves nothing |
| Closer AI understands a yes, a plan and a bad night | phone | A plan is a sum, not an expense | ✅ | «$900 is your whole room to spend for 8 days ($120 a day).» |
| Closer AI understands a yes, a plan and a bad night | phone | Someone who cannot go on gets a person to call, and no figures | ✅ | 988 and findahelpline.com, one tap away; no money in the answer |
| Closer AI understands a yes, a plan and a bad night | phone | No errors in the browser | ✅ | console, requests and scripts clean |
| The week, told without being asked | computer | What brought Alex closer, what pushed back, and what to try | ✅ | $821.66 closer apart from the rent; fun $95.55 over a usual week |
| The week, told without being asked | computer | Closer AI adds an idea about what was bought, and asks for it once | ✅ | «Keep the concert tickets, and have a movie night at home with friends.» |
| The week, told without being asked | computer | No errors in the browser | ✅ | console, requests and scripts clean |
| The week, told without being asked | phone | What brought Alex closer, what pushed back, and what to try | ✅ | $821.66 closer apart from the rent; fun $95.55 over a usual week |
| The week, told without being asked | phone | Closer AI adds an idea about what was bought, and asks for it once | ✅ | «Keep the concert tickets, and have a movie night at home with friends.» |
| The week, told without being asked | phone | No errors in the browser | ✅ | console, requests and scripts clean |
| The deal of the week | computer | Closer comes back to say how the last one ended, and offers the next | ✅ | kept $25.16 of $28 in transport; next, food from $117 to $90 |
| The deal of the week | computer | Accepted with a tap, it follows what is logged | ✅ | $24.53 + $14 = $38.53 of $90, day 1 of 7 |
| The deal of the week | computer | Closer AI reads the same deal | ✅ | «You’re at $38.53 of $90 in food. You have $51.47 and 7 days left, today included.» |
| The deal of the week | computer | No errors in the browser | ✅ | console, requests and scripts clean |
| The deal of the week | phone | Closer comes back to say how the last one ended, and offers the next | ✅ | kept $25.16 of $28 in transport; next, food from $117 to $90 |
| The deal of the week | phone | Accepted with a tap, it follows what is logged | ✅ | $24.53 + $14 = $38.53 of $90, day 1 of 7 |
| The deal of the week | phone | Closer AI reads the same deal | ✅ | «You’re at $38.53 of $90 in food. You have $51.47 and 7 days left, today included.» |
| The deal of the week | phone | No errors in the browser | ✅ | console, requests and scripts clean |
| What repeats every month | computer | It is found in the entries, with nothing to set up | ✅ | $1,318 a month: rent, internet, TV streaming, a music plan |
| What repeats every month | computer | Ticking two shows the money and the days they cost | ✅ | $29 a month back, $348 a year, 7 days earlier |
| What repeats every month | computer | Closer AI gives the same total | ✅ | $1,318 a month, as on screen |
| What repeats every month | computer | No errors in the browser | ✅ | console, requests and scripts clean |
| What repeats every month | phone | It is found in the entries, with nothing to set up | ✅ | $1,318 a month: rent, internet, TV streaming, a music plan |
| What repeats every month | phone | Ticking two shows the money and the days they cost | ✅ | $29 a month back, $348 a year, 7 days earlier |
| What repeats every month | phone | Closer AI gives the same total | ✅ | $1,318 a month, as on screen |
| What repeats every month | phone | No errors in the browser | ✅ | console, requests and scripts clean |
| Fixing and undoing | phone | A deleted entry gives its money back, Undo takes it again | ✅ | $9.9 back after Delete, and gone again after Undo |
| Fixing and undoing | phone | No errors in the browser | ✅ | console, requests and scripts clean |
| A day that slipped | computer | One missed day is forgiven and the streak goes on | ✅ | 18 days, then 17 with yesterday empty: «Dec 31 was forgiven. Your next free day: Jan 7.» |
| A day that slipped | computer | A second one in the same week ends it | ✅ | yesterday and two days before it, both empty: the streak starts again today, at 1 |
| A day that slipped | computer | No errors in the browser | ✅ | console, requests and scripts clean |
| A day that slipped | phone | One missed day is forgiven and the streak goes on | ✅ | 18 days, then 17 with yesterday empty: «Dec 31 was forgiven. Your next free day: Jan 7.» |
| A day that slipped | phone | A second one in the same week ends it | ✅ | yesterday and two days before it, both empty: the streak starts again today, at 1 |
| A day that slipped | phone | No errors in the browser | ✅ | console, requests and scripts clean |
| An opinion | computer | One tap at the end of Today is an answer, saved in Postgres | ✅ | 37 controls checked, filed as our own check |
| An opinion | computer | Words can follow, and it asks only once | ✅ | thanked, and gone on the next visit |
| An opinion | computer | Nobody can change an answer without its key | ✅ | a made-up key gets nothing |
| An opinion | computer | No errors in the browser | ✅ | console, requests and scripts clean |
| An opinion | phone | One tap at the end of Today is an answer, saved in Postgres | ✅ | 37 controls checked, filed as our own check |
| An opinion | phone | Words can follow, and it asks only once | ✅ | thanked, and gone on the next visit |
| An opinion | phone | Nobody can change an answer without its key | ✅ | a made-up key gets nothing |
| An opinion | phone | No errors in the browser | ✅ | console, requests and scripts clean |
| Google sign-in | computer | One tap opens Google’s own page, and Google knows Closer | ✅ | Google asks for the account; nobody signs in here |
| Google sign-in | computer | Whoever changes their mind comes back to Closer | ✅ | «Google did not sign you in», with email still there |
| Google sign-in | computer | The privacy page Google links to loads and fits | ✅ | 4 controls checked |
| Google sign-in | computer | No errors in the browser | ✅ | console, requests and scripts clean |
| Google sign-in | phone | One tap opens Google’s own page, and Google knows Closer | ✅ | Google asks for the account; nobody signs in here |
| Google sign-in | phone | Whoever changes their mind comes back to Closer | ✅ | «Google no inició tu sesión», with email still there |
| Google sign-in | phone | The privacy page Google links to loads and fits | ✅ | 4 controls checked |
| Google sign-in | phone | No errors in the browser | ✅ | console, requests and scripts clean |
| The daily reminder | phone | The demo says what it does and what it takes | ✅ | the card, the public key, and a route that answers nobody but the clock |
| The daily reminder | phone | A push wakes the phone and shows no figures | ✅ | «How was today? One line is enough: tell Closer what you spent.» |
| The daily reminder | phone | No errors in the browser | ✅ | console, requests and scripts clean |
| A bank statement | computer | What would count twice arrives unticked, with the reason | ✅ | 7 of 10 ticked; a purchase already logged, a card payment and the pay are not |
| A bank statement | computer | It adds the ticked ones, and Undo takes them all back | ✅ | Added 7. Your goal is $21.91 further away: now the number is the real one. |
| A bank statement | computer | A Colombian bank’s file is read, and never leaves the browser | ✅ | «1.254,50» in food, a pharmacy in health; no request was sent |
| A bank statement | computer | No errors in the browser | ✅ | console, requests and scripts clean |
| A bank statement | phone | What would count twice arrives unticked, with the reason | ✅ | 7 of 10 ticked; a purchase already logged, a card payment and the pay are not |
| A bank statement | phone | It adds the ticked ones, and Undo takes them all back | ✅ | Added 7. Your goal is $21.91 further away: now the number is the real one. |
| A bank statement | phone | A Colombian bank’s file is read, and never leaves the browser | ✅ | «1.254,50» in food, a pharmacy in health; no request was sent |
| A bank statement | phone | No errors in the browser | ✅ | console, requests and scripts clean |
| A family | phone | Who spends what adds up to 100 % | ✅ | Leo $517.08, Ana $511.06 |
| A family | phone | No errors in the browser | ✅ | console, requests and scripts clean |
| A startup | computer | Runway is cash divided by net burn | ✅ | $338900 ÷ $22889 = 14.8 months |
| A startup | computer | The AI CFO answers with those same figures | ✅ | «… = 14.8 months», and what each 10 % cut buys |
| A startup | computer | No errors in the browser | ✅ | console, requests and scripts clean |
| In Spanish | phone | The app speaks Spanish, numbers included | ✅ | 31,0 % del camino: Cuota inicial de mi primera casa. $ 125,57 más cerca hoy. |
| In Spanish | phone | «25 mil» is $ 25.000, in the right category | ✅ | 🍽️ Comida 🚕 Transporte 🏠 Hogar 🛍️ Compras 🎉 Diversión 💊 Salud 🧾 Servicios 📚 Aprendizaje 💛 Dar ✨ Otro 👥 Nómina 💻 Software 📣 Marketing 🧑‍💻 Contratistas 🏛️ Impuestos −$ 25.000 mercado en el Éxito |
| In Spanish | phone | No errors in the browser | ✅ | console, requests and scripts clean |
| Every screen of Alex | computer | All five tabs and the agent fit, with named controls | ✅ | Today, Activity, Insights, Wealth, Goal and Closer AI: 181 controls |
| Every screen of Alex | computer | No errors in the browser | ✅ | console, requests and scripts clean |
| Every screen of Alex | phone | All five tabs and the agent fit, with named controls | ✅ | Today, Activity, Insights, Wealth, Goal and Closer AI: 181 controls |
| Every screen of Alex | phone | No errors in the browser | ✅ | console, requests and scripts clean |
| Every screen of the family | computer | All five tabs and the agent fit, with named controls | ✅ | Today, Activity, Insights, Wealth, Goal and Closer AI: 189 controls |
| Every screen of the family | computer | No errors in the browser | ✅ | console, requests and scripts clean |
| Every screen of the family | phone | All five tabs and the agent fit, with named controls | ✅ | Today, Activity, Insights, Wealth, Goal and Closer AI: 189 controls |
| Every screen of the family | phone | No errors in the browser | ✅ | console, requests and scripts clean |
| Every screen of the startup | computer | All five tabs and the agent fit, with named controls | ✅ | Today, Activity, Insights, Wealth, Goal and Closer AI: 193 controls |
| Every screen of the startup | computer | No errors in the browser | ✅ | console, requests and scripts clean |
| Every screen of the startup | phone | All five tabs and the agent fit, with named controls | ✅ | Today, Activity, Insights, Wealth, Goal and Closer AI: 193 controls |
| Every screen of the startup | phone | No errors in the browser | ✅ | console, requests and scripts clean |
| Without a connection | computer | After one visit, Closer opens with the network cut | ✅ | the page was loaded again with no network: 31.0% of the way: Down payment for my first home |
| Without a connection | computer | It still reads a sentence and moves the goal | ✅ | «lunch 14 and uber 9.50»: food and transport, $102.07 closer today |
| Without a connection | computer | Every tab opens and Closer AI answers with its rules | ✅ | five tabs; «You kept the last one: $25.» |
| Without a connection | computer | Back online, the notice goes away by itself | ✅ | nothing to press |
| Without a connection | computer | No errors in the browser | ✅ | console, requests and scripts clean |
| Without a connection | phone | After one visit, Closer opens with the network cut | ✅ | the page was loaded again with no network: 31.0% of the way: Down payment for my first home |
| Without a connection | phone | It still reads a sentence and moves the goal | ✅ | «lunch 14 and uber 9.50»: food and transport, $102.07 closer today |
| Without a connection | phone | Every tab opens and Closer AI answers with its rules | ✅ | five tabs; «You kept the last one: $25.» |
| Without a connection | phone | Back online, the notice goes away by itself | ✅ | nothing to press |
| Without a connection | phone | No errors in the browser | ✅ | console, requests and scripts clean |
| From the demo to one of their own | computer | «Start mine» goes from the demo to the account screen, and back means the landing | ✅ | one tap; a reload no longer opens the demo |
| From the demo to one of their own | computer | No errors in the browser | ✅ | console, requests and scripts clean |
| From the demo to one of their own | phone | «Start mine» goes from the demo to the account screen, and back means the landing | ✅ | one tap; a reload no longer opens the demo |
| From the demo to one of their own | phone | No errors in the browser | ✅ | console, requests and scripts clean |
| Someone who forgot the password | computer | Asking for a new one answers the same whether or not the email has an account | ✅ | «If that email has an account, the link is on its way.» |
| Someone who forgot the password | computer | A link that signs nobody in says so and offers another | ✅ | «Ese enlace no inició tu sesión»; the address is clean again |
| Someone who forgot the password | computer | A password link opens its own screen, and the token leaves the address | ✅ | nothing to copy or leak from the address bar |
| Someone who forgot the password | computer | A fingerprint that opens no account is told so, on the address it belongs to | ✅ | «It was not completed. Try again, or sign in another way.» |
| Someone who forgot the password | computer | No errors in the browser | ✅ | console, requests and scripts clean |
| Someone who forgot the password | phone | Asking for a new one answers the same whether or not the email has an account | ✅ | «If that email has an account, the link is on its way.» |
| Someone who forgot the password | phone | A link that signs nobody in says so and offers another | ✅ | «Ese enlace no inició tu sesión»; the address is clean again |
| Someone who forgot the password | phone | A password link opens its own screen, and the token leaves the address | ✅ | nothing to copy or leak from the address bar |
| Someone who forgot the password | phone | A fingerprint that opens no account is told so, on the address it belongs to | ✅ | «It was not completed. Try again, or sign in another way.» |
| Someone who forgot the password | phone | No errors in the browser | ✅ | console, requests and scripts clean |
| The architecture page | computer | It loads and fits, in both languages | ✅ | 61 controls checked |
| The architecture page | computer | Its links lead to every feature, why AI and why Amplify | ✅ | Every feature, and who does the work · Why does Closer use AI? · Why does Closer run on AWS Amplify? |
| The architecture page | computer | No errors in the browser | ✅ | console, requests and scripts clean |
| The architecture page | phone | It loads and fits, in both languages | ✅ | 61 controls checked |
| The architecture page | phone | Its links lead to every feature, why AI and why Amplify | ✅ | Every feature, and who does the work · Why does Closer use AI? · Why does Closer run on AWS Amplify? |
| The architecture page | phone | No errors in the browser | ✅ | console, requests and scripts clean |

Not covered here: creating an account and signing in. `npm run e2e:account` walks three new people
through them on the local stack, and `npm run check:rls` checks every owner-only policy. The voice journey plays a recording into Chrome's simulated
microphone; nobody speaks in the room.
