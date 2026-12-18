import { describe, expect, it } from 'vitest'
import { PROBES_KEPT, probeCacheOf } from '@/playback/probeCache'

const counting = () => {
  const reads: string[] = []
  const cache = probeCacheOf({
    read: async (path) => {
      reads.push(path)
      if (path.includes('broken')) throw new Error('ffprobe failed')
      return { path }
    },
  })
  return { reads, ...cache }
}

describe('probeCacheOf', () => {
  it('reads a file version once, and again once it changes on disk', async () => {
    const { reads, probeOf } = counting()
    const file = { path: '/media/film.mkv', mtimeMs: 1000 }
    await probeOf({ file })
    await probeOf({ file })
    await probeOf({ file: { ...file, mtimeMs: 2000 } })
    expect(reads).toEqual(['/media/film.mkv', '/media/film.mkv'])
  })

  it('keeps no failed read', async () => {
    const { reads, probeOf } = counting()
    const file = { path: '/media/broken.mkv', mtimeMs: 1 }
    await expect(probeOf({ file })).rejects.toThrow('ffprobe failed')
    await expect(probeOf({ file })).rejects.toThrow('ffprobe failed')
    expect(reads).toHaveLength(2)
  })

  it('lets the least recently asked go past its cap', async () => {
    const { reads, probeOf } = counting()
    const fileAt = (n: number) => ({ path: `/media/${n}.mkv`, mtimeMs: 1 })
    await Promise.all(Array.from({ length: PROBES_KEPT }, (_, n) => probeOf({ file: fileAt(n) })))
    await probeOf({ file: fileAt(0) })
    await probeOf({ file: fileAt(PROBES_KEPT) })
    await probeOf({ file: fileAt(0) })
    await probeOf({ file: fileAt(1) })
    expect(reads.slice(PROBES_KEPT)).toEqual([`/media/${PROBES_KEPT}.mkv`, '/media/1.mkv'])
  })
})
