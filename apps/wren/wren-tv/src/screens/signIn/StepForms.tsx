import { SIGN_IN_STEPS, type SignInStep, autofillFor, keyboardFor } from '@raven/native/headless'
import { SIGN_IN_COPY, resetNoticeOf, signInErrorsOf, WREN_ICONS } from '@raven/wren'
import type { ComponentType } from 'react'
import { Text, View } from 'react-native'
import type { SignInFlow } from '@raven/wren-native'

import { RADIUS, SIZE, SPACE, TYPE } from '@/theme/tvTokens'
import { themedStyles, useWrenTheme } from '@/theme/wrenTheme'
import { BUTTON_TONES, FocusButton } from '@/ui/FocusButton'
import { TextField } from '@/ui/TextField'
import { WrenIcon } from '@/ui/WrenIcon'

const useStyles = themedStyles(({ colors }) => ({
  form: { gap: SPACE.s4, width: SIZE.fieldWidth },
  banner: {
    alignItems: 'flex-start',
    backgroundColor: colors.accentSoft,
    borderRadius: RADIUS.item,
    flexDirection: 'row',
    gap: SPACE.s3,
    padding: SPACE.s3,
  },
  bannerText: { ...TYPE.body, color: colors.text, flex: 1 },
  notice: { ...TYPE.body, color: colors.text2 },
}))

// What each step's form is handed: the flow that runs it, and where a finished one goes.
type StepFormProps = { flow: SignInFlow; onDone: () => void }

// How a banner reads: something gone wrong, or word that the reset email is on its way.
const BANNER_KINDS = {
  alert: { icon: WREN_ICONS.alert, role: 'alert' },
  word: { icon: WREN_ICONS.mail, role: 'text' },
} as const

type BannerProps = { text: string; isAlert: boolean }

// Why the last submit failed, or what Forgot password? came to, over the button, read out as it changes.
function Banner({ text, isAlert }: BannerProps) {
  const styles = useStyles()
  const { colors } = useWrenTheme()
  const { icon, role } = isAlert ? BANNER_KINDS.alert : BANNER_KINDS.word
  return (
    <View
      accessibilityLiveRegion="polite"
      accessibilityRole={role}
      accessible
      style={styles.banner}
    >
      <WrenIcon color={colors.accentText} name={icon} size={SIZE.iconSmall} />
      <Text style={styles.bannerText}>{text}</Text>
    </View>
  )
}

const EMAIL_KEYBOARD = keyboardFor({ isSecret: false, isEmail: true, isNumber: false })
const PASSWORD_KEYBOARD = keyboardFor({ isSecret: true, isEmail: false, isNumber: false })
const EMAIL_AUTOFILL = autofillFor({ isSecret: false, isEmail: true })
const PASSWORD_AUTOFILL = autofillFor({ isSecret: true, isEmail: false })

/**
 * The raven account's email and password on the TV's keyboard, what went wrong with them, and
 * Sign in. A TV's keyboard has no Show password: the system hides what is typed as it is typed.
 * Forgot password? emails the typed address a link to choose a new one on a phone or a computer.
 */
function AccountForm({ flow }: StepFormProps) {
  const styles = useStyles()
  const { email, setEmail, password, setPassword, isBusy, error, submitAccount } = flow
  const errors = signInErrorsOf({ error, email, password })
  const reset = resetNoticeOf({ notice: flow.resetNotice, email })
  const submit = () => submitAccount()
  // The email's Next with no password yet only closes the keyboard: there is nothing to refuse.
  const submitIfWhole = () => {
    if (password !== '') submit()
  }
  // The keyboard's Go can come before the typed password reaches the state.
  const submitTyped = (typed: string) => {
    setPassword(typed)
    submitAccount({ password: typed })
  }
  return (
    <View style={styles.form}>
      <TextField
        {...EMAIL_AUTOFILL}
        error={errors.email ?? reset.email}
        hasPreferredFocus
        keyboardType={EMAIL_KEYBOARD}
        label={SIGN_IN_COPY.email}
        onChangeText={setEmail}
        onSubmitEditing={submitIfWhole}
        placeholder={SIGN_IN_COPY.emailPlaceholder}
        returnKeyType="next"
        value={email}
      />
      <TextField
        {...PASSWORD_AUTOFILL}
        error={errors.password}
        keyboardType={PASSWORD_KEYBOARD}
        label={SIGN_IN_COPY.password}
        onChangeText={setPassword}
        onSubmitEditing={({ nativeEvent }) => submitTyped(nativeEvent.text)}
        placeholder={SIGN_IN_COPY.passwordPlaceholder}
        returnKeyType="go"
        secureTextEntry
        value={password}
      />
      {errors.banner !== null && <Banner isAlert text={errors.banner} />}
      {reset.banner !== null && <Banner {...reset.banner} />}
      <FocusButton
        isDisabled={isBusy}
        label={SIGN_IN_COPY.signIn}
        onPress={submit}
        text={SIGN_IN_COPY.signIn}
        tone={BUTTON_TONES.primary}
      />
      <FocusButton
        isDisabled={flow.isResetting}
        label={SIGN_IN_COPY.forgot}
        onPress={flow.requestReset}
        text={SIGN_IN_COPY.forgot}
      />
    </View>
  )
}

// A server without media tickets, said before the tabs.
function TicketsOffForm({ onDone }: StepFormProps) {
  const styles = useStyles()
  return (
    <View style={styles.form}>
      <Text accessibilityLiveRegion="polite" style={styles.notice}>
        {SIGN_IN_COPY.ticketsOff}
      </Text>
      <FocusButton
        hasPreferredFocus
        label={SIGN_IN_COPY.continue}
        onPress={onDone}
        text={SIGN_IN_COPY.continue}
        tone={BUTTON_TONES.primary}
      />
    </View>
  )
}

// The form each step of sign-in draws.
export const SIGN_IN_VIEWS = {
  [SIGN_IN_STEPS.account]: AccountForm,
  [SIGN_IN_STEPS.ticketsOff]: TicketsOffForm,
} as const satisfies Record<SignInStep['kind'], ComponentType<StepFormProps>>
