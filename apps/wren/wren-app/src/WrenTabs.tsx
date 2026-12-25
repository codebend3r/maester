import { WREN_TABS } from '@raven/wren-native/headless'
import { Tabs } from 'expo-router/js-tabs'

import { themedStyles } from '@/theme/wrenTheme'

const useStyles = themedStyles(({ colors }) => ({ scene: { backgroundColor: colors.bg } }))

// The shell draws the bar (`PhoneTabs`), under the tabs and the pages over them alike.
const noTabBar = () => null

// Wren's four tabs: Home, Library, Search and Settings.
export function WrenTabs() {
  const styles = useStyles()
  return (
    <Tabs screenOptions={{ headerShown: false, sceneStyle: styles.scene }} tabBar={noTabBar}>
      {Object.values(WREN_TABS).map((name) => (
        <Tabs.Screen key={name} name={name} />
      ))}
    </Tabs>
  )
}
