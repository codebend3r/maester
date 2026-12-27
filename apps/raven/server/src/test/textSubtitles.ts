import { SUBTITLE_SOURCES } from '@raven/core'
import type { TextSubtitle } from '@/ffmpeg/textSubtitles'
import { ASS_SUBTITLE } from '@/ffmpeg/tracks'

// An italic ASS track with a translator's note beside its words, and a line that is only a note.
export const ASS_WITH_NOTES = [
  '[Script Info]',
  'ScriptType: v4.00+',
  '',
  '[V4+ Styles]',
  'Format: Name, Fontname, Fontsize, PrimaryColour, Bold, Italic, Underline, Alignment',
  'Style: Narrator,Arial,20,&H00FFFFFF,0,-1,0,2',
  '',
  '[Events]',
  // ffmpeg reads the text only behind the full set of columns.
  'Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text',
  String.raw`Dialogue: 0,0:00:01.00,0:00:02.00,Narrator,,0,0,0,,{\an8}Mine for coal.{Changed, twice. -Toni}`,
  'Dialogue: 0,0:00:02.20,0:00:02.60,Narrator,,0,0,0,,{Is this line necessary?}',
  '',
].join('\n')

// Braces are plain text in SRT.
export const SRT_WITH_BRACES = '1\n00:00:00,500 --> 00:00:02,000\nType {name} here\n'

type TextSubtitleProps = Pick<TextSubtitle, 'stream' | 'cleaned'>

// An English text track at `stream` among a file's subtitles, for a download's arguments.
export const textSubtitle = ({ stream, cleaned }: TextSubtitleProps): TextSubtitle => ({
  stream,
  cleaned,
  track: {
    id: `embedded-${stream}`,
    source: SUBTITLE_SOURCES.embedded,
    codec: cleaned === null ? 'subrip' : ASS_SUBTITLE,
    language: 'en',
    title: null,
    default: false,
    forced: false,
    hearingImpaired: false,
    supported: true,
  },
})
