import jsQR from 'jsqr'
import { type RefObject, useEffect, useRef, useState } from 'react'

/** Where a camera scan stands. */
export const QR_SCANNER_STATES = {
  starting: 'starting',
  scanning: 'scanning',
  /** The viewer, or the browser, said no to the camera. */
  denied: 'denied',
  /** This browser has no camera to ask for. */
  unavailable: 'unavailable',
} as const

export type QrScannerState = (typeof QR_SCANNER_STATES)[keyof typeof QR_SCANNER_STATES]

/** How often a frame is read: often enough to feel at once, rarely enough to leave the page idle. */
const READ_EVERY_MS = 150

/** `HTMLMediaElement.HAVE_CURRENT_DATA`: a frame is there to read. */
const HAS_FRAME = 2

/** The back camera on a phone; a computer's one camera otherwise. */
const CAMERA = { video: { facingMode: 'environment' } } as const

/** Reads the text of a QR code in the video's frame, or null when it shows none. */
export type FrameDecoder = (video: HTMLVideoElement) => string | null

/** Draws the frame on a canvas of its own and hands its pixels to jsQR. */
const decodeFrame: FrameDecoder = (video) => {
  const canvas = document.createElement('canvas')
  canvas.width = video.videoWidth
  canvas.height = video.videoHeight
  const context = canvas.getContext('2d', { willReadFrequently: true })
  if (context === null || canvas.width === 0) return null
  context.drawImage(video, 0, 0)
  const { data, width, height } = context.getImageData(0, 0, canvas.width, canvas.height)
  return jsQR(data, width, height, { inversionAttempts: 'dontInvert' })?.data ?? null
}

/** Whether this browser can ask for a camera at all. */
export const canScanQr = (): boolean =>
  typeof navigator !== 'undefined' && !!navigator.mediaDevices?.getUserMedia

type UseQrScannerProps = {
  /** Heard with each QR code's text the camera reads, until the scan ends. */
  onScan: (text: string) => void
  /** Swapped only by tests, which have no camera frames to read. */
  decode?: FrameDecoder
}

type QrScanner = { videoRef: RefObject<HTMLVideoElement | null>; state: QrScannerState }

/**
 * Scans QR codes with the camera while the component is mounted: asks for the back camera, shows
 * it in the element `videoRef` names, and reads a frame every `READ_EVERY_MS`, handing each code
 * it reads to `onScan`. Unmounting stops the camera. A browser with no camera says `unavailable`,
 * one that is refused it `denied`, so the screen can offer the code typed in its place.
 */
export const useQrScanner = ({ onScan, decode = decodeFrame }: UseQrScannerProps): QrScanner => {
  const videoRef = useRef<HTMLVideoElement | null>(null)
  const [state, setState] = useState<QrScannerState>(() =>
    canScanQr() ? QR_SCANNER_STATES.starting : QR_SCANNER_STATES.unavailable,
  )
  const heard = useRef(onScan)
  useEffect(() => {
    heard.current = onScan
  }, [onScan])

  useEffect(() => {
    if (!canScanQr()) return
    const ended = { isEnded: false }
    const streams: MediaStream[] = []
    const timer = { id: 0 }

    const read = () => {
      const video = videoRef.current
      const text = video !== null && video.readyState >= HAS_FRAME ? decode(video) : null
      if (text !== null) heard.current(text)
    }

    navigator.mediaDevices
      .getUserMedia(CAMERA)
      .then((stream) => {
        streams.push(stream)
        if (ended.isEnded) return
        const video = videoRef.current
        if (video !== null) {
          video.srcObject = stream
          // Not waited on, and a refusal is not a refused camera: a muted inline video shows its frames.
          video.play().catch(() => undefined)
        }
        setState(QR_SCANNER_STATES.scanning)
        timer.id = window.setInterval(read, READ_EVERY_MS)
      })
      .catch(() => {
        if (!ended.isEnded) setState(QR_SCANNER_STATES.denied)
      })

    return () => {
      ended.isEnded = true
      window.clearInterval(timer.id)
      streams.forEach((stream) => stream.getTracks().forEach((track) => track.stop()))
    }
  }, [decode])

  return { videoRef, state }
}
