type ResampleSpectrumProps = {
  spectrum: readonly number[]
  count: number
}

/** Resizes low-to-high audio bands for any visualizer, preserving the strongest signal in each band. */
export const resampleSpectrum = ({ spectrum, count }: ResampleSpectrumProps): number[] =>
  Array.from({ length: Math.max(0, Math.floor(count)) }, (_, index) => {
    if (spectrum.length === 0) return 0
    const first = Math.floor((index * spectrum.length) / count)
    const end = Math.max(first + 1, Math.floor(((index + 1) * spectrum.length) / count))
    return spectrum.slice(first, end).reduce((peak, level) => Math.max(peak, level), 0)
  })
