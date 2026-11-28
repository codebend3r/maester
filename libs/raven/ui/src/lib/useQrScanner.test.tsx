import { afterEach, describe, expect, it, mock } from 'bun:test'
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import { useEffect } from 'react'
import { type FrameDecoder, QR_SCANNER_STATES, canScanQr, useQrScanner } from '@/lib/useQrScanner'

type ScannerProps = { onScan: (text: string) => void; decode: FrameDecoder }

const Scanner = ({ onScan, decode }: ScannerProps) => {
  const { videoRef, state } = useQrScanner({ onScan, decode })
  useEffect(() => {
    // happy-dom never loads a frame, so the element says it has one.
    if (videoRef.current) Object.defineProperty(videoRef.current, 'readyState', { value: 4 })
  }, [videoRef])
  return (
    <>
      <video ref={videoRef} muted playsInline />
      <output>{state}</output>
    </>
  )
}

type CameraProps = { getUserMedia: () => Promise<unknown> }

const withCamera = ({ getUserMedia }: CameraProps) =>
  Object.defineProperty(navigator, 'mediaDevices', {
    value: { getUserMedia },
    configurable: true,
  })

/** A stream the video element takes, whose one track counts its stops. */
const streamOf = () => {
  const stop = mock(() => undefined)
  const stream = new MediaStream()
  Object.defineProperty(stream, 'getTracks', { value: () => [{ stop }] })
  return { stop, stream }
}

afterEach(() => {
  cleanup()
  Object.defineProperty(navigator, 'mediaDevices', { value: undefined, configurable: true })
})

describe('useQrScanner', () => {
  it('says the browser has no camera, and asks for none', () => {
    Object.defineProperty(navigator, 'mediaDevices', { value: undefined, configurable: true })
    expect(canScanQr()).toBe(false)
    render(<Scanner onScan={() => undefined} decode={() => null} />)
    expect(screen.getByText(QR_SCANNER_STATES.unavailable)).toBeInTheDocument()
  })

  it('says the camera was refused', async () => {
    withCamera({ getUserMedia: () => Promise.reject(new Error('NotAllowedError')) })
    render(<Scanner onScan={() => undefined} decode={() => null} />)
    expect(await screen.findByText(QR_SCANNER_STATES.denied)).toBeInTheDocument()
  })

  it('hands on each code a frame shows, and stops the camera as it goes', async () => {
    const { stop, stream } = streamOf()
    withCamera({ getUserMedia: async () => stream })
    const onScan = mock((_text: string) => undefined)
    const { unmount } = render(<Scanner onScan={onScan} decode={() => 'BCDF-GHJK'} />)
    expect(await screen.findByText(QR_SCANNER_STATES.scanning)).toBeInTheDocument()
    await waitFor(() => expect(onScan).toHaveBeenCalledWith('BCDF-GHJK'))
    unmount()
    expect(stop).toHaveBeenCalled()
  })

  it('reads nothing from a frame with no code', async () => {
    const { stream } = streamOf()
    withCamera({ getUserMedia: async () => stream })
    const onScan = mock((_text: string) => undefined)
    render(<Scanner onScan={onScan} decode={() => null} />)
    expect(await screen.findByText(QR_SCANNER_STATES.scanning)).toBeInTheDocument()
    await new Promise((resolve) => setTimeout(resolve, 400))
    expect(onScan).not.toHaveBeenCalled()
  })
})
