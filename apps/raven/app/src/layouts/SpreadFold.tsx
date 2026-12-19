import type { ToolFoldProps } from '@/layouts/gridKit'

// A fold's tools as themselves, then what stands beside it: where the screen has the room.
export const SpreadFold = ({ children, beside }: ToolFoldProps) => (
  <>
    {children}
    {beside}
  </>
)
