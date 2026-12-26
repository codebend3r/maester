import { STREAMING_COPY } from '@raven/core'
import { useIsFocused, useRouter } from 'expo-router'
import { Pressable } from 'react-native'

import { isTabletClass } from '@/layouts/screenSizes'
import { StreamingPillFace } from '@/layouts/StreamingPill'
import { useScreenClass } from '@/layouts/useScreenClass'
import { type AppQueries, useAppQueries } from '@/queries/useAppQueries'
import { usePeopleStreaming } from '@/queries/usePeopleStreaming'
import { APP_ROUTES } from '@/routes'
import { OPACITIES, SIZES } from '@/theme/appTheme'

// As tall as the header's buttons.
const PILL = { height: SIZES.fieldHeight, type: SIZES.textSm, edge: 1 } as const

type StreamingPillProps = {
  // Drawn on the picture's dark glass, as the header's buttons are over a picture.
  isRaised: boolean
}

type OwnersPillProps = StreamingPillProps & { session: AppQueries }

const OwnersPill = ({ session, isRaised }: OwnersPillProps) => {
  const isInFront = useIsFocused()
  const people = usePeopleStreaming({ session, isInFront })
  const isTablet = isTabletClass(useScreenClass())
  const router = useRouter()
  return (
    people > 0 && (
      <Pressable
        accessibilityLabel={STREAMING_COPY.openStreams(people)}
        accessibilityRole="button"
        onPress={() => router.push(APP_ROUTES.streams)}
        style={({ pressed }) => pressed && { opacity: OPACITIES.pressed }}
      >
        <StreamingPillFace
          isOverPicture={isRaised}
          sizes={PILL}
          words={isTablet ? STREAMING_COPY.streaming(people) : String(people)}
        />
      </Pressable>
    )
  )
}

/**
 * How many people are streaming, at the right of every touch header for the owner, which opens
 * Streams: the number alone on a phone, whose header has no room for the words. Nobody else is
 * drawn one, and neither is the owner while nobody streams.
 */
export const StreamingPill = (props: StreamingPillProps) => {
  const session = useAppQueries()
  return session !== null && <OwnersPill session={session} {...props} />
}
