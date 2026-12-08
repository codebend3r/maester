import {
  type Visualizer,
  VISUALIZER_BANDS,
  type VisualizerShape,
  heldPeaksOf,
  restShapesOf,
  visualizerShapesOf,
} from '@raven/core'
import { type RefObject, useEffect } from 'react'
import { useAsksForLessMotion } from '@/lib/lessMotion'
import { useSoundMeter } from '@/stores/soundMeter'

const isSvgElement = (node: Element): node is SVGElement => node instanceof SVGElement

type PlaceProps = { elements: readonly SVGElement[]; shapes: readonly VisualizerShape[] }

// Moves each element to its shape; a shape's place across the band never changes, so only its height does.
const place = ({ elements, shapes }: PlaceProps): void =>
  shapes.forEach((shape, index) => {
    const element = elements[index]
    if (element === undefined) return
    element.setAttribute('y', String(shape.y))
    element.setAttribute('height', String(shape.height))
    element.setAttribute('opacity', String(shape.opacity))
  })

type UseSoundVisualizerProps = {
  // The drawing's group: each of its children is one shape, in `visualizerShapesOf`'s order.
  ref: RefObject<SVGGElement | null>
  visualizer: Visualizer
  // Whether the track plays: the shapes follow the sound while it does, and hold while it is paused.
  isPlaying: boolean
}

/**
 * Moves a cover's equalizer with what plays: on every frame while the track plays, each child of
 * `ref` is set to its shape for `useSoundMeter`'s reading, written to the element, never to
 * React state. Paused, the loop stops and the shapes hold where they are; with no meter, or for a
 * viewer who asks for less motion, they stand at their rest.
 */
export const useSoundVisualizer = ({
  ref,
  visualizer,
  isPlaying,
}: UseSoundVisualizerProps): void => {
  const levels = useSoundMeter((meter) => meter.levels)
  const isStill = useAsksForLessMotion()

  useEffect(() => {
    const group = ref.current
    if (group === null) return
    const elements = Array.from(group.children).filter(isSvgElement)
    if (levels === null || isStill) {
      place({ elements, shapes: restShapesOf(visualizer) })
      return
    }
    if (!isPlaying) return
    const count = VISUALIZER_BANDS[visualizer]
    let frame = 0
    let peaks: number[] = []
    let drawnAt: number | null = null
    const draw = (now: number) => {
      const read = levels({ count })
      peaks = heldPeaksOf({ peaks, levels: read, elapsedMs: now - (drawnAt ?? now) })
      drawnAt = now
      place({ elements, shapes: visualizerShapesOf({ visualizer, levels: read, peaks }) })
      frame = requestAnimationFrame(draw)
    }
    frame = requestAnimationFrame(draw)
    return () => cancelAnimationFrame(frame)
  }, [ref, visualizer, levels, isPlaying, isStill])
}
