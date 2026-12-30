import { Modal, type ModalProps } from 'react-native'

/**
 * Every way a device can be held. iOS turns the whole app upright under a `Modal` that names no
 * orientations, an iPad included, then turns it back once the modal goes.
 */
const EVERY_ORIENTATION = [
  'portrait',
  'portrait-upside-down',
  'landscape',
  'landscape-left',
  'landscape-right',
] as const satisfies ModalProps['supportedOrientations']

type ScreenModalProps = Required<Pick<ModalProps, 'children' | 'onRequestClose' | 'visible'>>

// What every sheet and dialog is drawn in: a clear layer over the whole screen, however the device is held.
export function ScreenModal({ children, onRequestClose, visible }: ScreenModalProps) {
  return (
    <Modal
      onRequestClose={onRequestClose}
      statusBarTranslucent
      supportedOrientations={[...EVERY_ORIENTATION]}
      transparent
      visible={visible}
    >
      {children}
    </Modal>
  )
}
