package expo.modules.ravenaudio

import kotlin.math.PI
import kotlin.math.cos
import kotlin.math.hypot
import kotlin.math.log10
import kotlin.math.max
import kotlin.math.min
import kotlin.math.pow
import kotlin.math.sin

/** A logarithmic spectrum of decoded PCM, not tied to a visualizer's shape or column count. */
class AudioSpectrum(private val sampleRate: Int) {
  companion object {
    private const val SIZE = 2048
    private const val BANDS = 64
  }

  private val samples = DoubleArray(SIZE)
  private val real = DoubleArray(SIZE)
  private val imaginary = DoubleArray(SIZE)
  private var position = 0
  val levels = DoubleArray(BANDS)

  fun append(sample: Double): Boolean {
    samples[position++] = if (sample.isFinite()) sample else 0.0
    if (position != SIZE) return false
    position = 0
    transform()
    return true
  }

  private fun transform() {
    for (index in 0 until SIZE) {
      real[index] = samples[index] * (0.5 - 0.5 * cos(2 * PI * index / (SIZE - 1)))
      imaginary[index] = 0.0
    }
    var reversed = 0
    for (index in 1 until SIZE) {
      var bit = SIZE shr 1
      while (reversed and bit != 0) { reversed = reversed xor bit; bit = bit shr 1 }
      reversed = reversed xor bit
      if (index < reversed) {
        val value = real[index]; real[index] = real[reversed]; real[reversed] = value
        val imaginaryValue = imaginary[index]
        imaginary[index] = imaginary[reversed]; imaginary[reversed] = imaginaryValue
      }
    }
    var length = 2
    while (length <= SIZE) {
      val angle = -2 * PI / length
      val stepReal = cos(angle)
      val stepImaginary = sin(angle)
      for (start in 0 until SIZE step length) {
        var phaseReal = 1.0
        var phaseImaginary = 0.0
        for (offset in 0 until length / 2) {
          val even = start + offset
          val odd = even + length / 2
          val oddReal = real[odd] * phaseReal - imaginary[odd] * phaseImaginary
          val oddImaginary = real[odd] * phaseImaginary + imaginary[odd] * phaseReal
          real[odd] = real[even] - oddReal
          imaginary[odd] = imaginary[even] - oddImaginary
          real[even] += oddReal
          imaginary[even] += oddImaginary
          val nextReal = phaseReal * stepReal - phaseImaginary * stepImaginary
          phaseImaginary = phaseReal * stepImaginary + phaseImaginary * stepReal
          phaseReal = nextReal
        }
      }
      length = length shl 1
    }
    val highest = min(20000.0, sampleRate / 2.0)
    for (band in 0 until BANDS) {
      val lower = 30 * (highest / 30).pow(band.toDouble() / BANDS)
      val upper = 30 * (highest / 30).pow((band + 1.0) / BANDS)
      val first = max(1, (lower * SIZE / sampleRate).toInt())
      val last = min(SIZE / 2, max(first + 1, (upper * SIZE / sampleRate).toInt()))
      var peak = 0.0
      for (bin in first until last) peak = max(peak, hypot(real[bin], imaginary[bin]) * 4 / SIZE)
      levels[band] = ((20 * log10(max(peak, 0.000001)) + 60) / 60).coerceIn(0.0, 1.0)
    }
  }
}
