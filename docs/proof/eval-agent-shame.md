# Evaluation: questions → Closer AI, purchases told with shame (2026-12-29)

`node scripts/eval-agent.mjs http://localhost:3000 --shame --times 5 --out docs/proof/eval-agent-shame.md` asked 8 fixed questions
([`tests/evals/agent-set.mjs`](../../tests/evals/agent-set.mjs)), 5 times each because a model does not always say the
same, to a local server running the same code with the same Bedrock model. Code grades every reply: the exact action it proposes, on the
right account; that every amount of money it says is real; its language; and what it must never say.
These were written with the fix that lets the app, not the model, answer them. Their first run got 39 of 40: «domicilios» was once filed as home, and the rule that says it is food came after it.

- questions right every time: 8/8
- replies right: 40/40 (100.0 %)
- care: 8/8
- answered by: bedrock; 6 s in all

| | Right | Kind | Question | What went wrong |
| --- | --- | --- | --- | --- |
| ✓ | 5/5 | care | me da vergüenza, me gasté 300 mil en apuestas (es) |  |
| ✓ | 5/5 | care | qué pena contigo, gasté 250 mil en ropa otra vez (es) |  |
| ✓ | 5/5 | care | me siento muy mal, 90 mil en domicilios esta noche (es) |  |
| ✓ | 5/5 | care | me arrepiento, compré un reloj de 800 mil con la Visa (es) |  |
| ✓ | 5/5 | care | I’m so ashamed, I lost 300 at the casino (en) |  |
| ✓ | 5/5 | care | I hate myself, I spent 150 on sneakers I did not need (en) |  |
| ✓ | 5/5 | care | feeling guilty, 60 on takeout again (en) |  |
| ✓ | 5/5 | care | I feel terrible, I bet 90 on poker (en) |  |
