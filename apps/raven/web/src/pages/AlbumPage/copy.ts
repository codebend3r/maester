export const ALBUM_COPY = {
  noun: 'album',
  eyebrow: 'Album',
  playNext: 'Play next',
  addToQueue: 'Add to queue',
  repeat: 'Repeat this album',
  match: 'Match',
  disc: (disc: number) => `Disc ${disc}`,
  discTracks: (disc: number) => `Disc ${disc} tracks`,
  tracks: 'Tracks',
} as const
