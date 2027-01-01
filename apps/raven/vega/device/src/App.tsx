import { QueryClient, QueryClientProvider, useQuery } from '@tanstack/react-query'
import { type ComponentType, useEffect } from 'react'
import { StyleSheet, View } from 'react-native'

import { APP_STATES, type AppState, appStateOf } from '@/account/appState'
import { loadSession, useAccountSession, useSessionLoad, useTokenRenewal } from '@/account/session'
import { Loading } from '@/components/StatusViews'
import { useNavigation } from '@/navigation/navigation'
import { loadPrefs, usePrefsLoad } from '@/prefs/prefs'
import { queries } from '@/queries/queries'
import { HeldAccountScreen } from '@/screens/HeldAccountScreen'
import { Router } from '@/screens/Router'
import { SignInScreen } from '@/screens/SignInScreen'
import { IS_SIGN_IN_BYPASSED } from '@/server/ravenServer'
import { COLOURS } from '@/theme/tokens'

const queryClient = new QueryClient()

// The next account sees nothing the last one read, and starts on Home.
useAccountSession.subscribe((state, previous) => {
  if (state.session?.userId === previous.session?.userId) return
  queryClient.clear()
  useNavigation.getState().restart()
})

const APP_VIEWS = {
  [APP_STATES.loading]: Loading,
  [APP_STATES.signIn]: SignInScreen,
  [APP_STATES.held]: HeldAccountScreen,
  [APP_STATES.ready]: Router,
} as const satisfies Record<AppState, ComponentType>

// The screen for whoever is watching: nobody yet, an account held back, or one Raven is open to.
const AppView = () => {
  const isSignedIn = useAccountSession((state) => state.session !== null)
  const isLoaded = useSessionLoad((state) => state.isLoaded)
  const hasPrefs = usePrefsLoad((state) => state.isLoaded)
  const me = useQuery({ ...queries.meQuery, enabled: isSignedIn })
  useTokenRenewal()
  const Shown =
    APP_VIEWS[
      appStateOf({
        isBypassed: IS_SIGN_IN_BYPASSED,
        hasPrefs,
        isLoaded,
        isSignedIn,
        account: me.data,
        // Not `isPending`, which a page asking again after a failure turns back on, and Raven with it.
        isAsking: !me.isFetched,
      })
    ]
  return <Shown />
}

export const App = () => {
  useEffect(() => {
    void loadPrefs()
    // A test build's server is never sent an account a real build left on this TV.
    if (!IS_SIGN_IN_BYPASSED) void loadSession()
  }, [])
  return (
    <QueryClientProvider client={queryClient}>
      <View style={styles.root}>
        <AppView />
      </View>
    </QueryClientProvider>
  )
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: COLOURS.night },
})
