import { existsSync } from 'node:fs'
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { readServerConfig } from '@/config'
import { DEPLOY_SLOTS, type DeploySlot } from '@/deploy/deploySlot'
import { DRAIN_FOLDER, Draining } from '@/deploy/draining'
import { eventually } from '@/test/app'

type DrainingInProps = { dataDir: string; slot: DeploySlot | null }

const drainingIn = ({ dataDir, slot }: DrainingInProps): Draining =>
  new Draining({ ...readServerConfig({}), dataDir, deploySlot: slot })

describe('Draining', () => {
  const state: { dir: string; draining: Draining | null } = { dir: '', draining: null }

  beforeEach(async () => {
    state.dir = await mkdtemp(join(tmpdir(), 'raven-draining-'))
  })

  afterEach(async () => {
    state.draining?.onModuleDestroy()
    await rm(state.dir, { recursive: true, force: true })
  })

  it("drains once update.sh writes the slot's file", async () => {
    const draining = drainingIn({ dataDir: state.dir, slot: DEPLOY_SLOTS.green })
    state.draining = draining
    draining.onModuleInit()
    const heard = { count: 0 }
    draining.started.subscribe(() => {
      heard.count += 1
    })
    expect(heard.count).toBe(0)
    await writeFile(join(state.dir, DRAIN_FOLDER, DEPLOY_SLOTS.green), '')
    await eventually({ read: async () => heard.count, check: (count) => count === 1 })
  })

  it('clears a drain file an earlier instance in the slot left', async () => {
    await mkdir(join(state.dir, DRAIN_FOLDER))
    const file = join(state.dir, DRAIN_FOLDER, DEPLOY_SLOTS.blue)
    await writeFile(file, '')
    const draining = drainingIn({ dataDir: state.dir, slot: DEPLOY_SLOTS.blue })
    state.draining = draining
    draining.onModuleInit()
    expect(existsSync(file)).toBe(false)
  })

  it('never looks with no slot', () => {
    const draining = drainingIn({ dataDir: state.dir, slot: null })
    state.draining = draining
    draining.onModuleInit()
    expect(existsSync(join(state.dir, DRAIN_FOLDER))).toBe(false)
  })
})
