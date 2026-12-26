import { STREAMING_COPY } from '@raven/core'
import { useIsFocused, useRouter } from 'expo-router'
import { type ComponentRef, type ComponentType, type ReactNode, useEffect, useRef } from 'react'
import { Pressable, type StyleProp, StyleSheet, View, type ViewStyle } from 'react-native'

import { FocusBand } from '@/layouts/FocusBand'
import { useOpenerFocus, useOpeningFocus } from '@/layouts/focus'
import { StreamingPillFace } from '@/layouts/StreamingPill'
import { NOTHING_ON_FOCUS } from '@/layouts/tvControls'
import { type AppQueries, useAppQueries } from '@/queries/useAppQueries'
import { usePeopleStreaming } from '@/queries/usePeopleStreaming'
import { APP_ROUTES } from '@/routes'
import { useLastFocus } from '@/stores/lastFocus'
import { TV_SIZES, tvSize } from '@/theme/tvSizes'

const PILL = { height: tvSize(56), type: TV_SIZES.textSm, edge: TV_SIZES.tvFocusRing } as const

// The pill's place on its screen, which no card shares.
const PILL_PLACE = 'streaming-pill'

type PillProps = {
  people: number
  isOverPicture: boolean
  onFocused: () => void
  onBlurred: () => void
}

/**
 * The pill the remote presses: it spends the screen's opening focus as any control does, and
 * takes the remote back when Streams goes, while somebody still streams.
 */
const Pill = ({ people, isOverPicture, onFocused, onBlurred }: PillProps) => {
  const view = useRef<ComponentRef<typeof Pressable>>(null)
  const router = useRouter()
  const note = useLastFocus((state) => state.note)
  const { settle } = useOpeningFocus()
  const { remember } = useOpenerFocus({ place: PILL_PLACE, view })
  return (
    <Pressable
      ref={view}
      accessibilityLabel={STREAMING_COPY.openStreams(people)}
      accessibilityRole="button"
      onBlur={onBlurred}
      onFocus={() => {
        note(view.current)
        settle()
        onFocused()
      }}
      onPress={() => {
        remember()
        router.push(APP_ROUTES.streams)
      }}
    >
      {({ focused }) => (
        <StreamingPillFace
          isFocused={focused}
          isOverPicture={isOverPicture}
          sizes={PILL}
          words={STREAMING_COPY.streaming(people)}
        />
      )}
    </Pressable>
  )
}

type FrameProps = { row: StyleProp<ViewStyle>; children: ReactNode }

// In another control's row, which lays it out.
const InRow = ({ children }: FrameProps) => children

// In a band of its own, as wide as its row, the pill at the right.
const InBand = ({ row, children }: FrameProps) => (
  <View style={row}>
    <FocusBand>
      <View style={styles.right}>{children}</View>
    </FocusBand>
  </View>
)

const FRAMES = { row: 'row', band: 'band' } as const
type Frame = (typeof FRAMES)[keyof typeof FRAMES]

const FRAME_VIEWS = {
  [FRAMES.row]: InRow,
  [FRAMES.band]: InBand,
} as const satisfies Record<Frame, ComponentType<FrameProps>>

type StreamingPlateProps = {
  // Drawn on the picture's dark glass, for where it stands over a picture.
  isOverPicture?: boolean
  /**
   * How the row the pill stands in is laid out, where it is not in another control's: the pill is
   * then at the right of a band of its own as wide as the row, so Up from anywhere under it lands
   * on it.
   */
  row?: StyleProp<ViewStyle>
  onFocused?: () => void
  // The pill has gone from under the remote, since nobody streams any more: puts it somewhere else.
  onGone: () => void
}

type OwnersPlateProps = StreamingPlateProps & { session: AppQueries }

const OwnersPlate = ({
  session,
  isOverPicture = false,
  row,
  onFocused = NOTHING_ON_FOCUS,
  onGone,
}: OwnersPlateProps) => {
  const isInFront = useIsFocused()
  const people = usePeopleStreaming({ session, isInFront })
  const isShown = people > 0
  // Whether the remote is on the pill, which a pill that goes cannot say of itself.
  const isOnPill = useRef(false)
  const latest = useRef(onGone)
  useEffect(() => {
    latest.current = onGone
  })
  useEffect(() => {
    if (isShown || !isOnPill.current) return
    isOnPill.current = false
    latest.current()
  }, [isShown])
  const FrameView = FRAME_VIEWS[row === undefined ? FRAMES.row : FRAMES.band]
  return (
    isShown && (
      <FrameView row={row}>
        <Pill
          isOverPicture={isOverPicture}
          onBlurred={() => {
            isOnPill.current = false
          }}
          onFocused={() => {
            isOnPill.current = true
            onFocused()
          }}
          people={people}
        />
      </FrameView>
    )
  )
}

/**
 * How many people are streaming, at the top right of every TV screen but the player, a studio's
 * page, sign-in and Streams itself, for the owner alone; a press opens Streams. Nobody else is
 * drawn one, and neither is the owner while nobody streams. It goes as the last of them stops, and
 * where the remote was on it, `onGone` says where the remote goes.
 */
export const StreamingPlate = (props: StreamingPlateProps) => {
  const session = useAppQueries()
  return session !== null && <OwnersPlate session={session} {...props} />
}

const styles = StyleSheet.create({ right: { alignItems: 'flex-end' } })
