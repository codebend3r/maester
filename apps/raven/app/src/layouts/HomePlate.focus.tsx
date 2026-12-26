import { type ComponentRef, useRef } from 'react'
import { type Pressable, StyleSheet, View } from 'react-native'

import { HOME_NAV_COPY } from '@/layouts/copy'
import { FocusBand } from '@/layouts/FocusBand'
import { StreamingPlate } from '@/layouts/StreamingPill.focus'
import { PlateButton, type PlateView } from '@/layouts/tvControls'
import { requestTVFocus } from '@/layouts/tvFocus'
import { useGoHome } from '@/layouts/useGoHome'
import { APP_ICONS } from '@/theme/icons'

type HomeButtonProps = { view: PlateView }

const HomeButton = ({ view }: HomeButtonProps) => {
  const goHome = useGoHome()
  return (
    <PlateButton icon={APP_ICONS.home} label={HOME_NAV_COPY.home} onPress={goHome} view={view} />
  )
}

type HomePlateAloneProps = {
  // The caller's hold on the plate's view, to send the remote to it.
  view: PlateView
}

// The Home plate without the streaming pill: beside controls that keep it elsewhere, or on Streams itself.
export const HomePlateAlone = ({ view }: HomePlateAloneProps) => (
  <FocusBand>
    <View style={styles.row}>
      <HomeButton view={view} />
    </View>
  </FocusBand>
)

/**
 * The way back to Home at a TV screen's top left, on every screen but Home, sign-in and the
 * player: a band as wide as its container, so Up from the screen's first row lands on it. It
 * never asks for the focus and never spends the screen's opening focus, so where tvOS gives it
 * the remote first (a loading or notice screen, with nothing else to focus) the page that
 * follows still opens where it asks. A layout keeps it out of any part that spends the opening
 * focus as its controls' focus bubbles up (the grid's header).
 *
 * At the row's right end stands the owner's streaming pill while anybody streams; as it goes from
 * under the remote, the remote moves to the Home plate beside it.
 */
export const HomePlate = () => {
  const home = useRef<ComponentRef<typeof Pressable>>(null)
  return (
    <FocusBand>
      <View style={styles.row}>
        <HomeButton view={home} />
        <StreamingPlate onGone={() => requestTVFocus(home.current)} />
      </View>
    </FocusBand>
  )
}

const styles = StyleSheet.create({
  // The plate keeps its own width at the left, the pill its at the right.
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
})
