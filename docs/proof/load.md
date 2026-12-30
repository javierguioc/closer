# Load test: simulated visitors on the preview (2026-12-30)

`node load/run.mjs https://preview-fm62--closer.amplify.app --stages 25,50,100 --seconds 40 --out docs/proof/load.md`, from one computer in Colombia to AWS in Ohio.
**The visitors are programs, not people**, and none of this traffic went to the public app. What they do is in
[`load/people.mjs`](../../load/people.mjs); how it works, and what it does not prove, in [`load/README.md`](../../load/README.md).

**Missed: the visitor’s cap let in 41 of 60 calls at once, not 30.**

- 590 visits by simulated visitors, up to 100 at once; 10,930 requests, 0 failed, 593 MB
- AI (bedrock): 492 answers asked for, 0 given by the offline rules because the model did not answer
- one visitor’s cap, 60 calls in the same instant under made-up addresses: 41 let in, 19 refused

| At once | Requests | Failed | Page, p50 / p95 | File, p50 / p95 | AI answer, p50 / p95 |
| ---: | ---: | ---: | ---: | ---: | ---: |
| 25 | 1,531 | 0 | 87 ms / 240 ms | 91 ms / 199 ms | 775 ms / 1,412 ms |
| 50 | 3,118 | 0 | 87 ms / 197 ms | 90 ms / 161 ms | 741 ms / 1,333 ms |
| 100 | 6,281 | 0 | 87 ms / 156 ms | 88 ms / 143 ms | 708 ms / 1,332 ms |

Goals, set before the first run: p95 of a page at most 2,500 ms, of a file 1,000 ms, of an AI answer 6,000 ms;
at most 1 % of the requests failed; and exactly 30 of the calls sent at once let in. Times run from the request to the last byte.

| Who came | Visits |
| --- | ---: |
| reads the landing and leaves | 208 |
| tries the demo: logs a purchase and asks a question | 246 |
| a judge: the landing, then how it is built | 136 |
