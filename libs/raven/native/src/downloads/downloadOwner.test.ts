import { describe, expect, it } from 'bun:test'

import { keepForOwner } from '@/downloads/downloadOwner'

describe('keepForOwner', () => {
  type Run = { removed: number; owners: (string | null)[] }

  type RunForProps = { ownerId: string | null; accountId: string | null }

  const runFor = async ({ ownerId, accountId }: RunForProps) => {
    const run: Run = { removed: 0, owners: [] }
    const isRemoved = await keepForOwner({
      ownerId,
      accountId,
      removeAll: async () => {
        run.removed += 1
      },
      own: (owner) => {
        run.owners.push(owner)
      },
    })
    return { isRemoved, ...run }
  }

  it('keeps them for their owner and signed out, writing nothing', async () => {
    expect(await runFor({ ownerId: 'ana', accountId: 'ana' })).toEqual({
      isRemoved: false,
      removed: 0,
      owners: [],
    })
    expect(await runFor({ ownerId: 'ana', accountId: null })).toEqual({
      isRemoved: false,
      removed: 0,
      owners: [],
    })
  })

  it('claims downloads that have no owner without removing them', async () => {
    expect(await runFor({ ownerId: null, accountId: 'ana' })).toEqual({
      isRemoved: false,
      removed: 0,
      owners: ['ana'],
    })
  })

  it("removes another account's downloads and hands them over", async () => {
    expect(await runFor({ ownerId: 'ana', accountId: 'ben' })).toEqual({
      isRemoved: true,
      removed: 1,
      owners: ['ben'],
    })
  })
})
