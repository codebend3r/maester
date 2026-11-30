import Foundation

/// A logarithmic spectrum from decoded mono PCM, independent of whichever visualizer draws it.
final class AudioSpectrum {
  private static let size = 2048
  private static let bands = 64
  private let sampleRate: Double
  private var real = [Double](repeating: 0, count: size)
  private var imaginary = [Double](repeating: 0, count: size)
  private var samples = [Double](repeating: 0, count: size)
  private var position = 0
  private(set) var levels = [Double](repeating: 0, count: bands)

  init(sampleRate: Double) { self.sampleRate = sampleRate }

  func append(_ sample: Double) -> Bool {
    samples[position] = sample.isFinite ? sample : 0
    position += 1
    guard position == Self.size else { return false }
    position = 0
    transform()
    return true
  }

  private func transform() {
    let count = Self.size
    for index in 0..<count {
      real[index] = samples[index] * (0.5 - 0.5 * cos(2 * .pi * Double(index) / Double(count - 1)))
      imaginary[index] = 0
    }
    var reversed = 0
    for index in 1..<count {
      var bit = count >> 1
      while reversed & bit != 0 { reversed ^= bit; bit >>= 1 }
      reversed ^= bit
      if index < reversed {
        real.swapAt(index, reversed)
        imaginary.swapAt(index, reversed)
      }
    }
    var length = 2
    while length <= count {
      let angle = -2 * Double.pi / Double(length)
      let stepReal = cos(angle)
      let stepImaginary = sin(angle)
      for start in stride(from: 0, to: count, by: length) {
        var phaseReal = 1.0
        var phaseImaginary = 0.0
        for offset in 0..<(length / 2) {
          let even = start + offset
          let odd = even + length / 2
          let oddReal = real[odd] * phaseReal - imaginary[odd] * phaseImaginary
          let oddImaginary = real[odd] * phaseImaginary + imaginary[odd] * phaseReal
          real[odd] = real[even] - oddReal
          imaginary[odd] = imaginary[even] - oddImaginary
          real[even] += oddReal
          imaginary[even] += oddImaginary
          let nextReal = phaseReal * stepReal - phaseImaginary * stepImaginary
          phaseImaginary = phaseReal * stepImaginary + phaseImaginary * stepReal
          phaseReal = nextReal
        }
      }
      length <<= 1
    }
    let highest = min(20000, sampleRate / 2)
    for band in 0..<Self.bands {
      let lower = 30 * pow(highest / 30, Double(band) / Double(Self.bands))
      let upper = 30 * pow(highest / 30, Double(band + 1) / Double(Self.bands))
      let first = max(1, Int(lower * Double(count) / sampleRate))
      let last = min(count / 2, max(first + 1, Int(upper * Double(count) / sampleRate)))
      var peak = 0.0
      if first < last {
        for bin in first..<last {
          peak = max(peak, hypot(real[bin], imaginary[bin]) * 4 / Double(count))
        }
      }
      levels[band] = max(0, min(1, (20 * log10(max(peak, 0.000001)) + 60) / 60))
    }
  }
}
