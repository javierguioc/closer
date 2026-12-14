import { ImageResponse } from 'next/og'

import { IconArt } from './brand'

// Three sizes: the browser tab, and the 192/512 px icons the web app manifest asks for.
const SIZES = { tab: 32, '192': 192, '512': 512 } as const

export function generateImageMetadata() {
  return Object.entries(SIZES).map(([id, px]) => ({ id, size: { width: px, height: px }, contentType: 'image/png' }))
}

export default async function Icon({ id }: { id: Promise<string> }) {
  const px = SIZES[(await id) as keyof typeof SIZES] ?? 32
  return new ImageResponse(<IconArt size={px} />, { width: px, height: px })
}
