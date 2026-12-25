import { useRootNavigationState, useRouter } from 'expo-router'
import { Platform } from 'react-native'

import { PLATFORMS } from '@/platforms'
import { TAB_PLACES } from '@/shell/places'
import { isWrenTab, tabStateOf } from '@/shell/tabState'
import { TabBar } from '@/ui/TabBar'

const TAB_ORDER = Object.keys(TAB_PLACES).filter(isWrenTab)

// iOS alone lays Now Playing over the whole window; on Android it is a screen beside the bar.
const IS_COVERED = Platform.OS === PLATFORMS.ios

/**
 * The phone's tab bar, one for the tabs and for every page music is browsed on, so it stays put
 * as pages slide over the tabs. A page keeps the tab it was opened from marked; a press on any
 * tab, that one too, puts the pages away and shows the tab.
 */
export function PhoneTabs() {
  const router = useRouter()
  const { hasBar, tab, hasPage } = tabStateOf({
    root: useRootNavigationState(),
    isCovered: IS_COVERED,
  })
  const items = TAB_ORDER.map((name) => {
    const { label, icon, path } = TAB_PLACES[name]
    const isActive = name === tab
    const onPress = () => {
      if (hasPage) {
        router.dismissTo(path)
        return
      }
      if (!isActive) router.navigate(path)
    }
    return { key: name, label, icon, isActive, onPress }
  })
  return hasBar && <TabBar items={items} />
}
