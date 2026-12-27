import { ENGINE_KINDS } from '@raven/ui/headless'
import { type EngineOf } from '@raven/ui'
import { DIRECT_RENDITION } from '@/player/rendition'
import { PlayerChrome } from '@/player/Stage'
import { type NativeFailure, useNativeEngine } from '@/player/useNativeEngine'
import { useNativeSurface } from '@/player/useNativeSurface'
import { useFullscreen } from '@/player/useStageChrome'

type NativeStageProps = {
  engine: EngineOf<typeof ENGINE_KINDS.native>
  onBack: () => void
  onFailure: (failure: NativeFailure) => void
}

// The stage for a player in another process: the picture is its own surface under a transparent page.
export const NativeStage = ({ engine, onBack, onFailure }: NativeStageProps) => {
  const fullscreen = useFullscreen()
  const native = useNativeEngine({
    player: engine.player,
    source: engine.source,
    onFailure,
    toggleFullscreen: fullscreen.toggle,
  })
  useNativeSurface({ isWaiting: native.state.waiting })
  return (
    <PlayerChrome
      engine={native}
      onBack={onBack}
      rendition={DIRECT_RENDITION}
      fullscreen={fullscreen}
      file={engine.file}
      steppedDown={null}
      choices={null}
      notice={null}
    />
  )
}
