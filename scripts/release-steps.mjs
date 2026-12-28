// The order of a release, apart from the commands that carry it out (scripts/release.mjs), so each
// way it can go wrong is tested without touching the live app (tests/release.test.ts).

/**
 * @param {{
 *   serving(): Promise<string>,        the version the public sees now
 *   rehearse(): Promise<string>,       puts the new one on the preview; its address
 *   check(url: string): Promise<boolean>,   the whole app walked at that address
 *   fingerprint(): string,             what the files are, to publish exactly what was checked
 *   publish(): Promise<void>,          the new version, to the public
 *   goBack(id: string): Promise<void>, the public sees that earlier version again
 *   publicUrl: string,
 *   say(line: string): void,
 * }} it
 * @returns {Promise<'live' | 'held' | 'returned'>}
 */
export async function release(it) {
  const before = await it.serving()
  const files = it.fingerprint()
  // A check that could not run is a check that failed: nobody gets an unchecked version.
  const passes = (url) => it.check(url).catch((e) => (it.say(String(e.message ?? e)), false))
  it.say('Rehearsing on the preview, where nobody is sent.')
  if (!(await passes(await it.rehearse()))) {
    it.say(`It did not pass. The public never saw it: ${before} is still live.`)
    return 'held'
  }
  if (it.fingerprint() !== files) {
    it.say('The files changed during the check: what passed is not what would go out. Nothing was published.')
    return 'held'
  }
  it.say('It passed. Publishing it, and checking once more where the public sees it.')
  await it.publish()
  if (await passes(it.publicUrl)) return 'live'
  await it.goBack(before)
  it.say(`Something failed on the public address: ${before} is back.`)
  return 'returned'
}
