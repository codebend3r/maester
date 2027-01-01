import { isRecord } from '@raven/core'

/**
 * Reads a rendered React Native screen as VoiceOver and TalkBack do, and names what they could not
 * use. axe-core reads only a web page's DOM, so this holds the React Native apps to the rules of
 * its that a rendered tree can answer. Colors, sizes and the order of focus need a real screen.
 */

// A host element, as `screen.toJSON()` gives it.
type HostElement = {
  type: string
  props: Readonly<Record<string, unknown>>
  children: readonly unknown[]
}

// The element a text field is drawn as.
const TEXT_INPUT = 'TextInput'

// Why a screen reader could not use an element.
export const ACCESSIBILITY_RULES = {
  name: 'has no name to read out: give it an accessibilityLabel or text',
  role: 'can be pressed but says no role: give it an accessibilityRole',
  state: 'says no checked state: give it accessibilityState.checked',
  value: 'says no value: give it an accessibilityValue',
  nested:
    'is inside another accessible element, which hides it: make the outer one accessible={false}',
  halfHidden:
    'is hidden from VoiceOver but read by TalkBack: give it importantForAccessibility="no-hide-descendants"',
} as const
type Rule = (typeof ACCESSIBILITY_RULES)[keyof typeof ACCESSIBILITY_RULES]

const CHECKED_ROLES = new Set<unknown>(['checkbox', 'radio', 'switch'])
// A progress bar with no value is one that cannot say how far it is, as a spinner's is.
const VALUE_ROLES = new Set<unknown>(['adjustable', 'slider'])
// What Android is told of an element: to skip it with all it holds, or itself alone.
const HIDES_ALL = 'no-hide-descendants'
const HIDES_ITSELF = 'no'

const isHostElement = (value: unknown): value is HostElement =>
  isRecord(value) && typeof value.type === 'string' && isRecord(value.props)

const elementsOf = (value: unknown): readonly unknown[] => {
  if (Array.isArray(value)) return value
  return value === null || value === undefined ? [] : [value]
}

const childrenOf = ({ children }: HostElement): readonly unknown[] => elementsOf(children)

const isWords = (value: unknown): value is string => typeof value === 'string' && !!value.trim()

const isUndrawn = (style: unknown): boolean =>
  Array.isArray(style) ? style.some(isUndrawn) : isRecord(style) && style.display === 'none'

const isHidden = ({ props }: HostElement): boolean =>
  props['aria-hidden'] === true ||
  props.accessibilityElementsHidden === true ||
  props.importantForAccessibility === HIDES_ALL ||
  isUndrawn(props.style)

const labelOf = ({ props }: HostElement): unknown =>
  props['aria-label'] ?? props.accessibilityLabel ?? props.alt

// What a screen reader says for an element with no label of its own: the words inside it.
const wordsIn = (value: unknown): readonly string[] => {
  if (isWords(value)) return [value]
  if (!isHostElement(value) || isHidden(value)) return []
  const label = labelOf(value)
  return isWords(label) ? [label] : childrenOf(value).flatMap(wordsIn)
}

/**
 * iOS hides an element with all it holds through a prop Android does not read, so one that holds
 * words and does not tell Android the same is still read out there.
 */
const isHalfHidden = (element: HostElement): boolean => {
  const { props } = element
  if (props.accessibilityElementsHidden !== true || props['aria-hidden'] === true) return false
  if (props.importantForAccessibility === HIDES_ALL || isUndrawn(props.style)) return false
  const isSkipped = props.importantForAccessibility === HIDES_ITSELF
  const read = childrenOf(element).filter((child) => !isSkipped || isHostElement(child))
  return read.flatMap(wordsIn).length > 0
}

const hasName = (element: HostElement): boolean => {
  const { type, props } = element
  if (wordsIn(element).length > 0 || props.accessibilityLabelledBy !== undefined) return true
  return type === TEXT_INPUT && isWords(props.placeholder)
}

const roleOf = ({ props }: HostElement): unknown => props.role ?? props.accessibilityRole

const isPressable = ({ props }: HostElement): boolean =>
  typeof props.onClick === 'function' || typeof props.onPress === 'function'

// The elements a screen reader stops at. Text is one by itself, and its words are its name.
const isStop = (element: HostElement): boolean => {
  const { type, props } = element
  if (props.accessible === false) return false
  return props.accessible === true || type === TEXT_INPUT || isPressable(element)
}

const saysChecked = ({ props }: HostElement): boolean =>
  props['aria-checked'] !== undefined ||
  (isRecord(props.accessibilityState) && props.accessibilityState.checked !== undefined)

const saysValue = ({ props }: HostElement): boolean =>
  props['aria-valuenow'] !== undefined ||
  props['aria-valuetext'] !== undefined ||
  isRecord(props.accessibilityValue)

// A live region is read out as it changes, wherever it stands, so nothing has to stop at it.
const isLiveRegion = ({ props }: HostElement): boolean =>
  (props['aria-live'] ?? props.accessibilityLiveRegion ?? 'none') !== 'none'

type RuledProps = { element: HostElement; isInsideStop: boolean }

const brokenRulesOf = ({ element, isInsideStop }: RuledProps): readonly Rule[] => {
  if (isHidden(element)) return isHalfHidden(element) ? [ACCESSIBILITY_RULES.halfHidden] : []
  if (!isStop(element)) return []
  const role = roleOf(element)
  const checks = [
    { rule: ACCESSIBILITY_RULES.name, isBroken: !hasName(element) },
    {
      rule: ACCESSIBILITY_RULES.role,
      isBroken: isPressable(element) && element.type !== TEXT_INPUT && role === undefined,
    },
    {
      rule: ACCESSIBILITY_RULES.state,
      isBroken: CHECKED_ROLES.has(role) && !saysChecked(element),
    },
    { rule: ACCESSIBILITY_RULES.value, isBroken: VALUE_ROLES.has(role) && !saysValue(element) },
    { rule: ACCESSIBILITY_RULES.nested, isBroken: isInsideStop && !isLiveRegion(element) },
  ] as const
  return checks.filter(({ isBroken }) => isBroken).map(({ rule }) => rule)
}

// How the report names an element: its type, and whatever else tells it from its neighbours.
const describe = (element: HostElement): string => {
  const { type, props } = element
  // A hidden element's own words are what its report is about.
  const words = (isHidden(element) ? childrenOf(element) : [element])
    .flatMap(wordsIn)
    .join(' ')
    .slice(0, 60)
  const marks = [
    isWords(props.testID) ? ` testID="${props.testID}"` : '',
    isWords(words) ? ` "${words}"` : '',
  ]
  return `<${type}>${marks.join('')}`
}

type WalkProps = { value: unknown; path: readonly string[]; isInsideStop: boolean }

const walk = ({ value, path, isInsideStop }: WalkProps): readonly string[] => {
  if (!isHostElement(value)) return []
  const name = describe(value)
  const broken = brokenRulesOf({ element: value, isInsideStop }).map(
    (rule) => `${name} ${rule}\n    in ${path.slice(-4).join(' > ') || 'the screen'}`,
  )
  if (isHidden(value)) return broken
  const inside = childrenOf(value).flatMap((child) =>
    walk({ value: child, path: [...path, name], isInsideStop: isInsideStop || isStop(value) }),
  )
  return [...broken, ...inside]
}

// Everything on a rendered screen that a screen reader could not use, each once.
export const accessibilityProblems = (tree: unknown): readonly string[] => [
  ...new Set(elementsOf(tree).flatMap((value) => walk({ value, path: [], isInsideStop: false }))),
]

// Throws one Error naming every problem, so a suite's output says what to fix.
export const expectAccessible = (tree: unknown): void => {
  const problems = accessibilityProblems(tree)
  if (problems.length === 0) return
  throw new Error(`${problems.length} accessibility problems\n${problems.join('\n')}`)
}
