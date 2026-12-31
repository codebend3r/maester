type LogoSizeOfProps = { area: number; ratio: number; maxWidth: number }

export type LogoSize = { width: number; height: number }

// Title art of this shape covering `area`, or less where that would be wider than its room.
export const logoSizeOf = ({ area, ratio, maxWidth }: LogoSizeOfProps): LogoSize => {
  const width = Math.min(Math.sqrt(area * ratio), maxWidth)
  return { width, height: width / ratio }
}
