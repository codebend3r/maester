import type { AudioQuality } from '@raven/core'
import { expectAccessible } from '@raven/native/testing/accessibility'
import { DEFAULT_THEME_CHOICE, WREN_ICONS } from '@raven/wren'
import { drawn } from '@tooling/web/reactNative'
import { describe, expect, it } from 'bun:test'

import { AccountDisc } from '@/settings/AccountDisc'
import type { WrenKitTokens } from '@/theme/kitTokens'
import { createWrenTheming } from '@/theme/wrenTheming'

// What a screen reader is told of each component both Wrens draw alike.

const TOKENS = {
  icon: { size: 24, stroke: 2 },
  chips: {
    tightGap: 4,
    looseGap: 8,
    radius: 4,
    edge: 1,
    dot: { size: 4, radius: 2 },
    label: {},
    facts: {},
  },
} as const satisfies WrenKitTokens

const { WrenIcon, QualityChips } = createWrenTheming({
  useThemeChoice: (selector) => selector(DEFAULT_THEME_CHOICE),
  tokens: TOKENS,
})

const LOSSLESS: AudioQuality = {
  format: 'FLAC',
  bitDepth: '24-bit',
  sampleRate: '96 kHz',
  bitrate: '2800 kbps',
  isDownloaded: false,
}

const AVATARS = [
  ['its picture', 'data:image/png;base64,AAAA'],
  ['its initial', null],
] as const

describe("the kit's components for a screen reader", () => {
  it.each(AVATARS)('the account, by %s', async (_face, avatar) => {
    expectAccessible(
      await drawn(<AccountDisc avatar={avatar} initial="C" initialStyle={{}} style={{}} />),
    )
  })

  it('what is playing, heard once as one sentence', async () => {
    const tree = await drawn(<QualityChips quality={LOSSLESS} />)
    expectAccessible(tree)
    expect(JSON.stringify(tree)).toContain('accessibilityLabel')
  })

  it('an icon', async () => {
    expectAccessible(await drawn(<WrenIcon color="#ffffff" name={WREN_ICONS.play} />))
  })
})
