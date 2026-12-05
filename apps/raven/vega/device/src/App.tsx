import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { ComponentType } from 'react'
import { StyleSheet, View } from 'react-native'

import { Router } from '@/screens/Router'
import { SignInScreen } from '@/screens/SignInScreen'
import { IS_SIGN_IN_BYPASSED } from '@/server/server'
import { COLOURS } from '@/theme/tokens'

const queryClient = new QueryClient()

const APP_STATES = { ready: 'ready', signIn: 'signIn' } as const

type AppState = (typeof APP_STATES)[keyof typeof APP_STATES]

const APP_VIEWS = {
  [APP_STATES.ready]: Router,
  [APP_STATES.signIn]: SignInScreen,
} as const satisfies Record<AppState, ComponentType>

const APP_STATE: AppState = IS_SIGN_IN_BYPASSED ? APP_STATES.ready : APP_STATES.signIn

export const App = () => {
  const Screen = APP_VIEWS[APP_STATE]
  return (
    <QueryClientProvider client={queryClient}>
      <View style={styles.root}>
        <Screen />
      </View>
    </QueryClientProvider>
  )
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: COLOURS.night },
})
