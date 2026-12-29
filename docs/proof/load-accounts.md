# Many accounts at once, on the local stack (2026-12-29)

`node load/accounts.mjs --people 50 --out docs/proof/load-accounts.md`: simulated people, never real ones, against the same migrations and sign-in the
app deploys, in Docker. The times are a laptop's and say nothing about AWS; what this shows is that nothing is lost, repeated or mixed up.

**Nothing lost, repeated or seen by somebody else.**

- 50 people created an account at the same time; 50 finished
- 2,200 calls to the backend in 24.8 s, p50 338 ms, p95 1804 ms
- 1500 purchases, one in five sent twice as if the answer had been lost; every total compared to the cent
- a day marked quiet twice at the same time is one day, and each person sees only their own rows
