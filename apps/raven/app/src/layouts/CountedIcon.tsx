import { Icon } from '@raven/native'
import type { ComponentProps } from 'react'
import { StyleSheet, View } from 'react-native'

import { Text } from '@/layouts/Text'
import { themedStyles } from '@/theme/useTheme'

// The badge's number as a share of its icon, and the badge round it as shares of the number.
const NUMBER = 0.55
const BADGE = { size: 1.5, padding: 0.36, over: 0.6, past: 0.75 } as const

type CountedIconProps = ComponentProps<typeof Icon> & {
  // The number on the badge at the icon's corner; none draws no badge.
  count: number
}

/**
 * An icon with a number on a badge at its top right, as Streams wears how many people are
 * streaming. The control around it says the number aloud.
 */
export const CountedIcon = ({ count, ...icon }: CountedIconProps) => {
  const styles = useStyles()
  const number = Math.round(icon.size * NUMBER)
  const size = Math.round(number * BADGE.size)
  return (
    <View>
      <Icon {...icon} />
      {count > 0 && (
        <View
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
          style={[
            styles.badge,
            {
              minWidth: size,
              height: size,
              paddingHorizontal: Math.round(number * BADGE.padding),
              top: -Math.round(number * BADGE.over),
              right: -Math.round(number * BADGE.past),
              borderRadius: size / 2,
            },
          ]}
        >
          {/* The badge keeps the icon's scale, so its number does too. */}
          <Text
            allowFontScaling={false}
            style={[styles.number, { fontSize: number, lineHeight: size }]}
          >
            {count}
          </Text>
        </View>
      )}
    </View>
  )
}

const useStyles = themedStyles((colours) =>
  StyleSheet.create({
    badge: { position: 'absolute', alignItems: 'center', backgroundColor: colours.accent },
    number: { color: colours.onAccent, fontWeight: '600' },
  }),
)
