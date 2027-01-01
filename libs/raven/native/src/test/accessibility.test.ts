import { describe, expect, it } from 'bun:test'
import { ACCESSIBILITY_RULES, accessibilityProblems, expectAccessible } from '@/test/accessibility'

type Props = Record<string, unknown>

type HostProps = { type: string; props?: Props; children?: readonly unknown[] }
type PressableProps = Omit<HostProps, 'type'>

const host = ({ type, props = {}, children = [] }: HostProps) => ({ type, props, children })
const words = (text: string) => host({ type: 'Text', children: [text] })
const pressable = ({ props, children }: PressableProps) =>
  host({
    type: 'View',
    props: { accessible: true, onClick: () => undefined, ...props },
    children,
  })

const BUTTON = { accessibilityRole: 'button' } as const

const rulesBrokenBy = (tree: unknown) => {
  const problems = accessibilityProblems(tree).join('\n')
  return Object.values(ACCESSIBILITY_RULES).filter((rule) => problems.includes(rule))
}

describe('accessibilityProblems', () => {
  it('accepts a control named by its label, its words or a picture inside it', () => {
    expectAccessible([
      pressable({ props: { ...BUTTON, accessibilityLabel: 'Play' } }),
      pressable({ props: BUTTON, children: [words('Play')] }),
      pressable({ props: BUTTON, children: [host({ type: 'Image', props: { alt: 'Play' } })] }),
      host({ type: 'TextInput', props: { placeholder: 'Search' } }),
      null,
    ])
  })

  it('names a control with nothing to read out, or that says no role', () => {
    expect(
      rulesBrokenBy(pressable({ props: BUTTON, children: [host({ type: 'Image' })] })),
    ).toEqual([ACCESSIBILITY_RULES.name])
    expect(rulesBrokenBy(pressable({ children: [words('Play')] }))).toEqual([
      ACCESSIBILITY_RULES.role,
    ])
  })

  it('asks a switch whether it is on, and a slider where it stands', () => {
    const label = { accessibilityLabel: 'Autoplay' }
    expect(rulesBrokenBy(pressable({ props: { ...label, accessibilityRole: 'switch' } }))).toEqual([
      ACCESSIBILITY_RULES.state,
    ])
    expect(
      rulesBrokenBy(pressable({ props: { ...label, accessibilityRole: 'adjustable' } })),
    ).toEqual([ACCESSIBILITY_RULES.value])
    expectAccessible(
      pressable({
        props: {
          ...label,
          accessibilityRole: 'switch',
          accessibilityState: { checked: false },
        },
      }),
    )
  })

  it('finds what an outer control hides, but for a live region', () => {
    const row = (props: Props) =>
      pressable({
        props: { ...BUTTON, accessibilityLabel: 'Airbag' },
        children: [host({ type: 'View', props, children: [words('Saved')] })],
      })
    expect(rulesBrokenBy(row({ accessible: true }))).toEqual([ACCESSIBILITY_RULES.nested])
    expectAccessible(row({}))
    expectAccessible(row({ accessible: true, accessibilityLiveRegion: 'polite' }))
  })

  it('passes by what is hidden from a screen reader', () => {
    expectAccessible([
      host({
        type: 'View',
        props: { accessibilityElementsHidden: true },
        children: [pressable({})],
      }),
      host({
        type: 'View',
        props: { style: [{ display: 'none' }] },
        children: [pressable({})],
      }),
    ])
  })

  it('throws one error that names each problem once', () => {
    const nameless = () => pressable({ props: BUTTON })
    expect(() => expectAccessible([nameless(), nameless()])).toThrow('1 accessibility problems')
  })

  it('names words hidden from VoiceOver alone, and none hidden from both', () => {
    const onIos = { accessibilityElementsHidden: true }
    const skipped = { ...onIos, importantForAccessibility: 'no' }
    expect(rulesBrokenBy(host({ type: 'View', props: skipped, children: [words('C')] }))).toEqual([
      ACCESSIBILITY_RULES.halfHidden,
    ])
    expect(rulesBrokenBy(host({ type: 'Text', props: onIos, children: ['1:02'] }))).toEqual([
      ACCESSIBILITY_RULES.halfHidden,
    ])
    expectAccessible([
      host({ type: 'Text', props: skipped, children: ['1:02'] }),
      host({ type: 'View', props: skipped }),
      host({
        type: 'View',
        props: { ...onIos, importantForAccessibility: 'no-hide-descendants' },
        children: [words('C')],
      }),
    ])
  })
})
