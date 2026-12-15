import { expect, test } from 'bun:test'
import { URL as NativeURL, fileURLToPath } from 'node:url'
import { build } from 'vite'

type RuleIndexProps = {
  css: string
  selector: RegExp
  declaration: string
}

const ruleIndex = ({ css, selector, declaration }: RuleIndexProps) => {
  const index = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].findIndex(
    (match) => selector.test(match[1] ?? '') && (match[2] ?? '').includes(declaration),
  )
  expect(
    index,
    `Missing emitted rule: ${selector.source} with ${declaration}`,
  ).toBeGreaterThanOrEqual(0)
  return index
}

// The shared Button's own look and its quiet kind, which every page's first stylesheets hold.
const expectPrimitives = (css: string) => {
  ruleIndex({
    css,
    selector: /^\._button_[\w-]+$/,
    declaration: 'padding:var(--space-1) var(--space-3)',
  })
  ruleIndex({
    css,
    selector: /^\._quiet_[\w-]+$/,
    declaration: 'background:var(--color-moss)',
  })
}

// The player's overrides of the shared Button: its back and next buttons and a menu panel's back.
const expectPlayerOverrides = (css: string) => {
  ruleIndex({ css, selector: /^\._back_[\w-]+$/, declaration: 'grid-area:back' })
  ruleIndex({ css, selector: /^\._next_[\w-]+$/, declaration: 'border-color:#0000' })
  ruleIndex({ css, selector: /^\._panelBack_[\w-]+$/, declaration: 'padding-left:0' })
}

// The `type` of a file the bundle emits that is not a chunk of code.
const OUTPUT_TYPES = { asset: 'asset' } as const

type Emitted = { fileName: string; text: string }

const textOf = (source: string | Uint8Array) =>
  typeof source === 'string' ? source : new TextDecoder().decode(source)

/**
 * Sass takes an importer's answer only as an instance of the global URL, and Vite answers a module's
 * `@use` with the runtime's own, which happy-dom's global URL is not. The build runs with the
 * runtime's URL, and happy-dom's comes back after it.
 */
const domUrl = globalThis.URL
Object.assign(globalThis, { URL: NativeURL })

// Build in memory once for every test here: DOM test loaders do not exercise Vite's extracted CSS or its HTML.
const built: Promise<readonly Emitted[]> = build({
  root: fileURLToPath(new NativeURL('..', import.meta.url)),
  logLevel: 'silent',
  build: { write: false },
})
  .finally(() => Object.assign(globalThis, { URL: domUrl }))
  .then((result) =>
    (Array.isArray(result) ? result : [result])
      .flatMap((output) => ('output' in output ? output.output : []))
      .flatMap((output) =>
        output.type === OUTPUT_TYPES.asset
          ? [{ fileName: output.fileName, text: textOf(output.source) }]
          : [],
      ),
  )

// The stylesheets `index.html` names, which load before the app renders: every page's shared primitives.
const FIRST_STYLESHEETS = /href="\/(assets\/[^"]+\.css)"/g

// ItemHeader's back link over a backdrop, which overrides the shared Button's quiet look.
const ITEM_HEADER_BACK = /\._back_[\w-]+\{[^}]*background:var\(--color-night-glass\)/

test('web emitted CSS keeps shared Button defaults first, and the player and host overrides in what loads after', async () => {
  const emitted = await built
  const html = emitted.find(({ fileName }) => fileName === 'index.html')?.text ?? ''
  const first = [...html.matchAll(FIRST_STYLESHEETS)].map(([, fileName]) => fileName)
  const stylesheets = emitted.filter(({ fileName }) => fileName.endsWith('.css'))
  const isFirst = ({ fileName }: Emitted) => first.includes(fileName)
  expect(first.length).toBeGreaterThan(0)
  expectPrimitives(
    stylesheets
      .filter(isFirst)
      .map(({ text }) => text)
      .join(''),
  )
  // The player is the web's own, so its overrides come with its chunk, after the first stylesheets.
  expectPlayerOverrides(
    stylesheets
      .filter((stylesheet) => !isFirst(stylesheet))
      .map(({ text }) => text)
      .join(''),
  )
  // A page's stylesheet is added once its chunk loads, so after the first ones in the cascade.
  const overriding = stylesheets.filter(
    (stylesheet) => !isFirst(stylesheet) && ITEM_HEADER_BACK.test(stylesheet.text),
  )
  expect(overriding.length).toBeGreaterThan(0)
}, 30_000)

test('emitted index.html paints its loader before the stylesheet arrives, and fetches its fonts at once', async () => {
  const html = (await built).find(({ fileName }) => fileName === 'index.html')?.text ?? ''
  const mark = await Bun.file(
    new URL('../public/brand/raven-mark-mono.svg', import.meta.url),
  ).text()
  const markPath = /\sd="([^"]+)"/.exec(mark)?.[1] ?? ''
  expect(markPath).not.toBe('')
  expect(html).toContain(`d="${markPath}"`)
  expect(html).toContain('class="boot-loader"')
  // A linked stylesheet in the head would hold the loader back until it arrived.
  expect(html).not.toMatch(/rel="stylesheet"/)
  expect(html).toMatch(/<link rel="preload" as="style" crossorigin href="\/assets\/[^"]+\.css">/)
  // Its fonts are fetched beside the code, not once the stylesheet names them.
  expect(html).toMatch(
    /<link rel="preload" as="font" type="font\/woff2" crossorigin="" href="\/assets\/instrument-sans-latin-wdth-normal-[\w-]+\.woff2">/,
  )
  expect(html).toMatch(
    /<link rel="preload" as="font" type="font\/woff2" crossorigin="" href="\/assets\/young-serif-latin-400-normal-[\w-]+\.woff2">/,
  )
}, 30_000)

test("index.html's loader falls back to the default theme's colours", async () => {
  const html = await Bun.file(new URL('../index.html', import.meta.url)).text()
  const tokens = await Bun.file(fileURLToPath(import.meta.resolve('@raven/ui/styles.css'))).text()
  const fallbacks = [...html.matchAll(/var\((--color-[\w-]+), (#[\da-f]+)\)/g)]
  expect(fallbacks).toHaveLength(3)
  fallbacks.forEach(([, token, colour]) => {
    expect(tokens).toContain(`${token}:${colour}`)
  })
})
