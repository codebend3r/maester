import { type RefObject, useEffect, useEffectEvent } from 'react'

type UseOutsidePressProps = {
  // Whether to listen at all: while the thing is open.
  isActive: boolean
  // What counts as inside: the thing itself and the button that opens it.
  inside: readonly RefObject<HTMLElement | null>[]
  onOutside: () => void
}

// Calls `onOutside` on a press anywhere but inside one of `inside`, while `isActive`.
export const useOutsidePress = ({ isActive, inside, onOutside }: UseOutsidePressProps) => {
  const onPointerDown = useEffectEvent(({ target }: PointerEvent) => {
    const isInside = target instanceof Node && inside.some((ref) => !!ref.current?.contains(target))
    if (!isInside) onOutside()
  })

  useEffect(() => {
    if (!isActive) return undefined
    document.addEventListener('pointerdown', onPointerDown)
    return () => document.removeEventListener('pointerdown', onPointerDown)
  }, [isActive])
}
