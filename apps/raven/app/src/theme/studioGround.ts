import { STUDIO_COLOURS } from '@/theme/appTheme'

const SIX_DIGIT_HEX = /^#[\da-f]{6}$/i

// How much of a studio's own colour its page's ground keeps, as the web's `color-mix` has it.
const TINT_SHARE = 0.42

// Where each of a colour's red, green and blue starts in its hex.
const CHANNEL_STARTS = [1, 3, 5] as const

type ChannelAtProps = { colour: string; start: number }

const channelAt = ({ colour, start }: ChannelAtProps): number =>
  Number.parseInt(colour.slice(start, start + 2), 16)

// The colour a studio's tile wears: its own as it is, or the stand-in for one with none.
export const studioTintOf = (tint: string | null): string =>
  tint !== null && SIX_DIGIT_HEX.test(tint) ? tint : STUDIO_COLOURS.tint

/**
 * The ground a studio's page wears: its colour drawn into a near black, so its logo and its
 * posters read on every one, whatever the theme.
 */
export const studioGroundOf = (tint: string | null): string => {
  const own = studioTintOf(tint)
  const channels = CHANNEL_STARTS.map((start) =>
    Math.round(
      channelAt({ colour: own, start }) * TINT_SHARE +
        channelAt({ colour: STUDIO_COLOURS.base, start }) * (1 - TINT_SHARE),
    )
      .toString(16)
      .padStart(2, '0'),
  )
  return `#${channels.join('')}`
}
