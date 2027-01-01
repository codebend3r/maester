import { VISUALIZERS } from '@raven/core'
import { drawn } from '@tooling/web/reactNative'
import { describe, expect, it } from 'bun:test'

import { QrCode } from '@/account/QrCode'
import { Icon } from '@/icons/Icon'
import { LaunchIntro } from '@/launch/LaunchIntro'
import { CoverVisualizer } from '@/music/CoverVisualizer'
import { expectAccessible } from '@/test/accessibility'

// What a screen reader is told of each component this library draws by itself.

const COLOUR = '#ffffff'
const LABEL = 'Scan to sign in'

const nothing = (): void => undefined

describe("the library's components for a screen reader", () => {
  it('the QR code says what it is for', async () => {
    const tree = await drawn(<QrCode label={LABEL} size={100} value="https://raven.maester.tv" />)
    expectAccessible(tree)
    expect(JSON.stringify(tree)).toContain(LABEL)
  })

  it('the launch logo and its icon', async () => {
    const mark = <Icon colour={COLOUR} name="play" size={24} />
    expectAccessible(
      await drawn(
        <LaunchIntro follow={mark} ground={COLOUR} isReady={false} mark={mark} onShown={nothing} />,
      ),
    )
  })

  it.each(Object.values(VISUALIZERS))("a cover's %s equalizer", async (visualizer) => {
    expectAccessible(
      await drawn(
        <CoverVisualizer
          accent={COLOUR}
          height={40}
          isPlaying={false}
          visualizer={visualizer}
          width={100}
        />,
      ),
    )
  })
})
