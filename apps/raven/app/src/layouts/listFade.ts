// Where a scrolling list stands: how far it has scrolled, its own height and its rows'.
export type ListSpan = { offset: number; height: number; content: number }

type ListFadeOfProps = { span: ListSpan; length: number }

export type ListFade = { start: number; end: number }

// Less than this past an edge is rounding, not a row.
const EDGE_SLACK = 1

/**
 * How far a list fades out at each edge: only where rows run on past it, so the first row and the
 * last are never drawn faded, as React Native's own fade, always at both edges, would have them.
 */
export const listFadeOf = ({
  span: { offset, height, content },
  length,
}: ListFadeOfProps): ListFade => ({
  start: offset > EDGE_SLACK ? length : 0,
  end: content - height - offset > EDGE_SLACK ? length : 0,
})
