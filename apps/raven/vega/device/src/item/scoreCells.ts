import {
  ITEM_TYPES,
  type ItemDetails,
  type Rating,
  type RatingSource,
  inSourceOrder,
  scoreBarPercent,
  scoreFigure,
} from '@raven/core'
import { RATING_PANEL_SHARED_COPY, ratingSaidOf } from '@raven/ui/itemStatus'

// One review score in the scores panel: its figure and scale, how far its bar fills, and its words.
export type ScoreCell = {
  source: RatingSource
  // The score as its source writes it: "86", "9.2", "4.1".
  figure: string
  // The scale after the figure: "/100", "/10", "/5".
  scale: string
  // The caption under the bar, drawn in capitals.
  label: string
  // How far along its bar the score reaches, from 0 to 100.
  fill: number
  said: string
}

// One review score in a card's strip: its number, its source's short name, how far its bar fills, and its words.
export type StripScore = {
  source: RatingSource
  figure: string
  name: string
  fill: number
  said: string
}

// How many scores fill the row, so the status panel goes under them instead of beside them.
const FULL_ROW = 4

type Scored = Pick<ItemDetails, 'type' | 'ratings'>

/**
 * A title's scores as the panel's cells, in every Raven's order: Metascore, Letterboxd, IMDb,
 * TMDB. A source with no score is left out, so a title with none has no cells and no panel. A
 * season shows none, as on every Raven: its show's page carries the scores.
 */
export const scoreCellsOf = ({ type, ratings }: Scored): ScoreCell[] =>
  inSourceOrder(type === ITEM_TYPES.season ? [] : ratings).map((rating) => {
    const { label, site, shown, spoken, meaning } = RATING_PANEL_SHARED_COPY.sources[rating.source]
    const score = scoreFigure(rating)
    return {
      source: rating.source,
      figure: score,
      scale: shown,
      label,
      fill: scoreBarPercent(rating),
      said: RATING_PANEL_SHARED_COPY.itemLabel({ site, score, spoken, meaning }),
    }
  })

// A title's scores as its card's strip has them, in the same order; none with none.
export const stripScoresOf = (ratings: readonly Rating[]): StripScore[] =>
  inSourceOrder(ratings).map((rating) => ({
    source: rating.source,
    figure: scoreFigure(rating),
    name: RATING_PANEL_SHARED_COPY.sources[rating.source].short,
    fill: scoreBarPercent(rating),
    said: ratingSaidOf(rating),
  }))

// Whether the status panel sits under the scores: with four of them the row is full.
export const isStatusUnder = (scores: readonly ScoreCell[]): boolean => scores.length >= FULL_ROW
