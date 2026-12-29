import { describe, expect, test } from 'bun:test'
import { readFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'

const DIST = resolve(import.meta.dir, '../dist')
const ENTRY = resolve(DIST, 'headless.js')
const QUERIES_ENTRY = resolve(DIST, 'queries.js')
const DEVICE_SIGN_IN_ENTRY = resolve(DIST, 'deviceSignIn.js')
const ITEM_STATUS_ENTRY = resolve(DIST, 'itemStatus.js')
const FORBIDDEN_PACKAGES = ['react-dom', 'react-router', 'react-router-dom']
const DOM_GLOBALS = [
  'window',
  'document',
  'localStorage',
  'sessionStorage',
  'EventSource',
  'HTMLElement',
]

// Every `from '...'`, bare `import '...'` and dynamic `import('...')` specifier of an ES module.
const specifiersOf = (source: string): string[] =>
  [...source.matchAll(/(?:from|import)\s*\(?\s*["']([^"']+)["']/g)].map((match) => match[1] ?? '')

type IsOfPackageProps = { specifier: string; name: string }

// A specifier that names `name` or one of its subpaths, as `react-dom/client` does.
const isOfPackage = ({ specifier, name }: IsOfPackageProps): boolean =>
  specifier === name || specifier.startsWith(`${name}/`)

/**
 * Each DOM global `source` reads, by name: not a property of something else
 * (`.window`), an object key (`window:`) or a string.
 */
const domReadsOf = (source: string): string[] =>
  [
    ...source.matchAll(new RegExp(`(?<![.\\w$"'\`])(${DOM_GLOBALS.join('|')})\\b(?!\\s*:)`, 'g')),
  ].map((match) => match[1] ?? '')

type WalkProps = { file: string; seen?: ReadonlyMap<string, string> }

// The entry and every chunk it imports, transitively, with each one's source.
const walk = ({ file, seen = new Map() }: WalkProps) => {
  if (seen.has(file)) return seen
  const source = readFileSync(file, 'utf8')
  const withFile = new Map(seen).set(file, source)
  return specifiersOf(source)
    .filter((specifier) => specifier.startsWith('.'))
    .reduce(
      (found, specifier) => walk({ file: resolve(dirname(file), specifier), seen: found }),
      withFile,
    )
}

describe('the headless entry', () => {
  test('loads with no DOM', async () => {
    expect(typeof globalThis.window).toBe('undefined')
    expect(typeof globalThis.document).toBe('undefined')
    const entry = await import('@raven/ui/headless')
    expect(entry.videoReducer).toBeFunction()
    expect(entry.initialVideoState(12).time).toBe(12)
    expect(entry.ravenQueriesFor).toBeFunction()
    expect(entry.createQueryClient().getQueryCache().getAll()).toEqual([])
    expect(entry.mediaMutationsFor).toBeFunction()
    expect(entry.watchedChangeFor).toBeFunction()
    expect(entry.itemFavouriteFor).toBeFunction()
    expect(entry.useServerMediaMutations).toBeFunction()
    expect(entry.useServerWatchedToggle).toBeFunction()
    expect(entry.useServerItemFavourite).toBeFunction()
    expect(entry.serverEventsFor).toBeFunction()
    expect(entry.usePlaybackPolicy).toBeFunction()
    expect(entry.useSearch).toBeFunction()
    expect(entry.useProgressReport).toBeFunction()
    expect(entry.useTrackCues).toBeFunction()
    expect(entry.useCaptionStyle).toBeFunction()
  })

  test('reaches for no DOM package or stylesheet', () => {
    const graph = walk({ file: ENTRY })
    const imports = [...graph.values()].flatMap(specifiersOf)
    expect(graph.size).toBeGreaterThan(0)
    expect(
      imports.filter((specifier) =>
        FORBIDDEN_PACKAGES.some((name) => isOfPackage({ specifier, name })),
      ),
    ).toEqual([])
    expect(imports.some((specifier) => specifier.endsWith('.css'))).toBeFalse()
    expect([...graph.keys()].some((file) => file.endsWith('.css'))).toBeFalse()
  })

  test('reads no DOM global anywhere in its code, not only as it loads', () => {
    expect([...walk({ file: ENTRY }).values()].flatMap(domReadsOf)).toEqual([])
  })

  test('the queries entry reaches no DOM package, store or stylesheet', async () => {
    const entry = await import('@raven/ui/queries')
    expect(entry.ravenQueriesFor).toBeFunction()
    expect(entry.createQueryClient().getQueryCache().getAll()).toEqual([])
    const graph = walk({ file: QUERIES_ENTRY })
    const imports = [...graph.values()].flatMap(specifiersOf)
    expect(
      imports.filter((specifier) =>
        [...FORBIDDEN_PACKAGES, 'zustand'].some((name) => isOfPackage({ specifier, name })),
      ),
    ).toEqual([])
    expect(imports.some((specifier) => specifier.endsWith('.css'))).toBeFalse()
    expect([...graph.values()].flatMap(domReadsOf)).toEqual([])
  })

  test('the device sign-in entry reaches no DOM package, store or stylesheet', async () => {
    const entry = await import('@raven/ui/deviceSignIn')
    expect(entry.useDeviceLink).toBeFunction()
    expect(entry.qrRunsOf('raven').runs.length).toBeGreaterThan(0)
    const graph = walk({ file: DEVICE_SIGN_IN_ENTRY })
    const imports = [...graph.values()].flatMap(specifiersOf)
    expect(
      imports.filter((specifier) =>
        [...FORBIDDEN_PACKAGES, 'zustand'].some((name) => isOfPackage({ specifier, name })),
      ),
    ).toEqual([])
    expect(imports.some((specifier) => specifier.endsWith('.css'))).toBeFalse()
    expect([...graph.values()].flatMap(domReadsOf)).toEqual([])
  })

  test('the item status entry reaches no package but core', async () => {
    const entry = await import('@raven/ui/itemStatus')
    expect(entry.WATCHED_VALUES.group.watched).toBe('All')
    const graph = walk({ file: ITEM_STATUS_ENTRY })
    const packages = [...graph.values()]
      .flatMap(specifiersOf)
      .filter((specifier) => !specifier.startsWith('.'))
    expect(packages.filter((specifier) => specifier !== '@raven/core')).toEqual([])
    expect([...graph.values()].flatMap(domReadsOf)).toEqual([])
  })

  test('the scan sees what it is meant to catch', () => {
    expect(
      specifiersOf(
        `import { a } from "./a.js"; import "./b.css"; await import('react-dom/client')`,
      ),
    ).toEqual(['./a.js', './b.css', 'react-dom/client'])
    expect(isOfPackage({ specifier: 'react-dom/client', name: 'react-dom' })).toBeTrue()
    expect(isOfPackage({ specifier: 'react-domino', name: 'react-dom' })).toBeFalse()
    expect(
      domReadsOf(
        'const a = window.innerWidth; new EventSource(u); x.window; ({ window: n }); "document"',
      ),
    ).toEqual(['window', 'EventSource'])
  })
})
