# Security

Closer keeps people's money notes, so a weakness here matters.

**Found something?** Please open
[an issue](https://github.com/javierguioc/closer/issues/new) that says only «security, please contact me»,
without the details, and I'll answer with a private way to send them.
Don't test with other people's accounts; the [demo](https://closer.amplify.app/?demo) and an account
of your own are enough.

## What protects the data

- **Owner-only rows.** Every table has row-level security, and a trigger refuses entries that point at
  someone else's account ([`migrations/`](migrations)). `npm run check:rls` signs up two test users on a running backend and checks that each sees only its own.
- **The AI's daily cap.** A visitor of the demo is the address CloudFront saw, never the one a request claims
  ([`visitor.ts`](src/lib/server/visitor.ts)), and the count is one for every server. [`load/`](load/README.md) checks it with 60 calls in the same instant.
- **Links by email.** Each one works once: within the hour for a new password. The page takes the token out of the
  address as soon as it reads it ([`arrival.ts`](src/lib/arrival.ts)). Asking for a new password answers the same whether
  or not the email has an account, and choosing one signs every other device out. The first sign-in link proves the
  address is yours, so it removes a password set before that: someone who signed up with your email is left outside.
- **Google.** It asks for the name, the email and the picture, and nothing else. Google proves the email, so an
  account that already has it is joined only if the email was proven there too; if not, the person is asked for one
  sign-in by link, which leaves a stranger's password and passkeys outside. The secret lives in Amplify, never in
  `amplify.jsonc` ([`auth-config.test.ts`](tests/auth-config.test.ts)). What Closer keeps about anyone is on
  [its privacy page](https://closer.amplify.app/privacy).
- **Fingerprint or face.** The device keeps the secret and never sends it; the backend stores the public half, tied to
  this one address, so a copy of the page elsewhere gets nothing. A passkey outlives a password: on 2026-12-28 we
  tried to keep one in an account opened with somebody else's email, and it still worked after the owner chose a new
  password. So Closer only offers it once the email is proven, and signing in to an account whose email is not
  proven, or right after choosing a new password, closes every passkey it had ([`passkey.ts`](src/lib/passkey.ts)).
  Turning it on needs a sign-in from the last 24 hours, and the Goal tab lists every device that can open the account.
- **On your device.** To work without a connection, the browser keeps a copy of your own data and the changes
  that wait ([`sync.ts`](src/lib/sync.ts)). Signing out deletes both, the service worker never stores money data,
  and changes are only sent with the session of the person who made them.
- **Reminders.** A notification never carries an amount or a goal, and the push itself is empty: the push
  service only learns that a device should wake up. The server calls only the browsers' own push services,
  the route that sends answers only to the clock's key ([`clock.ts`](src/lib/server/clock.ts)), and signing out
  deletes the device's address.
- **Opinions are anonymous.** The question at the end of Today keeps the answer, the words, the language and
  whether it came from the demo or an account: never who wrote it or from where. Emails and long numbers are taken
  out of the words before they are saved, and only the server's role can read the table
  ([`opinion.ts`](src/lib/opinion.ts), [`route.ts`](src/app/api/opinion/route.ts)).
- **No bank, no real money.** Closer never asks for a bank login and never moves money. A bank's CSV is
  read in the browser and never uploaded.
- **The model can only propose.** The server validates every action it returns, and the person confirms.
- **What the AI sees.** What you type or ask, with a few of your past notes and the figures of your goal. The idea
  in «Your week» is asked for by itself, and gets only a category and up to four notes of what you bought in it,
  never an amount ([`week.ts`](src/lib/week.ts)).
- **AI routes are capped** per user, per demo visitor and for the whole demo
  ([`guard.ts`](src/lib/server/guard.ts)). The count is one for every server, in a Postgres table that only the
  server's role can reach. It holds a keyed hash that changes every day, never an address or a user id, and past
  days are deleted ([`ai-book.ts`](src/lib/server/ai-book.ts)).
- **The logs don't know you.** Each AI call writes one line: the route, how long it took, who answered, the
  tokens and the price. Never the person, their words, their amounts or their address, not even from an error
  ([`watch.ts`](src/lib/server/watch.ts)); a test looks for them.
- **Headers.** The page can call only its own origin and the backend, no site can frame it, and each
  browser permission is tied by a test to the feature that uses it
  ([`headers.ts`](src/lib/server/headers.ts)).
- **No keys in the code.** Bedrock is reached with the hosting role; secrets live in Amplify.

## Supported version

The one running at https://closer.amplify.app, which is the `main` branch.
