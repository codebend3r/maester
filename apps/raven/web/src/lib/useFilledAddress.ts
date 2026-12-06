import { useEffect, useMemo } from 'react'
import { useSearchParams } from 'react-router-dom'

// The address with what it leaves out written in; the address itself, the same object, when it leaves nothing out.
type FillAddress = (address: URLSearchParams) => URLSearchParams

/**
 * The address beside the one `fill` makes of it, for a page that opens on what
 * was kept for it. `filled` is what the page reads at once, and the address
 * takes it in place, with no new history entry, so it says what is shown.
 * `fill` is memoised by its caller, since a new one fills the address again.
 */
export const useFilledAddress = (fill: FillAddress) => {
  const [address, setAddress] = useSearchParams()
  const filled = useMemo(() => fill(address), [address, fill])
  useEffect(() => {
    if (filled !== address) setAddress(filled, { replace: true })
  }, [filled, address, setAddress])
  return { address, filled, setAddress }
}
