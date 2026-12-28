# Playback

Part of [Raven's README](../README.md).

## How playback works

Which app plays which video codec, bit depth and HDR format as it is, Dolby Vision included, is a table of its own: [Which app plays which video](video-support.md).

Three ways, cheapest first:

| Mode      | When                                                                                     | What the server does                                                       |
| --------- | ---------------------------------------------------------------------------------------- | -------------------------------------------------------------------------- |
| Direct    | The browser plays the file as it is, and the default audio track is wanted               | Serves the original file over HTTP range requests                          |
| Remux     | The container or audio is the problem, or another audio track is picked                  | ffmpeg copies the video untouched and converts the chosen audio to AAC     |
| Transcode | The browser cannot decode the video either                                                | ffmpeg re-encodes the video to H.264 (at most 1080p, HDR tone mapped) too   |

Direct play starts as soon as the first bytes arrive (about half a second for a 1080p file on the NAS over SMB), and seeking is just another range request. A remux costs little more than reading the file. A transcode is CPU heavy: fine for 1080p on a modern x86 core, not for 4K.

Before loading a file, the player asks the browser whether it can decode that exact container, video codec, and audio codec (`canPlayType`), using codec strings built from the ffprobe data in the index, and whether it could play a converted stream (`MediaSource.isTypeSupported`). Cards and pages carry the same check, and say only when nothing will work: "Won't play in this browser". A file the server converts, as most 4K files are, plays without a word. If a mode fails once playing (the browser said "maybe" and could not decode after all), the player steps down to the next one from the same spot; only when every mode has failed does it say why and offer the file link for VLC or IINA. The Playback menu has a "Quality" list, as Plex's does: "Play original quality" with the file's bitrate and picture, then "Convert to ..." for each size below the file and within the server's max height setting (`STREAM_QUALITIES` in `@raven/core`, 1080p at 20 Mb/s down to 328p at 0.7 Mb/s). A size is a transcode, asked for with `GET /api/media/:id/stream?mode=transcode&quality=<key>`: the frame is scaled to the smaller of the size and the setting, and the video bitrate is held under the size's. A `quality` on a remux, or an unknown one, is a `400`. When sizes are offered, "Play as" lists only the file as it is and a remux. Picking anything restarts playback from the same spot, drops the "connection too slow" step down, and a failure still steps down from the pick.

Converted streams are fragmented MP4 fed to the browser through Media Source Extensions (`ManagedMediaSource` on iOS). ffmpeg keeps the file's own timestamps (`-copyts -start_at_zero`, `frag_discont`, no edit list), shifted by one second so nothing goes negative, so a stream started anywhere lands at the right place on one timeline. Seeking inside what is buffered is instant; seeking outside it starts a new stream there, and the server kills the old ffmpeg as soon as its request closes. Fragments are capped at roughly one second even when a remux copies a file with widely spaced keyframes, so playback does not have to wait for a whole source GOP to arrive. The player reads at most a minute ahead, which holds ffmpeg back through the pipe, and prunes old frames in batches even when delivery stays below that limit. It normally retains about thirty seconds behind the playhead, shrinking that to five seconds when the browser reports a full media buffer. Retaining thirty seconds under memory pressure can otherwise stall playback permanently before there is anything the player is willing to remove. Seeking or closing the player cancels any buffer-space wait.

While nothing holds the reading back, the player also times how much video arrives against the clock. When a remux arrives slower than it plays, measured over fifteen seconds with less than ten seconds buffered ahead, the connection cannot carry it, and the player steps down to a transcode from the same spot instead of stalling every few seconds. A 4K HDR remux of a Blu-ray runs 70 to 80 Mb/s, more than Wi-Fi a room or two from the router often carries, while the 1080p transcode needs about 4 Mb/s. The step holds for the rest of that playback, audio track changes included, and the Playback menu and Playback info say what the connection carried against what the remux needed.

What that means in practice. Chrome and Firefox 156 were measured on a Mac with `canPlayType`; Safari is Apple's documented support. The player asks the browser itself, so treat this as a guide rather than a rule:

|                        | Chrome                  | Firefox      | Safari                  |
| ---------------------- | ----------------------- | ------------ | ----------------------- |
| MP4 / MOV              | yes                     | yes          | yes                     |
| MKV                    | yes                     | yes          | no                      |
| H.264                  | yes, 10-bit too         | 8-bit only   | yes                     |
| HEVC, including 10-bit | with a hardware decoder | yes on macOS | yes                     |
| VP9, AV1               | yes                     | yes          | depends on the hardware |
| AAC, MP3, Opus, FLAC   | yes                     | yes          | yes                     |
| AC3 / EAC3 (Dolby)     | no                      | no           | yes                     |
| DTS, TrueHD            | no                      | no           | no                      |

Audio is the usual blocker: most remuxes and many WEB-DLs carry EAC3, DTS or TrueHD.

Playback resumes where you stopped; reaching the library's **Watched at** (95% by default) counts as finished and clears the spot, so the next play starts from the top.

### HLS for native players

Players without Media Source Extensions, AVPlayer on Apple TV and iPhone and ExoPlayer on Android TV, get the same remux or transcode as HLS. The routes are on the media plane, so a media ticket (`?t=`) opens them, as it opens `file` and `stream`: an account ticket under accounts `ready`, the HMAC ticket only when accounts are `off`. With accounts `off` every URI a playlist names carries the request's ticket. With accounts `ready`, a master opened with an account ticket gives its session a capability of its own (`hls.` and 256 random bits, kept in memory only), and every URI the session's playlists name carries that in `?t=` instead, so a film plays past the ticket's five minutes. Only the capability opens the session's routes, for that session and media, and only for 12 hours from the master, however often it is used. A wrong, expired or foreign capability gets `404`, and so do an account ticket, a Bearer and the cookie on a session that has one; a request with no credential, a legacy ticket or `?t=` given twice gets `401 signed_out`. The session is rechecked as an open stream is (see [What `ready` enforces](accounts.md#what-ready-enforces)), and ends, with its capability, when the account is removed or fails an integrity check, when the owner's PIN unlock it was opened with goes (a relock or its lapse) and its library is locked, when it is forgotten, when its 12 hours are up, or when the server restarts; its next request gets `404`, and the player opens the master again with a new ticket:

| Route | What it answers |
| --- | --- |
| `GET /api/media/:id/hls/master.m3u8?mode=remux\|transcode&audio=&quality=` | Opens a session holding `mode`, `audio` and `quality` (read as for `stream`), and lists one variant with its `CODECS`, `RESOLUTION` and `BANDWIDTH`, plus a WebVTT rendition for each text subtitle track |
| `GET /api/media/:id/hls/:session/video.m3u8` | The whole film as a VOD playlist of segments, behind its init |
| `GET /api/media/:id/hls/:session/init` | The `ftyp moov` every segment plays after, `video/mp4` |
| `GET /api/media/:id/hls/:session/segment/:n` | Segment `n`, `video/iso.segment` |
| `GET /api/media/:id/hls/:session/subtitles/:trackId` | A text track's playlist, six-second segments on the video's timeline |
| `GET /api/media/:id/hls/:session/subtitles/:trackId/:n` | The cues showing in segment `n`, as WebVTT with an `X-TIMESTAMP-MAP` |

- **A session starts converting as its master is answered,** at the segment holding `?start=` (whole seconds, core's `HLS_PARAMS.start`; a 400 for anything else) or at its beginning, so the init and the first segment are being cut while the player reads its playlists. A resumed session's video playlist names its spot as `#EXT-X-START:TIME-OFFSET=<s>,PRECISE=YES`, so AVPlayer and ExoPlayer load from that segment, never segment 0 then a seek, which restarted the run. The master's ffprobe report is kept per file version (`ProbeCache`, `playback/probeCache.ts`, the last 64 files), so a reopen, a resume or a step down probes nothing again.
- **A title is readied before Play is pressed.** A master asked with `?prepare=<key>` (core's `HLS_PARAMS.prepare`, `isPrepareKey`) mints and starts its session as any master does, then holds it for `HLS_PREPARED_MS` (90 s) without resting it, at most `HLS_PREPARED_CAPS` (2 an account, 4 a server; the oldest goes first). The player's master with `?prepared=<key>` claims it once, only for the same account and the same ask (mode, audio, size, burn and start); anything else mints afresh, so a stale or foreign key costs nothing but its timeout. There is no cancel: the timeout and the caps end what nobody played. Every Raven readies the video an item's, a show's, a season's or a saga's Play opens once the page has stood `WARM_DELAY_MS` (1.5 s, headless `useWarmUp`); a list of many titles (Home, Binge, Continue watching) readies none, since nothing says which will be played. Every player with an up next (Vega's included, `src/player/upNext.ts`) readies the next episode or film from the credits on (headless `isAtCreditsOf`: the credits' start, else `WARM_BEFORE_END_S` before the end). The device app and Vega hold an HLS session so (`mediaAccessFor`'s `warm`, Vega's `warmUps.ts`), each keeping its warm-ups in core's `warmLedgerFor` (`warmUps.ts`), which claims a held session for the same ask within `WARM_CLAIM_MS`; a direct play there reads its origin and ticket only. The web and Raven on the desktop read what the watch page and the player wait on into the query cache (web's `lib/warmUp.ts`, which its `useUpNext` calls for an up next naming its `mediaId`), and the server's probe cache then answers its first request at once. In a browser a converted video is readied on the server too: `warmStream` works out the player's first way (`player/firstRendition.ts`, the ladder's own basis: the plan, the preferred size, the default audio and a picture subtitle's burn, from the same prefs) and asks the browser's `/stream` with `?prepare=`, which `HeldStreams` (`streams/heldStreams.ts`) starts and holds as the HLS warm-ups are held (the same 90 s, the same caps), its output buffered up to `HELD_STREAM_BYTES` before ffmpeg pauses; the player's first `/stream` claims it with `?prepared=` (`player/streamWarmUps.ts`, a `warmLedgerFor`) for the same account and ask, start floored to the second. Raven on the desktop plays the original file in mpv, which needs no conversion; its away-from-home HLS transcode is not readied yet.
- **After that it follows the requests.** A session is one ffmpeg at a time cutting six-second segments into `<data>/hls/<session>/`: a request for a segment it is about to write waits, one far from it restarts it there, and it pauses ten segments ahead of the furthest asked for. A session unasked for a minute stops its ffmpeg and deletes its files, and resumes on the next request; one unasked for six hours is forgotten (404, open the master again).
- **Remux segments start on the file's keyframes,** probed once per file (a whole read, up to `KEYFRAME_PROBE_TIMEOUT_SECONDS`) and kept in the index. The probe starts in the background when a player reads the file's tracks, so it is usually done by Play. A file whose keyframes lie more than twenty seconds apart, or whose video HLS cannot carry, answers `409` to a remux: transcode it. A transcode puts a keyframe on the frame nearest every six seconds from the picture's first frame.
- **Audio** is copied when it is AAC, AC-3, E-AC-3, ALAC or FLAC, and becomes E-AC-3 otherwise, keeping up to 5.1.
- **Timestamps** are the file's own clock plus one second, so a file whose clock does not start at zero, as a broadcast recording's does not, has its subtitle cues moved onto it.
- **Settings** apply as to `stream`: conversion off refuses both modes with `403`, remux only refuses a transcode. Playlists are compressed; the init and segments never are.

### Device downloads

A device whose player cannot open a video's original (AVPlayer on an iPad, with an MKV) downloads an MP4 copy the server makes instead. Both routes are a video's, held by the PIN lock as `file` is:

| Route | What it answers |
| --- | --- |
| `GET /api/media/:id/device-download` | Where the copy of the file as it is on disk stands: `ready` with its `bytes`, `preparing` with its `progress` from 0 to 1, or `failed` with a plain `message`. Asking starts the copy when none is cached or running; a failure is said once, and the ask after it tries again. A track is a `409` |
| `GET /api/media/:id/device-download/file` | The finished copy, `video/mp4`, with byte ranges, on the media plane: opened by a media ticket and kept open past its five minutes by the ticket's pass, as `file` is. `409` while it is not ready, or with `?wait=1` the request is held until it is |

- **The copy is a remux.** The picture is copied (HEVC under the `hvc1` tag); an audio track is copied when it is AAC, AC-3, E-AC-3 or MP3, and becomes E-AC-3 otherwise, keeping up to 5.1; text subtitles become `mov_text` and picture ones are left out, and a file whose subtitles will not convert is copied again without them. Languages, titles and chapters are kept, and the index goes first.
- **A browser asks for `?variant=sdr`** on both routes, for a copy every browser plays offline: the picture encoded again as 8-bit H.264 in BT.709, HDR tone mapped, with AAC stereo sound. Dolby Vision profile 5 has no such copy, and asking for one fails. Without `variant` the copy is the remux above, as the apps ask for it, and the two are cached side by side (`<mtimeMs>.sdr.mp4`) under one cap.
- **Copies are cached** under `DATA_DIR/device-downloads/<mediaId>/<mtimeMs>.mp4`, at most two made at once, up to `DEVICE_DOWNLOAD_CACHE_GB`; past it the least recently served go first, swept at start, every 6 hours and before each new copy, never one being sent. A copy needs the original's size free on the disk to start.

## Audio tracks and subtitles

The settings button (or `c` for subtitles) lists every audio and subtitle track in the file, read with ffprobe when the player opens it. Picking an audio track other than the file's default plays through a remux. The player remembers the last audio language picked, whether subtitles were on, in which language, and how big.

Subtitles come from the file itself (SRT, ASS, WebVTT, MP4 text) or from files beside it named after the video: `Movie (2020).en.srt`, `Movie (2020).en.forced.srt`, `Movie (2020).English.sdh.ass`. They are drawn by the player rather than the browser, so they look the same everywhere and follow `+` and `-`. Embedded tracks are extracted five minutes at a time, so the first cues arrive after reading minutes of the file rather than all of it, and cached under `<data>/subtitles/`. An ASS track's notes, the text its makers left between braces, are never shown, as ASS means them, nor written into a device's download copy; braces in SRT are the line's own words and stay. Picture subtitles (PGS, VobSub) are listed but cannot be shown.

### First sign-in on a device

The first time a signed-in viewer opens the web app or Raven on the desktop on a device, a dialog asks how they like to watch: the audio language, which every video plays when it has it and its own default when it does not; and whether subtitles show, with their language, text size and colour and a preview of a line drawn that way. Saving keeps the choices in that device's player preferences, where Settings and the player's menu change them later; Not now keeps what was there. It is asked once per device, and never in a browser a script drives.

## Repeat

The player's **Repeat** button, on the web, in the Raven app for Mac and Windows and on iPhone, iPad and Android phones, steps through Once, Always and Off. Once plays the video one more time and turns itself off; Always plays it again until it is turned off. While it is on, nothing plays after the video by itself and no Up next card shows, though Next still moves on, and another video starts with Repeat off. The app's **Playback** menu has the same three under Repeat.

## Keyboard

YouTube's shortcuts, and `?` shows them in the player.

| Key                    | Action                                                 |
| ---------------------- | ------------------------------------------------------ |
| `k`, space             | Play or pause                                          |
| `j` / `l`              | Back / forward 10 seconds                              |
| left / right           | Back / forward 5 seconds                               |
| up / down              | Volume                                                 |
| `m`                    | Mute                                                   |
| `f`                    | Full screen (double click too)                         |
| `c`                    | Subtitles on or off                                    |
| `+` / `-`              | Bigger / smaller subtitles                             |
| `0` to `9`             | Jump to 0% to 90%                                      |
| Home / End             | Start / end                                            |
| `,` / `.`              | Pause, then one frame back / forward                   |
| `<` / `>`              | Slower / faster                                        |
| `r`                    | Repeat the video: once, always, off                    |
| `Esc`                  | Close a menu, leave full screen, or back to the library |
