import type { CameraScanState } from '@raven/native/headless'
import type { ReactNode } from 'react'

export type CodeCameraProps = {
  /** Heard with the text of each QR code the camera reads. */
  onScanned: (text: string) => void
  /** What the line over the camera says as it starts, looks, or cannot look. */
  notes: Record<CameraScanState, string>
  /** What a screen reader calls the camera's picture. */
  name: string
}

/** The camera that reads a TV's QR code, which each platform has or has not. */
export type CodeCameraKit = { CodeCamera: (props: CodeCameraProps) => ReactNode }
