// What the metadata routes (layout, robots, sitemap, manifest, images) say about Closer, in one place.
// SITE_URL is the public address (e.g. the Amplify app URL); set it in the build environment so
// Open Graph, the sitemap and robots.txt point at the live site. Without it they use localhost.
export const SITE_URL = (process.env.SITE_URL || 'http://localhost:3000').replace(/\/$/, '')

export const SITE_NAME = 'Closer'
export const SITE_TITLE = 'Closer — every day, closer to your first million'
export const SITE_TAGLINE = 'Stop tracking expenses. Start getting closer.'
export const SITE_DESCRIPTION =
  'Pick a goal that matters and tell Closer AI what you spend, move and own in plain words. Every day see how far you are, your streak, your net worth across every account and the day you arrive. Free and open source, built on AWS Amplify Gen 3 and Amazon Bedrock.'
export const THEME = '#070b0a'
export const THEME_LIGHT = '#f4f7f5'
export const REPO_URL = 'https://github.com/javierguioc/closer'
