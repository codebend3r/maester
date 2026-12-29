import { signInErrorTextOf } from '@raven/core'
import { useState } from 'react'
import { StyleSheet, Text, TextInput, type TextInputProps, View } from 'react-native'

import { useSignIn } from '@/account/signIn'
import { ActionButton } from '@/components/ActionButton'
import { ScanPanel } from '@/components/ScanPanel'
import { SIGN_IN_ERROR_COPY, VEGA_COPY } from '@/copy'
import { COLOURS, DISPLAY_FONT, FONT_SIZES, RADII, SIGN_IN, SPACE } from '@/theme/tokens'

type FieldProps = TextInputProps & { label: string }

// A field the remote lands on, outlined in Raven's red while it does; the TV's keyboard types into it.
const Field = ({ label, ...input }: FieldProps) => {
  const [isFocused, setIsFocused] = useState(false)
  return (
    <TextInput
      {...input}
      accessibilityLabel={label}
      placeholder={label}
      placeholderTextColor={COLOURS.lichen}
      autoCapitalize="none"
      autoCorrect={false}
      onFocus={() => setIsFocused(true)}
      onBlur={() => setIsFocused(false)}
      style={[styles.field, isFocused && styles.focused]}
    />
  )
}

/**
 * Sign-in: the account's email and password, and beside them the one code a phone already signed
 * in scans to skip both. It leaves by itself once either gives this TV a session (`App`).
 */
export const SignInScreen = () => {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const { isBusy, error, submit, link, renewLink } = useSignIn({
    deviceName: VEGA_COPY.signIn.deviceName,
    isAsking: true,
  })
  const signIn = () => submit({ email, password })
  return (
    <View style={styles.page}>
      <View style={styles.form}>
        <Text accessibilityRole="header" style={styles.title}>
          {VEGA_COPY.signIn.title}
        </Text>
        <Field
          label={VEGA_COPY.signIn.email}
          value={email}
          onChangeText={setEmail}
          keyboardType="email-address"
        />
        <Field
          label={VEGA_COPY.signIn.password}
          value={password}
          onChangeText={setPassword}
          onSubmitEditing={signIn}
          secureTextEntry
        />
        {error !== null && (
          <Text accessibilityLiveRegion="polite" style={styles.error}>
            {signInErrorTextOf({ error, copy: SIGN_IN_ERROR_COPY })}
          </Text>
        )}
        <View style={styles.actions}>
          <ActionButton
            label={VEGA_COPY.signIn.submit}
            onPress={signIn}
            isDisabled={isBusy}
            hasTVPreferredFocus
          />
        </View>
      </View>
      {link !== null && <ScanPanel link={link} onRenew={renewLink} />}
    </View>
  )
}

const styles = StyleSheet.create({
  page: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: SPACE.edge,
    padding: SPACE.large,
  },
  form: { gap: SPACE.medium, width: SIGN_IN.form },
  title: { color: COLOURS.bark, fontFamily: DISPLAY_FONT, fontSize: FONT_SIZES.title },
  field: {
    paddingVertical: SPACE.medium,
    paddingHorizontal: SPACE.medium,
    borderRadius: RADII.card,
    borderWidth: 3,
    borderColor: 'transparent',
    backgroundColor: COLOURS.moss,
    color: COLOURS.bark,
    fontSize: FONT_SIZES.body,
  },
  focused: { borderColor: COLOURS.leafBright },
  error: { color: COLOURS.amber, fontSize: FONT_SIZES.body },
  actions: { flexDirection: 'row' },
})
