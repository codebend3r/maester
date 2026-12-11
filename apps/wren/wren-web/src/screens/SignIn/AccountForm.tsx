import { SIGN_IN_COPY, resetNoticeOf, signInErrorsOf, WREN_ICONS } from '@raven/wren'
import { type FormEvent, useState } from 'react'
import type { SignInFlow } from '@/screens/SignIn/useSignInFlow'
import { COLORS, SIZES } from '@/theme/tokens'
import { BUTTON_SIZES, Button } from '@/ui/Button/Button'
import { TextField } from '@/ui/TextField/TextField'
import { TextLink } from '@/ui/TextLink/TextLink'
import { WrenIcon } from '@/ui/WrenIcon/WrenIcon'
import styles from '@/screens/SignIn/AccountForm.module.scss'

// How a banner reads: something gone wrong, or word that the reset email is on its way.
const BANNER_KINDS = {
  alert: { icon: WREN_ICONS.alert, role: 'alert' },
  word: { icon: WREN_ICONS.mail, role: 'status' },
} as const

type BannerProps = { text: string; isAlert: boolean }

// Why the last submit failed, or what Forgot password? came to, over the button, read out as it changes.
function Banner({ text, isAlert }: BannerProps) {
  const { icon, role } = isAlert ? BANNER_KINDS.alert : BANNER_KINDS.word
  return (
    <p className={styles.banner} role={role}>
      <WrenIcon color={COLORS.accentText} name={icon} size={SIZES.smallIcon} />
      <span>{text}</span>
    </p>
  )
}

// The password field's end button, and how the field shows what is typed, by whether the password shows.
const PASSWORD_TOGGLES = {
  show: { icon: WREN_ICONS.eye, label: SIGN_IN_COPY.showPassword, type: 'password' },
  hide: { icon: WREN_ICONS.eyeOff, label: SIGN_IN_COPY.hidePassword, type: 'text' },
} as const

type AccountFormProps = { flow: SignInFlow }

/**
 * The Raven account's email and password, what went wrong with them, and Sign in. Forgot
 * password? emails the typed address a link to choose a new one on Raven's web app.
 */
export function AccountForm({ flow }: AccountFormProps) {
  const { email, setEmail, password, setPassword, isBusy, error, submitAccount } = flow
  const [isPasswordShown, setIsPasswordShown] = useState(false)
  const errors = signInErrorsOf({ error, email, password })
  const reset = resetNoticeOf({ notice: flow.resetNotice, email })
  const { type, ...toggle } = isPasswordShown ? PASSWORD_TOGGLES.hide : PASSWORD_TOGGLES.show
  const submit = (event: FormEvent) => {
    event.preventDefault()
    submitAccount()
  }
  return (
    <form className={styles.form} noValidate onSubmit={submit}>
      <TextField
        autoCapitalize="none"
        autoComplete="email"
        autoCorrect="off"
        enterKeyHint="go"
        error={errors.email ?? reset.email}
        icon={WREN_ICONS.mail}
        inputMode="email"
        label={SIGN_IN_COPY.email}
        name="email"
        onChangeText={setEmail}
        placeholder={SIGN_IN_COPY.emailPlaceholder}
        type="email"
        value={email}
      />
      <TextField
        action={{ ...toggle, onPress: () => setIsPasswordShown(!isPasswordShown) }}
        autoCapitalize="none"
        autoComplete="current-password"
        autoCorrect="off"
        enterKeyHint="go"
        error={errors.password}
        icon={WREN_ICONS.lock}
        label={SIGN_IN_COPY.password}
        name="password"
        onChangeText={setPassword}
        placeholder={SIGN_IN_COPY.passwordPlaceholder}
        type={type}
        value={password}
      />
      {errors.banner !== null && <Banner isAlert text={errors.banner} />}
      {reset.banner !== null && <Banner {...reset.banner} />}
      <Button isLoading={isBusy} isSubmit label={SIGN_IN_COPY.signIn} size={BUTTON_SIZES.large} />
      <div className={styles.forgot}>
        <TextLink label={SIGN_IN_COPY.forgot} onPress={flow.requestReset} />
      </div>
    </form>
  )
}
