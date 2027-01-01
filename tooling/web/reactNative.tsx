import { mock } from 'bun:test'
import { type ReactElement, type ReactNode, act, createElement } from 'react'
import { createRoot } from 'test-renderer'

/**
 * React Native as the shared native libraries' accessibility suites draw it: each primitive a host
 * element of its own name, holding the props a screen reader is told of. bun cannot load the real
 * one, whose source is Flow over native modules no computer has. A suite preloads this file.
 */

// React then runs what `act` holds at once, and says nothing of it.
Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })

type HostProps = Readonly<Record<string, unknown>> & { children?: ReactNode }

const hostOf = (name: string) => (props: HostProps) => createElement(name, props)

const nothing = () => undefined
const same = (value: number): number => value
const withSame = () => same

// A value that is where it was last set, since nothing here moves.
class StillValue {
  constructor(private value: number) {}
  setValue = (value: number): void => {
    this.value = value
  }
  interpolate = (): number => this.value
}

const still = () => ({ start: nothing, stop: nothing })

mock.module('react-native', () => ({
  AccessibilityInfo: {
    addEventListener: () => ({ remove: nothing }),
    isReduceMotionEnabled: async () => true,
  },
  Animated: {
    parallel: still,
    timing: still,
    useAnimatedValue: (value: number) => new StillValue(value),
    Value: StillValue,
    View: hostOf('View'),
  },
  Easing: { back: withSame, cubic: same, in: withSame, out: withSame },
  Image: hostOf('Image'),
  Platform: { OS: 'ios', isTV: false, select: nothing },
  StyleSheet: { absoluteFill: {}, create: <Styles,>(styles: Styles) => styles },
  Text: hostOf('Text'),
  useColorScheme: () => 'dark',
  View: hostOf('View'),
}))

mock.module('react-native-svg', () => ({
  default: hostOf('Svg'),
  Defs: hostOf('Defs'),
  LinearGradient: hostOf('LinearGradient'),
  Path: hostOf('Path'),
  Rect: hostOf('Rect'),
  Stop: hostOf('Stop'),
}))

// Draws `view` and hands back its host elements, as the accessibility audit reads them.
export const drawn = async (view: ReactElement): Promise<unknown> => {
  const root = createRoot()
  await act(async () => {
    root.render(view)
  })
  const tree = root.container.toJSON()
  await act(async () => {
    root.unmount()
  })
  return tree
}
