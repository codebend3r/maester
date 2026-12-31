import { describe, expect, it } from 'bun:test'
import { FILMOGRAPHY_DEPARTMENTS } from '@/contract'
import {
  TIMELINE_COPY,
  TIMELINE_LANES,
  type TimelineTitle,
  isPersonView,
  timelineDecadesOf,
  timelineLegendOf,
  timelineLineOf,
  timelineTitlesOf,
} from '@/personTimeline'
import { ANIMALS, BEN, GONE_GIRL, TALK_SHOW, credit, entry } from '@/test/filmography'

const { writing, producing } = FILMOGRAPHY_DEPARTMENTS

const names = (titles: readonly TimelineTitle[]): string[] =>
  titles.map((title) => title.entry.title)

describe('timelineTitlesOf', () => {
  it('has every title once, without appearances as themselves', () => {
    expect(names(timelineTitlesOf(BEN))).toEqual(['Animals', 'Air', 'Gone Girl', 'Gone Baby Gone'])
  })

  it('says what they did, directing first, and who they played', () => {
    const [animals, air, girl, baby] = timelineTitlesOf(BEN)
    expect(animals).toMatchObject({ when: 'TBA', lane: TIMELINE_LANES.behind, part: null })
    expect(air).toMatchObject({
      when: '2023',
      lane: TIMELINE_LANES.behind,
      behind: 'Directed',
      part: 'as Phil Knight',
      fact: 'Directed',
      plate: 'as Phil Knight',
      words: 'Directed · as Phil Knight',
    })
    expect(air?.jobs.map(({ word, isLead }) => [word, isLead])).toEqual([
      ['Directed', true],
      ['Acted', false],
    ])
    expect(girl).toMatchObject({
      lane: TIMELINE_LANES.screen,
      fact: 'as Nick',
      plate: null,
      words: 'as Nick',
    })
    expect(baby?.words).toBe('Directed · Wrote')
  })

  it('gives someone with one kind of work no words of what they did on each', () => {
    const [girl] = timelineTitlesOf([GONE_GIRL])
    expect(girl?.jobs).toEqual([])
    expect(girl?.behind).toBeNull()
    expect(girl?.words).toBe('as Nick')
  })

  it('shows appearances as themselves when there is nothing else', () => {
    expect(timelineTitlesOf([TALK_SHOW])[0]?.part).toBe(TIMELINE_COPY.asThemselves)
  })

  it('says they acted where TMDB names no part', () => {
    const [unnamed] = timelineTitlesOf([entry({ title: 'Extra' })])
    expect(unnamed).toMatchObject({ part: null, fact: null, words: 'Acted' })
  })

  it('puts a title they only produced above the line', () => {
    const produced = entry({ title: 'Argo', credits: [credit({ department: producing })] })
    const acted = entry({
      title: 'Hail',
      credits: [credit({ role: 'Joe' }), credit({ department: producing })],
    })
    expect(timelineTitlesOf([produced, acted]).map(({ lane }) => lane)).toEqual([
      TIMELINE_LANES.behind,
      TIMELINE_LANES.screen,
    ])
  })
})

describe('the timeline laid out', () => {
  it('goes a decade at a time down a page, newest first', () => {
    const decades = timelineDecadesOf(timelineTitlesOf(BEN))
    expect(decades.map(({ name, titles }) => [name, names(titles)])).toEqual([
      ['TBA', ['Animals']],
      ['2020s', ['Air']],
      ['2010s', ['Gone Girl', 'Gone Baby Gone']],
    ])
  })

  it('goes from the oldest along a line', () => {
    expect(names(timelineLineOf(timelineTitlesOf(BEN)))).toEqual([
      'Gone Baby Gone',
      'Gone Girl',
      'Air',
      'Animals',
    ])
  })

  it('notes who never appears in a title only of someone who acts elsewhere', () => {
    const titles = timelineTitlesOf(BEN)
    expect(titles.map(({ note }) => note)).toEqual([
      TIMELINE_COPY.behindOnly,
      'as Phil Knight',
      'as Nick',
      TIMELINE_COPY.behindOnly,
    ])
    const directed = timelineTitlesOf([ANIMALS])
    expect(directed.map(({ note }) => note)).toEqual([null])
  })

  it('names the sides of the line, and explains them only where both hold something', () => {
    expect(timelineLegendOf(timelineTitlesOf(BEN))).toBe(
      'Above the line: Directed. Below it: Acted in.',
    )
    expect(timelineLegendOf(timelineTitlesOf([GONE_GIRL]))).toBeNull()
    const written = entry({ title: 'Script', credits: [credit({ department: writing })] })
    expect(timelineLegendOf(timelineTitlesOf([written]))).toBeNull()
    expect(timelineLegendOf(timelineTitlesOf([written, GONE_GIRL]))).toBe(
      'Above the line: Behind the camera. Below it: Acted in.',
    )
  })
})

describe('isPersonView', () => {
  it('knows the two views alone', () => {
    expect(isPersonView('timeline')).toBe(true)
    expect(isPersonView('films')).toBe(true)
    expect(isPersonView('table')).toBe(false)
  })
})
