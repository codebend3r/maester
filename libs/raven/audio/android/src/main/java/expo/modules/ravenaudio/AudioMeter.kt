package expo.modules.ravenaudio

import androidx.annotation.OptIn
import androidx.media3.common.C
import androidx.media3.exoplayer.audio.TeeAudioProcessor
import androidx.media3.common.util.UnstableApi
import java.nio.ByteBuffer
import java.nio.ByteOrder

/** Reads decoded PCM without altering playback or requesting recording permission. */
@OptIn(UnstableApi::class)
class AudioMeter(private val report: (List<Double>) -> Unit) : TeeAudioProcessor.AudioBufferSink {
  private var spectrum: AudioSpectrum? = null
  private var channels = 0
  private var encoding = C.ENCODING_INVALID
  private var lastReport = 0L

  override fun flush(sampleRateHz: Int, channelCount: Int, encoding: Int) {
    spectrum = if (sampleRateHz > 0 && channelCount > 0) AudioSpectrum(sampleRateHz) else null
    channels = channelCount
    this.encoding = encoding
    lastReport = 0
  }

  override fun handleBuffer(buffer: ByteBuffer) {
    val spectrum = spectrum ?: return
    val bytes = when (encoding) {
      C.ENCODING_PCM_16BIT -> 2
      C.ENCODING_PCM_FLOAT -> 4
      else -> return
    }
    val pcm = buffer.duplicate().order(ByteOrder.LITTLE_ENDIAN)
    while (pcm.remaining() >= bytes * channels) {
      var sample = 0.0
      repeat(channels) {
        sample += if (bytes == 4) pcm.float.toDouble() else pcm.short.toDouble() / 32768
      }
      if (spectrum.append(sample / channels)) {
        val now = System.nanoTime()
        if (now - lastReport >= 40_000_000) {
          lastReport = now
          report(spectrum.levels.toList())
        }
      }
    }
  }
}
