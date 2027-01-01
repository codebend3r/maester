import { type ComponentRef, useRef } from 'react'
import { View } from 'react-native'

import { RowButton, openActions } from '@/layouts/SettingsButtons.touch'
import type {
  SettingsButtonFace,
  SettingsPicture,
  SettingsProfileRowProps,
} from '@/layouts/settingsKit'
import { useTouchLook } from '@/layouts/settingsLook.touch'
import { SettingsProfile as ProfileRow, SettingsWords } from '@/layouts/settingsParts.touch'

type PictureButtonProps = { picture: SettingsPicture; text: string }

// Changes the picture: at once where there is one thing to do, else the sheet that asks which.
const PictureButton = ({ picture, text }: PictureButtonProps) => {
  const view = useRef<ComponentRef<typeof View>>(null)
  const { name, isDisabled, actions } = picture
  const [only, ...others] = actions
  const press: SettingsButtonFace['onPress'] = () => {
    if (only !== undefined && others.length === 0) return only.onPress()
    openActions({ title: name, actions, anchor: view })
  }
  return <RowButton isDisabled={isDisabled} name={name} onPress={press} text={text} view={view} />
}

/**
 * Who is signed in, with the way to change their picture: at the row's end on a tablet, in a row
 * of its own on a phone.
 */
export const SettingsProfile = ({ picture = null, ...profile }: SettingsProfileRowProps) => {
  const { styles, isTablet } = useTouchLook()
  return (
    <>
      <ProfileRow {...profile}>
        {picture !== null && isTablet && <PictureButton picture={picture} text={picture.name} />}
      </ProfileRow>
      {picture !== null && !isTablet && (
        <View style={[styles.edge, styles.row]}>
          <SettingsWords label={picture.label} />
          <PictureButton picture={picture} text={picture.text} />
        </View>
      )}
    </>
  )
}
