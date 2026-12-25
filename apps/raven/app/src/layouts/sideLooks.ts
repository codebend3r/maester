import type { TouchSide } from '@raven/core'
import type { IconName } from '@raven/ui/iconDrawings'

import { PLAYER_COPY } from '@/layouts/playerKit'
import { APP_ICONS } from '@/theme/icons'

type SideLook = {
  icon: IconName
  // What a skip that way is called aloud, by its seconds.
  skipped: (seconds: number) => string
  // What a finger held on that side is called aloud, by its speed.
  touched: (rate: number) => string
  // What a held left or right on the remote is called aloud, by its speed.
  run: (rate: number) => string
}

// Each way through the video as the players' marks show it: back on the left, forward on the right.
export const SIDE_LOOKS = {
  [-1]: {
    icon: APP_ICONS.rewind,
    skipped: PLAYER_COPY.back,
    touched: PLAYER_COPY.holdBack,
    run: PLAYER_COPY.holdBack,
  },
  [1]: {
    icon: APP_ICONS.forward,
    skipped: PLAYER_COPY.forward,
    touched: PLAYER_COPY.holdForward,
    run: PLAYER_COPY.runForward,
  },
} as const satisfies Record<TouchSide, SideLook>
