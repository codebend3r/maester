import { useState } from 'react'
import {
  KeyboardAvoidingView,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
  useWindowDimensions,
} from 'react-native'
import { autofillFor, keyboardFor } from '@raven/native/headless'

import {
  type FieldProps,
  type FormButtonProps,
  type FormKit,
  type FormProps,
} from '@/layouts/formKit'
import { FIELD_COPY, TOUCH_SCAN_COPY } from '@/layouts/copy'
import { Text } from '@/layouts/Text'
import { ShowSecretToggle } from '@/layouts/ShowSecretToggle'
import { useToneStyles, useTouchFormStyles } from '@/layouts/formStyles'
import { FormMasthead } from '@/layouts/FormMasthead'
import { scanPanelOf } from '@/layouts/ScanPanel'
import { SIZES } from '@/theme/appTheme'
import { useTheme } from '@/theme/useTheme'

// How wide the mark stands over a form.
const LOGO_WIDTH = SIZES.space6

/**
 * One column for the form. An iPad's code to scan, its `aside`, stands to the form's right
 * while the screen lies sideways, as sign-in holds an iPad, and under the form in a window
 * taller than it is wide.
 */
const Form = ({ title, children, aside }: FormProps) => {
  const formStyles = useTouchFormStyles()
  const { width, height } = useWindowDimensions()
  const isBeside = !!aside && width > height
  return (
    <KeyboardAvoidingView behavior="padding" style={formStyles.ground}>
      <ScrollView
        contentContainerStyle={[styles.columns, isBeside && styles.besideColumns]}
        keyboardShouldPersistTaps="handled"
      >
        <View style={[styles.content, isBeside && styles.besideContent]}>
          <FormMasthead formStyles={formStyles} logoWidth={LOGO_WIDTH} title={title} />
          {children}
        </View>
        {!!aside && <View style={[styles.aside, isBeside && styles.besideAside]}>{aside}</View>}
      </ScrollView>
    </KeyboardAvoidingView>
  )
}

const Field = ({
  label,
  value,
  onChangeText,
  onSubmit,
  placeholder,
  isSecret = false,
  isEmail = false,
  isNumber = false,
}: FieldProps) => {
  const formStyles = useTouchFormStyles()
  const [isShown, setShown] = useState(false)
  const muted = useTheme((theme) => theme.palette.muted)
  return (
    <View style={styles.field}>
      <Text style={formStyles.label}>{label}</Text>
      <TextInput
        accessibilityLabel={label}
        autoCapitalize="none"
        autoCorrect={false}
        {...autofillFor({ isSecret, isEmail })}
        keyboardType={keyboardFor({ isSecret, isEmail, isNumber })}
        onChangeText={onChangeText}
        onSubmitEditing={({ nativeEvent }) => onSubmit({ text: nativeEvent.text })}
        placeholder={placeholder}
        placeholderTextColor={muted}
        returnKeyType="go"
        secureTextEntry={isSecret && !isShown}
        style={formStyles.input}
        value={value}
      />
      {isSecret && (
        <ShowSecretToggle
          formStyles={formStyles}
          isShown={isShown}
          label={FIELD_COPY.showPassword}
          onToggle={() => setShown((shown) => !shown)}
        />
      )}
    </View>
  )
}

const FormButton = ({ label, onPress, tone, isDisabled = false }: FormButtonProps) => {
  const formStyles = useTouchFormStyles()
  const toneStyles = useToneStyles()
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: isDisabled }}
      disabled={isDisabled}
      onPress={onPress}
      style={({ pressed }) => [
        formStyles.button,
        toneStyles[tone].button,
        pressed && formStyles.focused,
        isDisabled && formStyles.disabled,
      ]}
    >
      <Text style={[formStyles.buttonText, toneStyles[tone].label]}>{label}</Text>
    </Pressable>
  )
}

// The phone and tablet form: one column under the thumb, lifted clear of the keyboard.
export const touchForm: FormKit = {
  Form,
  Field,
  FormButton,
  // Only an iPad is handed a code to show; an iPhone signs in with its keyboard and password manager.
  ScanPanel: scanPanelOf({
    sizes: SIZES,
    qrSide: SIZES.space8 * 4,
    note: TOUCH_SCAN_COPY.note,
    FormButton,
  }),
  useFormStyles: useTouchFormStyles,
}

const styles = StyleSheet.create({
  columns: {
    flexGrow: 1,
    justifyContent: 'center',
    gap: SIZES.space3,
    padding: SIZES.space5,
    width: '100%',
    maxWidth: SIZES.measure,
    alignSelf: 'center',
  },
  // The form on the left and the code on the right, centred together across the screen.
  besideColumns: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SIZES.space8,
    maxWidth: SIZES.measure * 2,
  },
  content: { gap: SIZES.space3 },
  besideContent: { flex: 1 },
  field: { gap: SIZES.space1 },
  aside: { alignItems: 'center', paddingTop: SIZES.space3 },
  besideAside: { flexShrink: 0, paddingTop: 0 },
})
