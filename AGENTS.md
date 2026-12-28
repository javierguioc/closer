<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->

# Closer — guide for coding agents

Read `docs/GLOBAL.md` (the product), `docs/USE-CASES.md` (the bar: six criteria, 0–100, with
evidence) and `docs/DEPLOY.md` (how it ships). The `aws-amplify` skill of the Agent Toolkit for AWS
(`aws agent-toolkit add-skill --skill-name aws-amplify`) is the source of truth for every
`aws amplifygen3` command.

## Rules

- **Check before you say done:** `npm run verify` (lint, types, tests, build). With Docker,
  `npm run local` and `npm run check:rls` for the backend.
- **AI goes through the port** (`src/lib/ai/port.ts`): routes never call a model directly; the
  model is configuration (`AI_PROVIDER`, `AI_MODEL_ID`, `AI_EMBED_MODEL_ID`). Every AI route
  calls `admit()` first (auth + daily caps).
- **Closer AI only gets numbers the app computed** (`Snapshot`), never raw entries, and it only
  *proposes* actions: `sanitizeActions` (`src/lib/ai/agent.ts`) keeps the valid ones and nothing
  runs until the user taps Confirm. Investing answers stay general education, never advice.
- **Schema changes are new files in `migrations/`** (`aws amplifygen3 local migration create`),
  each with its grants, `enable row level security` and owner-only policies. Never edit an
  applied migration; never disable RLS.
- **English and Spanish** for every string the user sees (`src/lib/i18n.ts`); English default.
- **No real personal data** anywhere: the demo person, Alex, is invented. No secrets in the repo.
- **Deploys:** `npm run deploy:preview` freely; `npm run release` (preview, every live check, production,
  the checks again) only with the maintainer's go-ahead. Never turn auto-promote off (docs/DEPLOY.md §5).
