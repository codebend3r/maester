import { type ComponentType, createElement, useEffect } from 'react'
import { BackHandler } from 'react-native'

import { BACK_EVENT, topOf, useNavigation } from '@/navigation/navigation'
import { type Screen, type ScreenKind, SCREEN_KINDS } from '@/navigation/screens'
import { HomeScreen } from '@/screens/HomeScreen'
import { ItemScreen } from '@/screens/ItemScreen'
import { PersonScreen } from '@/screens/PersonScreen'
import { PlayerScreen } from '@/screens/PlayerScreen'
import { RequestShelfScreen } from '@/screens/RequestShelfScreen'
import { RequestTitleScreen } from '@/screens/RequestTitleScreen'
import { RequestsScreen } from '@/screens/RequestsScreen'
import { SearchScreen } from '@/screens/SearchScreen'
import { SettingsScreen } from '@/screens/SettingsScreen'
import { StreamsScreen } from '@/screens/StreamsScreen'

type ScreenViewProps<K extends ScreenKind> = { screen: Screen<K> }

type ScreenViews = { [K in ScreenKind]: ComponentType<ScreenViewProps<K>> }

const SCREEN_VIEWS = {
  [SCREEN_KINDS.home]: HomeScreen,
  [SCREEN_KINDS.item]: ItemScreen,
  [SCREEN_KINDS.player]: PlayerScreen,
  [SCREEN_KINDS.requests]: RequestsScreen,
  [SCREEN_KINDS.requestShelf]: RequestShelfScreen,
  [SCREEN_KINDS.requestTitle]: RequestTitleScreen,
  [SCREEN_KINDS.streams]: StreamsScreen,
  [SCREEN_KINDS.settings]: SettingsScreen,
  [SCREEN_KINDS.search]: SearchScreen,
  [SCREEN_KINDS.person]: PersonScreen,
} as const satisfies ScreenViews

type ScreenViewOfProps<K extends ScreenKind> = { kind: K; screen: Screen<K> }

const ScreenViewOf = <K extends ScreenKind>({ kind, screen }: ScreenViewOfProps<K>) => {
  // createElement keeps the map's entry and its props tied to the one `kind`, which JSX loses.
  const views: ScreenViews = SCREEN_VIEWS
  return createElement(views[kind], { screen })
}

/**
 * The screen on top of the stack. Back closes it and shows the one below; on Home the press goes
 * to the system, which leaves the app. Each screen is keyed by its depth, so a title opened from
 * another title starts afresh.
 */
export const Router = () => {
  const stack = useNavigation((state) => state.stack)
  const top = topOf(stack)

  useEffect(() => {
    const subscription = BackHandler.addEventListener(BACK_EVENT, () =>
      useNavigation.getState().back(),
    )
    return () => subscription.remove()
  }, [])

  return <ScreenViewOf key={stack.length} kind={top.kind} screen={top} />
}
