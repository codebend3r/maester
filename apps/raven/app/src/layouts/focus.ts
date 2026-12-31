import { useNavigation, useRoute } from 'expo-router'
import { oneOf } from '@raven/core'
import { pressedKeyOf } from '@raven/native/headless'
import { type RefObject, useCallback, useEffect, useRef } from 'react'
import { type LayoutChangeEvent, TVEventHandler } from 'react-native'

import { requestTVFocus } from '@/layouts/tvFocus'
import {
  RESTORE_PHASES,
  coverScreen,
  drawCard,
  isCardInPhase,
  isOpeningIn,
  leaveScreen,
  openOn,
  rememberOpener,
  settleScreen,
  spendAsk,
  takeOpener,
  useScreenFocus,
} from '@/stores/screenFocus'
import { forgetShelf, placeShelf } from '@/stores/shelfBands'

// The navigator's events for its screen coming to the front and going behind another.
const SCREEN_EVENTS = { focus: 'focus', blur: 'blur' } as const

type UseScreenTurnProps = { isToFront: boolean; onTurn: () => void }

/**
 * Calls `onTurn` each time the screen turns to the front (`isToFront`), once another on top of it
 * has gone, or away from it, as another covers it: never as it mounts, and never while it stays
 * where it is. It listens to the navigator's events rather than reading `useIsFocused`, which
 * drew every card on the screen again on every push and every pop, Home's hundreds among them,
 * just as the remote's press wanted the screen to move.
 */
const useScreenTurn = ({ isToFront, onTurn }: UseScreenTurnProps): void => {
  const navigation = useNavigation()
  const latest = useRef(onTurn)
  useEffect(() => {
    latest.current = onTurn
  })
  useEffect(() => {
    // The navigator says `focus` once more as a screen first shows, which is no turn.
    let wasInFront = navigation.isFocused()
    const turn = (isInFront: boolean) => () => {
      if (wasInFront !== isInFront && isInFront === isToFront) latest.current()
      wasInFront = isInFront
    }
    const stopFocus = navigation.addListener(SCREEN_EVENTS.focus, turn(true))
    const stopBlur = navigation.addListener(SCREEN_EVENTS.blur, turn(false))
    return () => {
      stopFocus()
      stopBlur()
    }
  }, [navigation, isToFront])
}

type UseFocusOnMountProps = {
  view: RefObject<unknown>
  isAsked?: boolean
}

/**
 * Asks the remote's focus for the view `view` holds once, as it is drawn, when `isAsked` was
 * true then. A view that mounts asking through `hasTVPreferredFocus` asks before it is in the
 * window, and the fork retries that only once, which on Android TV is still too early: the
 * screen opened with nothing focused.
 */
export const useFocusOnMount = ({ view, isAsked = true }: UseFocusOnMountProps): void => {
  const isAskedOnMount = useRef(isAsked)
  useEffect(() => {
    if (isAskedOnMount.current) requestTVFocus(view.current)
  }, [view])
}

// Whether the screen still gives its opening focus, and the way to say something has had it.
type OpeningFocus = { isOpening: boolean; settle: () => void }

/**
 * The screen's opening focus, which any part of its TV layout may read: `isOpening` is true
 * until anything on the screen has had the focus, and `settle` says something has.
 */
export const useOpeningFocus = (): OpeningFocus => {
  const screen = useRoute().key
  const isOpening = useScreenFocus((state) => isOpeningIn({ state, screen }))
  return { isOpening, settle: () => settleScreen({ screen }) }
}

/**
 * A TV layout's hold on its screen's focus, taken once per screen by its outermost layout: its
 * opening focus, and as another screen covers it, an opener no card took when it last came back
 * let go, so no later return asks for it. The screen's focus is forgotten with the layout.
 */
export const useScreenFocusScope = (): OpeningFocus => {
  const screen = useRoute().key
  useScreenTurn({ isToFront: false, onTurn: () => coverScreen({ screen }) })
  /**
   * A layout that takes another's place on the same route (Home's, on a server switch) first
   * draws with the entry it leaves, and again with a fresh one once this forgets it.
   */
  useEffect(() => () => leaveScreen({ screen }), [screen])
  return useOpeningFocus()
}

type IsInFrontProps = { screen: string }

// Whether the screen `screen` is still the one in front; stable for as long as its caller lives.
export type IsInFront = (props: IsInFrontProps) => boolean

type UseReturnAsksProps = {
  screen: string | null
  card: string
  view: RefObject<unknown>
  isInFront: IsInFront
}

/**
 * How long after the transition ends a returning card asks a last time. On tvOS an ask as the
 * transition ends can still be refused, and the focus engine then gives the remote to the
 * screen's top left control (Home's Search): under Home's hero, the card the screen was opened
 * from can sit at the foot of the screen, below a Continue watching row added while it was
 * covered, until the shelves settle. Home's shelves also bring the card's shelf into view as it
 * asks (`Shelf.focus`), since the engine refuses a view the shelves clip.
 */
const LAST_ASK_MS = 400

// The Siri Remote's swipes, as the fork names them, which move the remote as its arrows do.
export const REMOTE_SWIPES = {
  left: 'swipeLeft',
  right: 'swipeRight',
  up: 'swipeUp',
  down: 'swipeDown',
} as const

const isSwipe = oneOf(Object.values(REMOTE_SWIPES))

type WaitForLastAskProps = { onAsk: () => void }

/**
 * Calls `onAsk` once `LAST_ASK_MS` have passed, unless the remote is pressed first: the viewer has
 * moved on by then, and an ask would take the remote back from where they went. Gives the way to
 * stop waiting.
 */
const waitForLastAsk = ({ onAsk }: WaitForLastAskProps): (() => void) => {
  const stop = () => {
    clearTimeout(timer)
    remote.remove()
  }
  const timer = setTimeout(() => {
    stop()
    onAsk()
  }, LAST_ASK_MS)
  const remote = TVEventHandler.addListener((event) => {
    if (pressedKeyOf(event) !== null || isSwipe(event.eventType)) stop()
  })
  return stop
}

/**
 * The asks of the card the screen `screen` names as taking the focus back: once as it is returning,
 * again as the transition that brings the screen back ends (`asked`), and a last time `LAST_ASK_MS`
 * later while the screen is still in front and the remote has not been pressed, for tvOS, whose
 * engine can refuse that one too. Each follows the store's word in an effect, so a layout that
 * reads the same word in a layout effect (Home's shelves, which bring the card's shelf into view)
 * acts before it.
 */
export const useReturnAsks = ({ screen, card, view, isInFront }: UseReturnAsksProps): void => {
  const isReturning = useScreenFocus(
    (state) =>
      screen !== null && isCardInPhase({ state, screen, card, phase: RESTORE_PHASES.returning }),
  )
  const isAsked = useScreenFocus(
    (state) =>
      screen !== null && isCardInPhase({ state, screen, card, phase: RESTORE_PHASES.asked }),
  )
  const stopLastAsk = useRef<(() => void) | null>(null)
  useEffect(() => () => stopLastAsk.current?.(), [])
  useEffect(() => {
    if (isReturning) requestTVFocus(view.current)
  }, [isReturning, view])
  useEffect(() => {
    if (screen === null || !isAsked) return
    spendAsk({ screen })
    requestTVFocus(view.current)
    /**
     * Kept past `isAsked` turning false, which spending the ask does at once; cleared only as the
     * view goes. A screen pushed over this one within the wait keeps the focus: asked from a
     * screen behind it, the card took the remote off Android TV's screen altogether.
     */
    stopLastAsk.current = waitForLastAsk({
      onAsk: () => {
        if (isInFront({ screen })) requestTVFocus(view.current)
      },
    })
  }, [isAsked, isInFront, screen, view])
}

type UseOpeningCardProps = UseFocusOnMountProps & {
  // The card's place on its screen, as `useOpenerFocus` has it.
  place: string
  shelf: string
}

/**
 * The card that takes its screen's opening focus, when `isAsked` was true as it was drawn: it asks
 * as it is drawn, and again as the transition that reveals its screen ends. Call it after
 * `useOpenerFocus`, which makes the second ask.
 */
export const useOpeningCard = ({
  view,
  isAsked = true,
  place,
  shelf,
}: UseOpeningCardProps): void => {
  const screen = useRoute().key
  const isAskedOnMount = useRef(isAsked)
  useFocusOnMount({ view, isAsked })
  useEffect(() => {
    if (isAskedOnMount.current) openOn({ screen, card: place, shelf })
  }, [screen, place, shelf])
}

type UseOpenerFocusProps = {
  // The card's place on its screen, unique there.
  place: string
  // The shelf the card sits on, for the layout to bring into view as the card takes the focus back; none off a shelf.
  shelf?: string | null
  view: RefObject<unknown>
}

/**
 * A card's part in taking the focus back to the card another screen was opened from. The card
 * calls `remember` as it opens one; when this screen returns, the card remembered takes the
 * opener and asks for the remote's focus, whether its view lived on under the screen on top or
 * mounted afresh there; it says as it is drawn and as it goes, so a return whose card has gone
 * gives the screen's opening focus instead.
 */
export const useOpenerFocus = ({
  place,
  shelf = null,
  view,
}: UseOpenerFocusProps): { remember: () => void } => {
  const screen = useRoute().key
  useEffect(() => {
    drawCard({ screen, card: place, isDrawn: true })
    return () => drawCard({ screen, card: place, isDrawn: false })
  }, [screen, place])
  useScreenTurn({ isToFront: true, onTurn: () => takeOpener({ screen, card: place }) })
  const navigation = useNavigation()
  const isInFront = useCallback<IsInFront>(() => navigation.isFocused(), [navigation])
  useReturnAsks({ screen, card: place, view, isInFront })
  return { remember: () => rememberOpener({ screen, card: place, shelf }) }
}

// What a shelf gives its root view to say where it stands.
type ShelfBandHandlers = { onLayout: (event: LayoutChangeEvent) => void }

/**
 * A shelf's part in bringing itself into view as a card on it takes the focus back: it says
 * where it stands on its screen, under the key `shelf` its cards name, as it is laid out, and
 * forgets it as it goes.
 */
export const useShelfBand = (shelf: string): ShelfBandHandlers => {
  const screen = useRoute().key
  useEffect(() => () => forgetShelf({ screen, shelf }), [screen, shelf])
  return {
    onLayout: ({ nativeEvent: { layout } }) =>
      placeShelf({ screen, shelf, band: { top: layout.y, height: layout.height } }),
  }
}
