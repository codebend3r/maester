import { describe, expect, it } from '@jest/globals'
import { RATING_KINDS, RATING_SOURCES } from '@raven/core'
import { render, screen } from '@testing-library/react-native'

import { TouchCard } from '@/layouts/TouchCard'
import { CARD_CHECKS, CARD_SHAPES, type ShelfCard } from '@/queries/cards'
import { SORT_BADGES } from '@/queries/sortBadge'
import { ROUTE_TARGETS } from '@/routes'

const CARD: ShelfCard = {
  key: 'media-12',
  title: 'Severance',
  line: null,
  shape: CARD_SHAPES.wide,
  picture: null,
  progress: 0.4,
  subject: null,
  check: null,
  logo: { uri: 'https://nas.example/api/items/4/images/logo', headers: {} },
  episode: { name: 'Half Loop', mark: 'S1.E2' },
  resume: { timeLeft: '42m left' },
  target: { kind: ROUTE_TARGETS.play, mediaId: 12, at: 0 },
}

describe('TouchCard', () => {
  it('draws a resume card with the episode name, its S1.E2 place and the time left over the picture', async () => {
    await render(<TouchCard card={CARD} onPress={() => undefined} width={288} />)
    expect(screen.getByRole('button', { name: 'Severance, S1.E2, Half Loop' })).toBeTruthy()
    expect(screen.getByText('Half Loop')).toBeTruthy()
    expect(screen.getByText('S1.E2')).toBeTruthy()
    expect(screen.getByText('42m left')).toBeTruthy()
    expect(screen.queryByText('Severance')).toBeNull()
  })

  it("prints the show's name over a resume card whose title art is missing", async () => {
    await render(<TouchCard card={{ ...CARD, logo: null }} onPress={() => undefined} width={288} />)
    expect(screen.getByText('Severance')).toBeTruthy()
  })

  it('wears title art in place of the title on a plain card, still named for a screen reader', async () => {
    const plain = { ...CARD, episode: null, resume: null, line: '2026' }
    await render(<TouchCard card={plain} onPress={() => undefined} width={128} />)
    expect(screen.getByRole('button', { name: 'Severance' })).toBeTruthy()
    expect(screen.queryByText('Severance')).toBeNull()
    expect(screen.getByText('2026')).toBeTruthy()
  })

  it('says a requested card is requested, as its green check shows', async () => {
    const requested = {
      ...CARD,
      episode: null,
      resume: null,
      logo: null,
      check: CARD_CHECKS.requested,
    }
    await render(<TouchCard card={requested} onPress={() => undefined} width={128} />)
    expect(screen.getByRole('button', { name: 'Severance, Requested' })).toBeTruthy()
  })

  it('names a plain card with no title art in type', async () => {
    const plain = { ...CARD, episode: null, resume: null, logo: null }
    await render(<TouchCard card={plain} onPress={() => undefined} width={128} />)
    expect(screen.getByText('Severance')).toBeTruthy()
  })

  it('wears its score as a ring in a library sorted by rating, and names whose it is aloud', async () => {
    const score = {
      source: RATING_SOURCES.letterboxd,
      kind: RATING_KINDS.audience,
      value: 8.2,
      votes: null,
    }
    const rated: ShelfCard = {
      ...CARD,
      episode: null,
      resume: null,
      logo: null,
      sortBadge: { kind: SORT_BADGES.score, score, source: RATING_SOURCES.letterboxd },
    }
    await render(<TouchCard card={rated} onPress={() => undefined} width={160} />)
    expect(screen.getByText('4.1', { includeHiddenElements: true })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Severance, Letterboxd 4.1' })).toBeTruthy()
  })

  it('says any other sorted value once, on its line', async () => {
    const added: ShelfCard = {
      ...CARD,
      episode: null,
      resume: null,
      logo: null,
      line: 'Added 3 days ago',
      sortBadge: { kind: SORT_BADGES.words, text: '3d ago', said: 'Added 3 days ago' },
    }
    await render(<TouchCard card={added} onPress={() => undefined} width={160} />)
    expect(screen.getByText('Added 3 days ago')).toBeTruthy()
    expect(screen.queryByText('3d ago', { includeHiddenElements: true })).toBeNull()
  })
})
