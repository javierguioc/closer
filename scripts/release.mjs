// A new version reaches people only after it passed every live check on the preview:
//   npm run release      preview → every check → production → every check again
// If the first round fails the public never sees that version; if the second does, the one before
// comes back in seconds, with nothing to rebuild.
// Why not Amplify Gen 3's own ways (2026-12-27): its gradual rollout asks for a paid plan, and a
// build made with auto-promote off reaches Bedrock without permission («no session policy allows
// bedrock:InvokeModel»), even after it is promoted. Leave auto-promote on.
import { execFileSync, spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'

import { release } from './release-steps.mjs'

const app = 'closer'
const publicUrl = 'https://closer.amplify.app'
const account = ['--profile', process.env.AWS_PROFILE ?? 'closer', '--region', process.env.AWS_REGION ?? 'us-east-2']
const amplify = (words, how = {}) => execFileSync('aws', ['amplifygen3', ...words, ...account], { encoding: 'utf8', env: { ...process.env, PYTHONUTF8: '1' }, ...how })
const about = (env, ...words) => JSON.parse(amplify([...words, '--app', app, '--env', env, '--output', 'json']))
const deploy = (env) => void amplify(['deploy', '--env', env, '--tags', 'Project=hackathon'], { stdio: ['ignore', 'ignore', 'inherit'] })
const wait = (ms) => new Promise((done) => setTimeout(done, ms))
const git = (...words) => execFileSync('git', words, { encoding: 'utf8', maxBuffer: 1 << 28, stdio: ['ignore', 'pipe', 'ignore'] })

/** Runs one of the live checks and says how it went. */
function passes(script, url, more = []) {
  const { status, stdout } = spawnSync(process.execPath, [script, url, ...more], { encoding: 'utf8', maxBuffer: 1 << 26 })
  for (const line of stdout.split('\n')) if (/^\s*FAIL|checks in|ALL OK/.test(line)) console.log(`  ${line.trim()}`)
  return status === 0
}

const outcome = await release({
  publicUrl,
  say: (line) => console.log(line),
  serving: async () => about('production', 'deployment', 'get').DeploymentId,
  // The proof the public check writes is a result, not part of what was checked.
  fingerprint: () => createHash('sha256').update(git('rev-parse', 'HEAD') + git('diff', 'HEAD', '--', '.', ':!docs') + git('status', '--porcelain', '--', '.', ':!docs')).digest('hex'),
  rehearse: async () => {
    deploy('preview')
    // Pull requests build on the preview too: take the one uploaded from here, not whichever came last.
    const mine = about('preview', 'deployment', 'list').deployments.find((d) => d.SourceConfig?.ManualUploadSource)
    return about('preview', 'deployment', 'get', '--id', mine.DeploymentId).DomainName
  },
  check: async (url) => {
    // A new address takes up to a minute to reach every edge.
    for (let i = 0; i < 30 && !(await fetch(`${url}/api/health`).then((r) => r.ok, () => false)); i++) await wait(2000)
    await wait(12_000)
    // What the AI answers, and the walk of every screen; the proof is written from the public address.
    return passes('scripts/smoke-ai.mjs', url) && passes('scripts/e2e-live.mjs', url, url === publicUrl ? ['--out', 'docs/proof/e2e-live.md'] : [])
  },
  publish: async () => deploy('production'),
  goBack: async (id) => void amplify(['deployment', 'promote', '--id', id, '--app', app, '--env', 'production']),
})
process.exit(outcome === 'live' ? 0 : 1)
