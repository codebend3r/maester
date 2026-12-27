# Streams

Part of [Raven's README](../README.md).

**Streams** in the side menu, with the [admin lock](admin-lock.md) off (or as the owner, with accounts on), lists what the server is sending right now, one card per stream. A closed card shows the video and its library, who is watching (the account's email with accounts on, else the device and browser), tags for the picture, the audio track and what reaches the player, the rate the server is sending at and how it is sent (direct play, remuxing or transcoding), and how far along it is. Opening a card adds four panels: the viewer's account, device and address; the picture's resolution, range and codec and how it is sent; the audio track's language and format and what it becomes; and the rate now against the file's average. Every card starts closed. The list is read every two seconds.

- **One stream is one viewer's use of one video.** A stream is told apart by the address and the `User-Agent` header of its requests, and by the account with accounts on, so two accounts on one browser are two streams. Behind a proxy the address is the first one in `X-Forwarded-For`; the header is the client's to set, so it is a label and nothing more. Device and browser are read from `User-Agent` the same way.
- **The audio track** is the one a remux or transcode asked for, then the one the player names in each progress report. A player older than this names none, and direct play to it shows no track.
- **The rate** is what the server sent across the stream's responses over the last 10 seconds, so a player filling its buffer shows high and a paused one shows nothing moving. A converted stream's audio is always AAC stereo.
- **Live** means a request, a progress report or bytes going out within the last 30 seconds. A paused player drops off once it stops pulling bytes, and comes back when it plays. Progress is the spot the player last reported, every 10 seconds of playback.
- **Stop** closes the stream's connections and kills its ffmpeg. The player is free to ask again, and a stream that comes back is listed as a new one.
- **A locked library's streams and downloads** are left out, as if there were none, until whoever is looking unlocks it: a download begun past the PIN carries on once the library locks again, and its title is not named meanwhile.
- Streams are held in memory: a restart empties the list.
