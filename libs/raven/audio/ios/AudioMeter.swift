import AVFoundation
import MediaToolbox

/// A read-only tap on AVPlayer's decoded PCM. It never changes samples or asks for microphone access.
final class AudioMeter {
  private var spectrum: AudioSpectrum?
  private var format = AudioStreamBasicDescription()
  private var lastReport = 0.0
  private let report: ([Double]) -> Void

  init(report: @escaping ([Double]) -> Void) { self.report = report }

  func mix(for track: AVAssetTrack) -> AVAudioMix? {
    var callbacks = MTAudioProcessingTapCallbacks(
      version: kMTAudioProcessingTapCallbacksVersion_0,
      clientInfo: Unmanaged.passRetained(self).toOpaque(),
      init: { _, info, storage in storage.pointee = info },
      finalize: { tap in
        Unmanaged<AudioMeter>.fromOpaque(MTAudioProcessingTapGetStorage(tap)).release()
      },
      prepare: { tap, _, description in
        let meter = Unmanaged<AudioMeter>.fromOpaque(MTAudioProcessingTapGetStorage(tap)).takeUnretainedValue()
        meter.format = description.pointee
        meter.spectrum = AudioSpectrum(sampleRate: description.pointee.mSampleRate)
      },
      unprepare: { tap in
        Unmanaged<AudioMeter>.fromOpaque(MTAudioProcessingTapGetStorage(tap)).takeUnretainedValue().spectrum = nil
      },
      process: { tap, requested, _, buffers, frames, flags in
        var time = CMTimeRange.zero
        guard MTAudioProcessingTapGetSourceAudio(tap, requested, buffers, flags, &time, frames) == noErr else {
          frames.pointee = 0
          return
        }
        let meter = Unmanaged<AudioMeter>.fromOpaque(MTAudioProcessingTapGetStorage(tap)).takeUnretainedValue()
        meter.read(buffers, frames: Int(frames.pointee))
      }
    )
    var made: Unmanaged<MTAudioProcessingTap>?
    let status = MTAudioProcessingTapCreate(
      kCFAllocatorDefault, &callbacks, kMTAudioProcessingTapCreationFlag_PostEffects, &made
    )
    guard status == noErr, let tap = made?.takeRetainedValue() else {
      Unmanaged.passUnretained(self).release()
      return nil
    }
    let parameters = AVMutableAudioMixInputParameters(track: track)
    parameters.audioTapProcessor = tap
    let mix = AVMutableAudioMix()
    mix.inputParameters = [parameters]
    return mix
  }

  private func read(_ buffers: UnsafeMutablePointer<AudioBufferList>, frames: Int) {
    guard let spectrum, frames > 0 else { return }
    let list = UnsafeMutableAudioBufferListPointer(buffers)
    guard let buffer = list.first, let data = buffer.mData else { return }
    let channels = max(1, Int(buffer.mNumberChannels))
    let isFloat = format.mFormatFlags & kAudioFormatFlagIsFloat != 0
    let bytes = Int(format.mBitsPerChannel / 8)
    guard (isFloat && bytes == 4) || (!isFloat && bytes == 2) else { return }
    let available = min(frames, Int(buffer.mDataByteSize) / (bytes * channels))
    for frame in 0..<available {
      var sample = 0.0
      for channel in 0..<channels {
        let index = frame * channels + channel
        sample += isFloat
          ? Double(data.assumingMemoryBound(to: Float.self)[index])
          : Double(data.assumingMemoryBound(to: Int16.self)[index]) / 32768
      }
      guard spectrum.append(sample / Double(channels)) else { continue }
      let now = ProcessInfo.processInfo.systemUptime
      if now - lastReport >= 0.04 {
        lastReport = now
        report(spectrum.levels)
      }
    }
  }
}
