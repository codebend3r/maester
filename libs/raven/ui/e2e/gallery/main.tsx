import '@/styles'
import { NOTIFICATION_TONES, RESOLUTIONS, VIDEO_CODECS, codecLabel } from '@raven/core'
import { createRoot } from 'react-dom/client'
import { MemoryRouter } from 'react-router-dom'

import { BUTTON_TONES, Button, ButtonLink } from '@/components/Button/Button'
import { QrCode } from '@/components/QrCode/QrCode'
import { CodecChip, ResolutionChip } from '@/components/ResolutionChip/ResolutionChip'
import { Toaster } from '@/components/Toaster/Toaster'
import { useToasts } from '@/stores/toasts'

const GALLERY_COPY = {
  title: 'Shared components',
  buttons: 'Buttons',
  link: 'Open the library',
  disabled: 'Disabled',
  play: 'Play',
  chips: 'Picture chips',
  code: 'Scan to sign in',
  codes: 'Codes',
  toast: 'The library was scanned.',
} as const

const CODE_VALUE = 'https://raven.maester.tv/link?code=ABCD'

// Every component this library draws by itself, on one page the accessibility suite reads.
const Gallery = () => (
  <main>
    <h1>{GALLERY_COPY.title}</h1>
    <section>
      <h2>{GALLERY_COPY.buttons}</h2>
      {Object.values(BUTTON_TONES).map((tone) => (
        <Button key={tone} icon="play" tone={tone}>
          {tone}
        </Button>
      ))}
      <Button aria-label={GALLERY_COPY.play} icon="play" />
      <Button disabled>{GALLERY_COPY.disabled}</Button>
      <ButtonLink to="/">{GALLERY_COPY.link}</ButtonLink>
    </section>
    <section>
      <h2>{GALLERY_COPY.chips}</h2>
      {Object.values(RESOLUTIONS).map((resolution) => (
        <ResolutionChip key={resolution} resolution={resolution} />
      ))}
      <CodecChip codec={codecLabel(VIDEO_CODECS.hevc)} />
    </section>
    <section>
      <h2>{GALLERY_COPY.codes}</h2>
      <QrCode label={GALLERY_COPY.code} value={CODE_VALUE} />
    </section>
    <Toaster />
  </main>
)

useToasts.setState({
  toasts: Object.values(NOTIFICATION_TONES).map((tone, id) => ({
    id,
    message: GALLERY_COPY.toast,
    isLogged: false,
    tone,
  })),
})

const root = document.getElementById('root')
if (root === null) throw new Error('The gallery has no root.')
createRoot(root).render(
  <MemoryRouter>
    <Gallery />
  </MemoryRouter>,
)
