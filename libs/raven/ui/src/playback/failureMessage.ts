import { MEDIA_FAILURE_COPY } from '@/playback/copy'

// What a media element's error means to the viewer.
export const failureMessage = (error: MediaError | null): string => {
  if (error?.code === MediaError.MEDIA_ERR_NETWORK) return MEDIA_FAILURE_COPY.network
  if (error?.code === MediaError.MEDIA_ERR_DECODE) return MEDIA_FAILURE_COPY.decode
  if (error?.code === MediaError.MEDIA_ERR_SRC_NOT_SUPPORTED) return MEDIA_FAILURE_COPY.unsupported
  return MEDIA_FAILURE_COPY.stopped
}
