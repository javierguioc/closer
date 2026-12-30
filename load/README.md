# Load tests

What happens when many people arrive at once? This folder answers with **simulated visitors**: programs that
ask for what a browser asks for and stop between steps the way a person does. They are not users, and Closer
never counts them as such.

```bash
npm run load -- https://preview-fm62--closer.amplify.app   # 25, then 50, then 100 visitors at once, on AWS
npm run load:accounts                                      # 50 new accounts at the same moment, on the local stack (npm run local)
```

| | What it does | What it looks for | Last run |
| --- | --- | --- | --- |
| [`run.mjs`](run.mjs) | Visitors read the landing, try the demo with the real AI, or open the architecture page as a judge would ([`people.mjs`](people.mjs)). Each starts with an empty cache, the worst case. | Waits and failures as the crowd grows; and that 60 AI calls sent at the same instant, under made-up addresses, let in exactly one visitor's 30. | [`load.md`](../docs/proof/load.md) |
| [`accounts.mjs`](accounts.mjs) | People sign up together, and each sends a month of purchases, one in five of them twice, as a phone does when the answer is lost. | Every total to the cent: nothing lost, counted twice or seen by somebody else. | [`load-accounts.md`](../docs/proof/load-accounts.md) |

The goals are in [`stats.mjs`](stats.mjs), written before the first run: 95 % of pages within 2.5 s, of files within
1 s and of AI answers within 6 s, and at most 1 % of requests failed. A goal missed is exit code 1.

## What it found

Two holes in the demo's daily AI cap, both closed.

1. **A made-up address.** The server believed the address written in
`x-forwarded-for`, so 60 calls under made-up addresses were 60 visitors and all got in. The address now comes from
   CloudFront, which overwrites whatever was sent ([`visitor.ts`](../src/lib/server/visitor.ts)).
2. **A queue.** The next run on record [missed its goal](https://github.com/javierguioc/closer/blob/2a3ddb4/docs/proof/load.md): 41 of the 60 got in.
   Postgres counted exactly 30, but eleven calls waited more than 1.5 s for their turn and each server then let them in on
   its own count. They now get 4 s, and a server that cannot reach the count gives only a tenth of the day
   ([`guard.ts`](../src/lib/server/guard.ts)). Three tries on servers just started: 30 in, 30 refused, each time.

## Its limits

- **Never on the public app.** `run.mjs` refuses any address but the preview or a local server, and `accounts.mjs` any
  but the local stack: people use one, and the other creates accounts.
- **It stops at 15,000 requests and 500 AI answers.** On Amplify's free plan an allowance spent is a site that pauses
  until next month; a full run uses about 1 % of the month's million requests and a few cents of Bedrock.
- **One computer, one place.** All the visitors share one connection in Colombia, so this is not a test of the network
  of every country, nor of the most Closer could take: 100 at once is where we stopped, not where it broke.
- **The AI answers carry the owner's key** ([`owner-key.mjs`](../scripts/owner-key.mjs)), since one address may only ask for 30 a day; that key has its own cap, 1,000 a day.
  The test of the cap goes without it, and uses up that address's day: run it once a day.
- **The times of `accounts.mjs` are a laptop's.** It proves that nothing is mixed up, not how fast AWS is.
