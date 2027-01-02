# Deploying Closer on AWS

Closer runs on **AWS Amplify Gen 3** (hosting, Postgres, sign-in, Data API) on the **Basic plan
($0)**, with **Amazon Bedrock** for the AI. A person or a coding agent can follow these steps;
each says what it changes.

## 0. Once per machine

| Need | Check | Get it |
|---|---|---|
| Node.js 22.12+ | `node --version` | nodejs.org |
| AWS CLI 2.44+ (has `aws amplifygen3`) | `aws amplifygen3 help` | the official installer from AWS |
| Docker (for the local stack) | `docker info` | Docker Desktop |
| An AWS account, signed in | `aws amplifygen3 app list` | `aws login` |

The coding-agent skill the project was built with: `aws agent-toolkit add-skill --skill-name aws-amplify`.

## 1. Local, with the real backend (no AWS account needed)

```bash
npm install
npm run local            # aws amplifygen3 local run: Postgres + sign-in in Docker, migrations, dev server
```

It prints the dev server's port; open it, create an account, set a goal. To check that each user
sees only their own rows (two throwaway users, deleted afterwards):

```bash
npm run check:rls        # reads the local endpoint from amplify.local.json
```

AI on your machine: `cp .env.example .env.local`, set `AI_PROVIDER=bedrock` after `aws login`
(the default `local` uses the offline rules engine).

## 2. Preview on AWS

```bash
npm run deploy:preview   # aws amplifygen3 deploy → prints the preview URL
```

The first deploy with a backend waits while its database is created (minutes, up to an hour).
`migrations/` are applied before the new version goes live.

## 3. Connect Bedrock (once)

```bash
aws amplifygen3 integration connect bedrock --name closer_ai --app closer --env preview --env production
aws amplifygen3 var set AI_MODEL_ID us.amazon.nova-lite-v1:0 -e preview -e production
aws amplifygen3 var set AI_PROVIDER bedrock -e preview -e production
npm run deploy:preview
```

Open the Bedrock console's model catalog once and run Nova Lite and Titan Text Embeddings v2 in
the playground, so the account has access before the app calls them.

**Spend guard.** The AI routes cap calls per user and per demo visitor each day (`AI_USER_DAILY`,
`AI_DEMO_DAILY`, `AI_DEMO_GLOBAL_DAILY`). The per-visitor demo cap keys on
`cloudfront-viewer-address`, which CloudFront writes over anything the client sends (an IPv6 one counts by its /64
network); the global demo cap stays above it for someone with many real addresses. The count lives in Postgres (`take_ai_call`), so it holds
however many servers are running; if the database does not answer in 4 s, each server counts on its own, up to a tenth of the cap,
and logs `ai_count`.

**The owner's key.** Live checks, evaluations and the video's recording should not spend the
visitors' allowance. A request with the header `x-closer-owner` equal to the secret
`CLOSER_OWNER_KEY` (32 characters or more, compared in constant time) skips the visitors' caps and
gets its own, `AI_OWNER_DAILY` (default 1,000), so a leaked key still can't run up a bill. Without
the secret there is no owner. Create one and keep it only in the git-ignored `.env.owner.local`:

```bash
node -e "require('fs').writeFileSync('.env.owner.local', 'CLOSER_OWNER_KEY=' + require('crypto').randomBytes(32).toString('base64url') + '\n')"
node -e "process.stdout.write(require('fs').readFileSync('.env.owner.local','utf8').trim().split('=')[1])" \
  | aws amplifygen3 var set CLOSER_OWNER_KEY --secret --env preview --env production
npm run release
```

`npm run smoke:ai`, `scripts/eval-parse.mjs` and `video/record.mjs` read it (`scripts/owner-key.mjs`)
and send it only to Closer's own URLs.

**Sign in with Google.** `amplify.jsonc` names our Google client, so an app of your own needs its own, or none:
to go without Google, delete the two `socialProviders` blocks (a deploy is refused while a secret they name has no
value) and the button in `src/components/auth.tsx`. To have it, in the [Google Cloud console](https://console.cloud.google.com/auth/overview):

1. Create the consent screen: External, your app's home page and its `/privacy` page, `amplify.app` as the authorized
   domain. Publish it to production, or only the test users you list can sign in. A logo makes Google review the app first.
2. Create a client of type Web application with one return address for each environment's backend:
   `https://<backend>.backend.amplify.app/auth/callback/google`. Put its ID in both blocks of `amplify.jsonc`.
3. Save the secret where only the backend reads it; it is asked for in a hidden prompt:

```bash
aws amplifygen3 var set GOOGLE_CLIENT_SECRET --secret --scope BACKEND --env preview --env production
```

A pull request's page has a backend, and so a return address, of its own: Google refuses it, and the other ways in work.

**The daily reminder.** Two secrets and an hourly clock. Without them the app works and does not offer
reminders. The first command writes both keys to a git-ignored file; keep it: a new push key turns off
every reminder already asked for.

```bash
node scripts/reminder-keys.mjs .env.reminders.local
set -a; . ./.env.reminders.local; set +a
printf %s "$CLOSER_PUSH_KEY" | aws amplifygen3 var set CLOSER_PUSH_KEY --secret -e preview -e production
printf %s "$CLOSER_CLOCK_KEY" | aws amplifygen3 var set CLOSER_CLOCK_KEY --secret -e preview -e production
npm run release
aws cloudformation deploy --template-file infra/clock.yaml --stack-name closer-clock --capabilities CAPABILITY_IAM \
  --parameter-overrides AppUrl=https://closer.amplify.app ClockKey="$CLOSER_CLOCK_KEY" --tags Project=hackathon
node --env-file=.env.reminders.local scripts/clock-check.mjs https://closer.amplify.app   # counts, status 200
```

To stop it: `aws cloudformation delete-stack --stack-name closer-clock`.

Also create an AWS Budgets alarm:

```bash
aws budgets create-budget --account-id <id> --budget '{"BudgetName":"closer","BudgetLimit":{"Amount":"10","Unit":"USD"},"TimeUnit":"MONTHLY","BudgetType":"COST"}' \
  --notifications-with-subscribers '[{"Notification":{"NotificationType":"ACTUAL","ComparisonOperator":"GREATER_THAN","Threshold":80},"Subscribers":[{"SubscriptionType":"EMAIL","Address":"<you@example.com>"}]}]'
```

## 4. Check the preview

- `curl -s <preview-url>/api/health` → `{"ok":true,"ai":"bedrock","backend":true}`
- `npm run smoke:ai -- <preview-url>`: every AI path live (words, income, a receipt photo with a
  known total, the categorizer learning from history, the agent's answer and a proposed transfer);
  exit 0 only if all pass.
- In a browser: «Try it as Alex», log «lunch 14 and taxi 9», snap a receipt, ask Closer AI, sign
  up, set a goal, reload and stay signed in.
- `npm run check:rls` against the preview (set `AMPLIFY_BACKEND_URL` and
  `AMPLIFY_BACKEND_PUBLISHABLE_KEY` from `aws amplifygen3 deployment get --id <id> --output json`).

## 5. Production

With the maintainer's go-ahead:

```bash
npm run release
```

It deploys to the preview, runs every live check there (`smoke:ai` and `e2e:live`), and only if all pass
deploys the same files to production and runs them again on the public address. A version that fails the
first round never reaches anyone; if the second fails, the version before comes back in seconds. Tried on
2026-12-27 with a word broken on purpose: it stopped on the preview
([`scripts/release-steps.mjs`](../scripts/release-steps.mjs), `tests/release.test.ts`). The checks use the owner's
key, which the preview needs too.

Two things Amplify Gen 3 offers for this do not work here, as of that day: its gradual rollout asks for a paid
plan, and a build made with auto-promote off reaches Bedrock without permission («no session policy allows the
bedrock:InvokeModel action»), even after `deployment promote`. Keep auto-promote on: with it off, the app
still works, but Closer AI answers with its rules.

To go back by hand: `aws amplifygen3 rollback --env production`. A web rollback does not roll back the
database, so a migration must also suit the version before it.

A page somebody has open keeps working while a new version goes out: skew protection answers it
with the files and the API of its own version, for up to a day, and a reload brings the new one. It is on in both
environments (`aws amplifygen3 env get --env production --output json`, under `Web.SkewProtectionConfig`). Tried on
2026-12-30 with a page opened before a release: its style sheet, gone from the new version, came back 200 with the
visitor's cookie and 404 without it.

### A pull request gets its own page

The repository is connected to Amplify, so a pull request from the branch `next` builds on the preview and
gets a comment and a check with its own URL. Nothing else deploys by itself: a push, or a merge into `main`,
does not reach production. That is still `npm run release`.

```bash
aws amplifygen3 app edit --app closer --git https://github.com/<owner>/closer --git-branch main
aws amplifygen3 env edit --app closer --env production --deploy-on-push disable
aws amplifygen3 env edit --app closer --env preview --git-branch next --deploy-on-push disable \
  --deploy-on-pull-request enable
```

Run the three together: the first one alone makes every push to `main` go live unchecked. Only `next`,
because each git branch gets a database of its own, which counts toward the free plan until
`branch delete`. Pull requests from forks never build: the app has a backend.

## 6. Watch it

Every AI call writes one line to the runtime log (`src/lib/server/watch.ts`): route, wait, who answered (the
model, the app or the stand-in rules), why the model did not, tokens and price. No text, no amounts, no person.

```bash
node scripts/usage.mjs --since 7d --profile <your profile>     # calls, waits, failures, cost per call and per person
node scripts/opinions.mjs --profile <your profile>             # what people who tried it said (needs Docker)
aws amplifygen3 logs get -e production --since 1h --filter '{ $.level = "ERROR" }'   # only what went wrong
```

## Staying on the free plan

Basic gives 5 vCPU-hours of compute a month (builds included) and 100 BCU-hours per backend:
a backend awake at its minimum uses half a unit, so that is 200 hours awake, and it sleeps after 5 minutes
without traffic. The hourly reminder clock wakes it 24 times a day; `node scripts/usage.mjs` says how much is gone.
The landing is prerendered static HTML, so visits cost almost nothing; only the AI routes run on
the server. Build and test locally, and deploy on purpose: when an allowance runs out on Basic,
that resource pauses until next month instead of billing.
