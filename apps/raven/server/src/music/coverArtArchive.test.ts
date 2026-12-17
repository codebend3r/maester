import { CONTENT_TYPES, HEADERS } from '@shared/server'
import { describe, expect, it } from 'vitest'
import {
  ARCHIVE_ADDRESSES,
  ARCHIVE_EXTENSIONS,
  ARCHIVE_HEADER_BYTES,
  ARCHIVE_TYPES,
  archiveHeader,
  archiveImageOf,
  archiveImagesOf,
  archiveRefOf,
  coverArtRequest,
  isArchiveMissing,
  isCleanCover,
} from '@/music/coverArtArchive'
import type { OutboundFetch } from '@/outboundFetch'

const RELEASE = '76df3287-6cda-33eb-8e9a-044b5e15ffdd'

const front = (comment: string): boolean => isCleanCover({ types: [ARCHIVE_TYPES.front], comment })

describe('isCleanCover', () => {
  it('takes the front alone, with nothing said of it or nothing that matters', () => {
    expect(front('')).toBe(true)
    expect(front('digital booklet front, 3000px')).toBe(true)
    expect(front('Mobile Fidelity pressing')).toBe(true)
  })

  it('passes over a picture filed under any type beside the front', () => {
    const withType = (type: string): boolean =>
      isCleanCover({ types: [ARCHIVE_TYPES.front, type], comment: '' })
    expect(
      ['Sticker', 'Obi', 'Watermark', 'Raw/Unedited', 'Back', 'Spine', 'Booklet', 'Other'].map(
        withType,
      ),
    ).toEqual(Array.from({ length: 8 }, () => false))
  })

  it('passes over a picture whose comment mentions something laid over the artwork', () => {
    const comments = [
      'with hype sticker',
      'Front with Sticker',
      'with OBI strip',
      'slipcase',
      'in slip case',
      'slipcover front',
      'O-card',
      'still in shrink wrap',
      'shrinkwrapped copy',
      'sealed copy',
      'promo stamp on front',
      'cut-out copy',
      'punch hole in corner',
      'price tag',
      'watermarked scan',
      'cellophane on',
    ]
    expect(comments.filter(front)).toEqual([])
  })

  it('takes a picture whose comment says the thing is not there', () => {
    const comments = [
      'no sticker',
      'without the hype sticker',
      'w/o obi',
      'sticker removed',
      'stickerless scan',
      'watermark-free',
    ]
    expect(comments.filter((comment) => !front(comment))).toEqual([])
    // One denial does not clear another thing that is there.
    expect(front('no sticker, with obi')).toBe(false)
  })
})

describe('archiveImagesOf', () => {
  it("reads a release's fronts, the main one first, with an id given as text or a number", () => {
    const body = {
      images: [
        { id: '11', types: ['Back'], front: false, image: `http://x/${RELEASE}/11.jpg` },
        {
          id: 12,
          types: [ARCHIVE_TYPES.front, 'Sticker'],
          front: false,
          comment: 'hype sticker',
          image: `http://x/${RELEASE}/12.JPEG`,
        },
        {
          id: '13',
          types: [ARCHIVE_TYPES.front],
          front: true,
          image: `http://x/${RELEASE}/13.png`,
        },
        {
          id: '14',
          types: [ARCHIVE_TYPES.front],
          front: false,
          image: `http://x/${RELEASE}/14.pdf`,
        },
        {
          id: 'front',
          types: [ARCHIVE_TYPES.front],
          front: false,
          image: `http://x/${RELEASE}/15.jpg`,
        },
        'not a picture',
      ],
    }
    expect(archiveImagesOf({ release: RELEASE, body })).toEqual([
      {
        release: RELEASE,
        id: '13',
        extension: ARCHIVE_EXTENSIONS.png,
        types: [ARCHIVE_TYPES.front],
        comment: '',
        isMainFront: true,
      },
      {
        release: RELEASE,
        id: '12',
        extension: ARCHIVE_EXTENSIONS.jpg,
        types: [ARCHIVE_TYPES.front, 'Sticker'],
        comment: 'hype sticker',
        isMainFront: false,
      },
    ])
    expect(archiveImagesOf({ release: RELEASE, body: null })).toEqual([])
  })
})

describe('an archive cover as an album stores it', () => {
  it('names one picture of a release, and reads back as it', () => {
    const image = { release: RELEASE, id: '829521842', extension: ARCHIVE_EXTENSIONS.jpg } as const
    expect(archiveRefOf(image)).toBe(`${RELEASE}/829521842.jpg`)
    expect(archiveImageOf(archiveRefOf(image))).toEqual(image)
    expect(archiveImageOf(`${RELEASE}/7.png`)).toEqual({
      release: RELEASE,
      id: '7',
      extension: ARCHIVE_EXTENSIONS.png,
    })
    expect(ARCHIVE_ADDRESSES.original(image)).toBe(
      `https://coverartarchive.org/release/${RELEASE}/829521842.jpg`,
    )
    expect(ARCHIVE_ADDRESSES.preview(image)).toBe(
      `https://coverartarchive.org/release/${RELEASE}/829521842-500.jpg`,
    )
  })

  it('reads a bare release id, or anything else, as no stored picture', () => {
    expect(archiveImageOf(RELEASE)).toBeNull()
    expect(archiveImageOf(`${RELEASE}/../7.jpg`)).toBeNull()
    expect(archiveImageOf('------------------------------------/7.jpg')).toBeNull()
  })
})

describe('coverArtRequest', () => {
  it('names Raven, asks for the bytes it is told to, and says when the archive holds nothing', async () => {
    const seen: Record<string, string>[] = []
    const answers = [new Response('{}'), new Response('slow down', { status: 503 })]
    const fetch: OutboundFetch = async ({ init }) => {
      seen.push(init.headers)
      return answers.shift() ?? new Response('none', { status: 404 })
    }
    const url = ARCHIVE_ADDRESSES.listing(RELEASE)
    const listed = await coverArtRequest({ fetch, url, accept: CONTENT_TYPES.json })
    const busy = await coverArtRequest({
      fetch,
      url,
      accept: CONTENT_TYPES.json,
      range: 'bytes=0-9',
    })
    const missing = await coverArtRequest({ fetch, url, accept: CONTENT_TYPES.json })
    expect(seen[0]?.[HEADERS.userAgent]).toMatch(/^raven\/\d+\.\d+\.\d+ /)
    expect(seen[0]?.[HEADERS.accept]).toBe(CONTENT_TYPES.json)
    expect(seen[0]?.[HEADERS.range]).toBeUndefined()
    expect(seen[1]?.[HEADERS.range]).toBe('bytes=0-9')
    expect([listed, busy, missing].map(isArchiveMissing)).toEqual([false, false, true])
    expect(busy.status).toBe(503)
  })
})

describe('archiveHeader', () => {
  const image = { release: RELEASE, id: '42', extension: ARCHIVE_EXTENSIONS.jpg } as const

  it('asks for the bytes a picture opens with, and reads no more of an answer that sends it whole', async () => {
    const asked: Array<string | undefined> = []
    const whole = new Uint8Array(ARCHIVE_HEADER_BYTES * 3).fill(7)
    const fetch: OutboundFetch = async ({ init }) => {
      asked.push(init.headers[HEADERS.range])
      return new Response(whole)
    }
    const header = await archiveHeader({ fetch, image })
    expect(asked).toEqual([`bytes=0-${ARCHIVE_HEADER_BYTES - 1}`])
    expect(header?.length).toBe(ARCHIVE_HEADER_BYTES)
  })

  it('reads a shorter picture whole, and nothing when the archive refuses or is away', async () => {
    const short: OutboundFetch = async () => new Response(new Uint8Array([1, 2, 3]))
    expect(await archiveHeader({ fetch: short, image })).toEqual(Buffer.from([1, 2, 3]))
    const refused: OutboundFetch = async () => new Response(null, { status: 404 })
    expect(await archiveHeader({ fetch: refused, image })).toBeNull()
    const away: OutboundFetch = async () => {
      throw new Error('timed out')
    }
    expect(await archiveHeader({ fetch: away, image })).toBeNull()
  })
})
