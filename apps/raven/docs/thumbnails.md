# Thumbnails

Part of [Raven's README](../README.md).

One JPEG per video, 480px wide, generated in the background after indexing and cached as `<data>/thumbnails/<id>.jpg`. The grid shows immediately and cards fill in as thumbnails land.

- ffmpeg seeks 10% into the file with `-ss` before `-i`, which jumps to the nearest keyframe through the container index instead of decoding up to the timestamp. Measured over SMB: 0.3s for a 1080p HEVC file, against 7.5s with the slow seek.
- The `thumbnail` filter picks the most representative of the next 24 frames, which avoids fades to black.
- HDR (PQ, HLG, Dolby Vision) is tone mapped to SDR with `zscale` + `tonemap`, so thumbnails are not grey and washed out. The Docker image's Debian ffmpeg has `zscale`; Homebrew's does not, so HDR thumbnails made on a Mac in development stay washed out (`/api/health` reports `tonemap`).
- Cost: roughly 0.3 to 1.7s per file (4K HEVC is the slow end) and 20 to 30 KB per image. A library of 3,600 files takes 15 to 50 minutes the first time with the default two workers, then only new or changed files are redone.
- A run that times out (a slow or sleeping NAS) stays pending and is retried on the next scan instead of being marked failed.
- A run still going when the server stops is killed with it and stays pending, so the next boot makes it.

## Film strip frames

A held left or right on a TV runs along a strip of the video's own frames. The server makes them when a TV opens the video, never at a scan: about 240 a video, evenly spaced and at least five seconds apart, each a JPEG 480px wide.

- `GET /api/media/:id/frames` says how many there are, how far apart, and which are ready (`step`), and asking is what has them made. The TV asks again every two seconds until the first are there and every ten while more come; a minute with no one asking stops the work, and what is unfinished is made again the next time.
- They come spread out first: every eighth frame, then every fourth, every second and the rest, so a strip over the whole video is there early and fills in. Until the first pass is done the TV shows the speed and the time over the line instead, as it does with a server that has no such route.
- One ffmpeg runs at a time, at the lowest priority, each seeking to one keyframe as a thumbnail's does, so a stream being converted goes first. HDR is tone mapped where ffmpeg can. A frame that fails, as one right at the end can, shows the one before it, and a video none can be made of is left alone for ten minutes.
- A finished video's frames are one file, `<data>/frames/<id>/<mtime>.frames`, kept up to `FRAMES_CACHE_GB`; past it the least recently used go first. A changed file's are made again.
