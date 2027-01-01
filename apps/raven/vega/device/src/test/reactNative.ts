import * as reactQuery from '@tanstack/react-query'
import { mock } from 'bun:test'
import * as react from 'react'
import { createElement, type ReactNode } from 'react'

/**
 * Vega's React Native as a test draws it: each primitive a host element of its own name, holding
 * the props a screen reader is told of. bun cannot load the real one, whose source is Flow over
 * native modules no computer has.
 */

type HostProps = Readonly<Record<string, unknown>> & { children?: ReactNode }

const hostOf = (name: string) => (props: HostProps) => createElement(name, props)

type PressState = { focused: boolean; pressed: boolean }

type PressableProps = Omit<HostProps, 'children'> & {
  children?: ReactNode | ((state: PressState) => ReactNode)
  onPress?: () => void
}

// A control is one stop for a screen reader and says its press, as the real one does.
const Pressable = ({ children, onPress, ...props }: PressableProps) =>
  createElement(
    'View',
    { accessible: true, ...props, onClick: onPress ?? (() => undefined) },
    typeof children === 'function' ? children({ focused: false, pressed: false }) : children,
  )

type ListRow = { item: unknown; index: number }

type ListProps = HostProps & {
  data?: readonly unknown[]
  renderItem?: (row: ListRow) => ReactNode
  ListHeaderComponent?: ReactNode
}

const FlatList = ({ data = [], renderItem, ListHeaderComponent, ...props }: ListProps) =>
  createElement(
    'ScrollView',
    props,
    ListHeaderComponent,
    ...data.map((item, index) => renderItem?.({ item, index }) ?? null),
  )

const nothing = () => undefined
const subscription = () => ({ remove: nothing })

mock.module('react-native', () => ({
  ActivityIndicator: hostOf('ActivityIndicator'),
  Animated: { View: hostOf('View'), Text: hostOf('Text'), Image: hostOf('Image') },
  AppState: { currentState: 'active', addEventListener: subscription },
  BackHandler: { addEventListener: subscription, exitApp: nothing },
  Dimensions: { get: () => ({ width: 1920, height: 1080, scale: 1, fontScale: 1 }) },
  Easing: { linear: nothing },
  FlatList,
  Image: hostOf('Image'),
  PixelRatio: { get: () => 1, getPixelSizeForLayoutSize: (size: number) => size },
  Platform: { OS: 'kepler', isTV: true },
  Pressable,
  ScrollView: hostOf('ScrollView'),
  StyleSheet: { create: <Styles>(styles: Styles) => styles, absoluteFill: {}, hairlineWidth: 1 },
  Text: hostOf('Text'),
  TextInput: hostOf('TextInput'),
  TVFocusGuideView: hostOf('View'),
  useTVEventHandler: nothing,
  useWindowDimensions: () => ({ width: 1920, height: 1080, scale: 1, fontScale: 1 }),
  View: hostOf('View'),
}))
mock.module('@amazon-devices/react-native-async-storage__async-storage', () => ({
  default: { getItem: async () => null, setItem: async () => {}, removeItem: async () => {} },
}))
mock.module('@amazon-devices/react-native-w3cmedia', () => ({
  // No suite plays anything, so the player is only ever made.
  VideoPlayer: mock(),
  KeplerVideoSurfaceView: hostOf('View'),
}))

const LIBRARY = Bun.resolveSync('@raven/ui/settings', import.meta.dir)

/**
 * The workspace libraries resolve to the workspace's React and TanStack Query, where Metro gives
 * the app's bundle one of each: theirs become the app's here too, since a hook called from a
 * second copy throws and a query read from one finds no client.
 */
mock.module(Bun.resolveSync('react', LIBRARY), () => react)
mock.module(Bun.resolveSync('@tanstack/react-query', LIBRARY), () => reactQuery)

// React warns of every update a test makes outside `act` only once it is told this is one.
Reflect.set(globalThis, 'IS_REACT_ACT_ENVIRONMENT', true)

// No screen reaches a server: whatever a test has not seeded stays as it is while it loads.
globalThis.fetch = Object.assign(() => new Promise<Response>(nothing), { preconnect: nothing })
